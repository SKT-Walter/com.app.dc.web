# Web Deploy

## 一句话口令
开发/测试自动发布：
`按 deploy_web_image_flow 发布`

生产发布：
`按 deploy_web_image_flow 发布，channel=release，tag=<v版本号>`

## 自动化目标
分支发布按以下步骤自动执行：
1. 按需求修改代码。
2. push 代码到远端。
3. 读取本次 push 的提交短 hash，查询 GHCR 是否存在 `sha-<hash>` 镜像。
4. 设置服务器 `.env.prod`：`WEB_TAG=sha-<hash>`。
5. 执行：
   - `docker compose --env-file .env.prod -f compose.yaml -f compose.override.generated.yaml pull web`
   - `./restart-service.sh web`

## 脚本
根目录脚本：
`deploy_web_image_flow.ps1`

默认行为：
- `channel=branch`
- 自动 `git push origin HEAD`
- 自动计算 `sha-<shortHash>`
- 自动等待 GHCR 镜像就绪
- 自动更新服务器并重启 web

## 使用方式
1. 开发/测试（推荐）
```powershell
pwsh -File .\deploy_web_image_flow.ps1
```

2. 已经手动 push，跳过再次 push
```powershell
pwsh -File .\deploy_web_image_flow.ps1 -SkipPush
```

3. 生产版本发布（tag 镜像）
```powershell
pwsh -File .\deploy_web_image_flow.ps1 -Channel release -Tag v0.0.1-test.3
```

## 可调参数
- `-WaitSeconds`：等待 GHCR 镜像就绪的总时长，默认 `600` 秒。
- `-PollIntervalSeconds`：轮询间隔，默认 `10` 秒。

示例：
```powershell
pwsh -File .\deploy_web_image_flow.ps1 -WaitSeconds 900 -PollIntervalSeconds 15
```

## 回滚
1. 将服务器 `.env.prod` 的 `WEB_TAG` 改回上一个稳定值。
2. 执行：
   - `docker compose --env-file .env.prod -f compose.yaml -f compose.override.generated.yaml pull web`
   - `./restart-service.sh web`

## 说明
- 当前镜像仓库按 `ghcr.io/skt-walter/web:<tag>` 发布。
- 开发/测试不需要每次打 tag，使用 `sha-<hash>` 即可实现可追踪发布。
