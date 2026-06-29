param(
    [ValidateSet("branch", "release")]
    [string]$Channel = "branch",
    [string]$Tag = "",
    [switch]$SkipPush,
    [int]$WaitSeconds = 600,
    [int]$PollIntervalSeconds = 10
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$PropsPath = Join-Path $RepoRoot "src\docs\deploy_web.properties"
$ImageRepo = "ghcr.io/skt-walter/web"

function Read-Properties([string]$Path) {
    $map = @{}
    Get-Content $Path | ForEach-Object {
        $line = $_.Trim()
        if (-not $line -or $line.StartsWith("#")) {
            return
        }
        $idx = $line.IndexOf("=")
        if ($idx -gt 0) {
            $k = $line.Substring(0, $idx).Trim()
            $v = $line.Substring($idx + 1).Trim()
            $map[$k] = $v
        }
    }
    return $map
}

function Assert-Command([string]$name) {
    if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
        throw "Missing command: $name"
    }
}

function Invoke-Remote([string]$Target, [string]$Port, [string]$CommandText) {
    & $script:SshExe -p $Port $Target $CommandText
    if ($LASTEXITCODE -ne 0) {
        throw "Remote command failed: $CommandText"
    }
}

function Test-WebDelivery([string]$BaseUrl, [int]$Rounds = 3) {
    for ($round = 1; $round -le $Rounds; $round++) {
        $indexResp = Invoke-WebRequest -Uri $BaseUrl -UseBasicParsing -TimeoutSec 20 -Headers @{ "Cache-Control" = "no-cache" }
        if ($indexResp.StatusCode -ne 200) {
            throw "Web index status invalid on round ${round}: $($indexResp.StatusCode)"
        }
        $indexHtml = [string]$indexResp.Content
        $assetMatches = [regex]::Matches($indexHtml, '/web/assets/[^"''\s>]+')
        if ($assetMatches.Count -le 0) {
            throw "Web index did not expose asset references on round $round"
        }
        $assetUrls = $assetMatches | ForEach-Object { $_.Value } | Select-Object -Unique
        foreach ($assetPath in $assetUrls) {
            $assetUri = [Uri](New-Object System.Uri($BaseUrl), $assetPath.TrimStart('/'))
            $assetResp = Invoke-WebRequest -Uri $assetUri -UseBasicParsing -TimeoutSec 30 -Headers @{ "Cache-Control" = "no-cache" }
            if ($assetResp.StatusCode -ne 200) {
                throw "Asset status invalid on round ${round}: $assetPath => $($assetResp.StatusCode)"
            }
            if ([int64]$assetResp.RawContentLength -le 0) {
                throw "Asset body empty on round ${round}: $assetPath"
            }
        }
    }
}

Assert-Command "git"

if (-not (Test-Path $PropsPath)) {
    throw "Missing file: $PropsPath"
}

$props = Read-Properties $PropsPath
$hostName = $props["host"]
$port = $props["port"]
$user = $props["user"]
$password = $props["password"]

if ([string]::IsNullOrWhiteSpace($hostName) -or [string]::IsNullOrWhiteSpace($port) -or [string]::IsNullOrWhiteSpace($user) -or [string]::IsNullOrWhiteSpace($password)) {
    throw "deploy_web.properties missing host/port/user/password"
}

$script:SshExe = "C:\Windows\System32\OpenSSH\ssh.exe"
if (-not (Test-Path $script:SshExe)) {
    throw "Missing ssh client: $script:SshExe"
}

$target = "$user@$hostName"

if (-not $SkipPush) {
    Write-Host "[1/5] push code: git push origin HEAD"
    & git -C $RepoRoot push origin HEAD
    if ($LASTEXITCODE -ne 0) {
        throw "git push origin HEAD failed"
    }
} else {
    Write-Host "[1/5] skip push enabled"
}

$shortSha = (& git -C $RepoRoot rev-parse --short=7 HEAD).Trim()
if ([string]::IsNullOrWhiteSpace($shortSha)) {
    throw "Cannot resolve git short hash"
}

$deployTag = ""
if ($Channel -eq "branch") {
    $deployTag = "sha-$shortSha"
} else {
    if ([string]::IsNullOrWhiteSpace($Tag)) {
        throw "release channel requires -Tag v*"
    }
    $deployTag = $Tag.Trim()
}

Write-Host "[2/5] resolved deploy tag: $deployTag"
Write-Host "[3/5] wait GHCR image ready: $ImageRepo`:$deployTag"

$askpass = Join-Path $env:TEMP ("askpass_web_" + [guid]::NewGuid().ToString("N") + ".cmd")
"@echo off`necho $password" | Set-Content -Path $askpass -Encoding ASCII
$env:SSH_ASKPASS = $askpass
$env:SSH_ASKPASS_REQUIRE = "force"
$env:DISPLAY = "dummy"

try {
    $deadline = (Get-Date).AddSeconds($WaitSeconds)
    $ready = $false
    while ((Get-Date) -lt $deadline) {
        & $script:SshExe -p $port $target "docker manifest inspect $ImageRepo`:$deployTag >/dev/null 2>&1"
        if ($LASTEXITCODE -eq 0) {
            $ready = $true
            break
        }
        Start-Sleep -Seconds $PollIntervalSeconds
    }

    if (-not $ready) {
        throw "GHCR image not ready in time: $ImageRepo`:$deployTag"
    }

    Write-Host "[4/5] update WEB_TAG and deploy on server"
    Invoke-Remote $target $port "cd /data/strategy/dc-quant-deploy && sed -i 's/^WEB_TAG=.*/WEB_TAG=$deployTag/' .env.prod && grep '^WEB_TAG=' .env.prod"
    Invoke-Remote $target $port "cd /data/strategy/dc-quant-deploy && docker compose --env-file .env.prod -f compose.yaml -f compose.override.generated.yaml pull web"
    Invoke-Remote $target $port "cd /data/strategy/dc-quant-deploy && ./restart-service.sh web"

    Write-Host "[5/5] verify runtime"
    Invoke-Remote $target $port "docker ps --filter name=dc-web --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}'"
    Invoke-Remote $target $port "curl -I --max-time 10 http://127.0.0.1/web/ || true"
    Test-WebDelivery -BaseUrl ("http://{0}/web/" -f $hostName)

    Write-Host "Deploy completed. WEB_TAG=$deployTag"
} finally {
    if (Test-Path $askpass) {
        Remove-Item $askpass -Force
    }
}
