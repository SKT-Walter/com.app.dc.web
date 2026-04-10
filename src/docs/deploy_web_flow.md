# deploy_web_flow

## 用法
- 直接说：`按 deploy_web_flow 发布`
- 参数文件：`src/docs/deploy_web.properties`

## 固定发布流程
1. 读取参数：`host/port/user/password/remote_web_dir/remote_backup_dir/local_dist`
2. 本地执行：`npm run build`（生成 `dist`）
3. 远端备份：将当前 `remote_web_dir` 打包到 `remote_backup_dir/web_yyyyMMdd_HHmmss.tar.gz`
4. 上传发布：清理 `remote_web_dir` 后上传本地 `dist` 全量文件（覆盖发布）
5. 发布校验：检查 `remote_web_dir` 文件时间与数量，并验证 `http://14.0.47.20/web/` 可访问

## 约束
- 必须先备份再覆盖
- 仅在你明确要求“按 deploy_web_flow 发布”时执行服务器发布
- SSH 固定使用 `ssh/scp + SSH_ASKPASS`
- 回滚可使用最新 `web_yyyyMMdd_HHmmss.tar.gz` 备份包恢复

## 默认口令
- `按 deploy_web_flow 发布`
