# 部署到腾讯云开发（手机公网扫码）

本机开发不用这一步。现场 50–60 部手机要用公网地址时再做。

## 1. 登录 CLI（只需一次）

```bash
tcb login
```

按提示在浏览器授权腾讯云账号。

## 2. 创建环境与集合

1. 打开 https://tcb.cloud.tencent.com/ 创建环境（免费体验可先用）。
2. 身份认证 → 开启「匿名登录」。
3. 个人版环境通常只有 **PostgreSQL**（没有文档型 NoSQL）。表由迁移创建：`rooms`、`participants`、`event_logs`，并给 `anon` 开读写。
4. 安全域名加上静态托管域名，以及本地 `localhost:5050` / `127.0.0.1:5050`。
5. 共享 PG **没有 Realtime**，前端用约 1.2s 轮询同步大屏与手机。

## 3. 写入环境 ID

在 `5050/.env.local`：

```env
VITE_CLOUDBASE_ENV=你的环境ID
```

## 4. 部署静态托管

```bash
cd 5050
npm run deploy:hosting
```

成功后打开托管域名下的 `/host.html`，大屏二维码指向同一域名的手机端。改代码后再跑一次 `deploy:hosting`，手机重新打开即更新。
