# com.app.dc.web

绛栫暐绯荤粺鍓嶅彴宸ョ▼锛圧eact + Vite + TypeScript锛夈€?
## 鍚姩

```bash
npm install
npm run dev
```

## 鎵撳寘缂栬瘧

1. 瀹夎渚濊禆

```bash
npm install
```

2. 绫诲瀷妫€鏌ワ紙鍙崟鐙墽琛岋級

```bash
npm run typecheck
```

3. 鏋勫缓鐢熶骇鍖?
```bash
npm run build
```

4. 鏈湴棰勮鏋勫缓缁撴灉

```bash
npm run preview
```

5. 鏋勫缓浜х墿鐩綍

- `dist/`

## 缃戝叧璋冪敤绾﹀畾

缁熶竴 POST锛?
```json
{
  "serverName": "INDSvr",
  "method": "dc.ind.scene.analysis",
  "content": {
    "provider": "deepseek"
  }
}
```

鍙€氳繃 `.env` 閰嶇疆缃戝叧鍦板潃锛?
```bash
VITE_GATEWAY_URL=http://your-gateway/api
```

## 涓€鏈熼〉闈?
- `/dashboard`
- `/selection`
- `/backtest`
- `/backtest/:taskId`
- `/review`
- `/review/:date`
- `/strategy-generate`

默认网关地址：http://14.0.47.20:3002（可通过 VITE_GATEWAY_URL 覆盖）。
