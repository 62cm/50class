# 5050 课堂交互骨架

主持大屏 + 手机端。编号和分组由主机分配，昵称自选。浏览器本地保存设备号，断线重进可恢复同一个人的编号、分组和总进度。

## 本地开发

```bash
cd 5050
npm install
npm run dev
```

- 主持端：http://127.0.0.1:5050/host.html
- 手机端：http://127.0.0.1:5050/（可带 `?room=1234`）

未配置云开发时走本机 `localStorage + BroadcastChannel`，同一浏览器多标签可联调。

## 接腾讯云开发（手机不用翻墙）

1. 打开 [云开发控制台](https://tcb.cloud.tencent.com/) 创建环境（免费体验版可先跑通；现场 60 人建议个人版）。
2. 开启「匿名登录」。
3. 新建集合：`rooms`、`participants`、`event_logs`，权限先设为所有用户可读可写（原型阶段）。
4. 安全域名加上你的静态托管域名，以及本地 `localhost:5050`。
5. 复制 `.env.example` 为 `.env.local`，填入：

```env
VITE_CLOUDBASE_ENV=你的环境ID
```

6. 部署：

```bash
npm run deploy:hosting
```

部署成功后，主持端打开静态站点的 `/host.html`，手机扫二维码即可。改代码后重新 `deploy:hosting`，手机重新打开就是新版。

## 数据

| 集合 | 用途 |
| --- | --- |
| `rooms` | 房间号、主持阶段、是否锁定加入 |
| `participants` | 设备号、昵称、主持分配的编号/分组、总进度 `progress` |
| `event_logs` | 每次操作流水 |

游戏模块以后放在 `src/activities/`，共用同一份总进度。
