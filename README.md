# dsh-newapi-balance

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE) · [版本记录](https://github.com/ifzc/dsh-newapi-balance/releases)

在 DeepSeek Harness（DSH）输入框下方查看 [New API](https://github.com/QuantumNous/new-api) 钱包余额。点击钱包图标或金额即可配置站点、切换账户或手动刷新。

安装前请准备可信站点的根地址、数字用户 ID 和个人访问令牌。插件适用于 DSH 内置 Web UI，仓库已包含构建产物，安装时无需 Node.js。

## 安装

1. 打开 DSH 的 **Plugins** 页面，点击 **Add plugin**。
2. 在输入框中粘贴：

   `https://github.com/ifzc/dsh-newapi-balance`

3. 确认信任提示并点击 **Install**。安装完成后，**New API balance** 会出现在已安装插件中。
4. 打开 **Plugins → New API balance** 的配置页，按下一节填写站点信息。

也可以直接让 DSH 助手安装 GitHub 插件：`github:ifzc/dsh-newapi-balance`。

原始测试环境为 DSH Desktop `0.3.0-rc.4`。

## 填写站点信息

安装后直接点击输入框下方的余额读数，或者打开 **Plugins → New API balance** 的插件配置页，填写三项并点“保存并验证”：

| 字段 | 填什么 | 不要填什么 |
| --- | --- | --- |
| **站点地址** | 你的 New API 站点根地址，例如 `https://newapi.example.com`。公网地址必须使用 HTTPS。 | 不是控制台里某个页面的地址；不要带 `/api` 或 `/v1` 路径（误粘贴这两个后缀会自动去掉）。`http://localhost` 仅用于本机调试。 |
| **数字用户 ID** | New API 的 `New-Api-User` 数值，即你的账户数字 ID，例如 `12345`。必须是正整数。 | **不是登录用户名、邮箱、显示名**，也不是 API Key。有些站点不在界面展示这个数字，可询问站点管理员。 |
| **访问令牌（Access Token）** | 在 New API 个人设置 / 访问令牌中生成的个人访问令牌。输入框是密码框，保存后完整令牌不回显；配置面板只显示首尾少量字符、中间用 `*` 遮挡的预览。 | 不是 `sk-` 开头的模型 API Key。 |

保存时会检查格式并尝试读取一次账户钱包：成功会显示当前余额；如果站点拒绝，会明确提示检查“数字用户 ID 与访问令牌是否属于同一账户”。点击面板右上角的刷新图标可立即重新读取余额，按 `Esc` 或点击面板外可关闭。

> **切换站点时请同时填写新令牌。** 令牌栏留空会沿用已保存的令牌，保存并验证时会把它发送到当前填写的站点。请先核对域名，再使用对应账户的令牌。

## 余额刷新时机

- 余额读数首次显示时立即主动读取一次。
- 自动更新只保留在会话结束时：DSH 的运行中会话数量下降（生成回合结束）时读取一次。没有 5 分钟定时器，也没有切回前台时的自动读取。
- 需要随时读取时，点击余额读数，再点配置面板里的刷新余额图标。保存设置时也会验证并读取一次；宿主端合并并发请求。
- 读取失败时保留上次成功的数字；尚未读取时显示 `…`，失败且没有旧数据时显示 `—`。
- 余额反映读取时刻的钱包数值，不是逐 token 的实时账本。

## 隐私与存储

三项设置由 DSH 宿主的凭据存储（`ctx.credentials`）保存为 `NEWAPI_BALANCE_SITE_URL`、`NEWAPI_BALANCE_USER_ID`、`NEWAPI_BALANCE_ACCESS_TOKEN`。配置面板把输入的令牌交给本地 DSH 宿主，由宿主向配置的站点发起请求。完整令牌不会从宿主的配置查询接口返回；接口只返回 `hasAccessToken` 和 `maskedAccessToken`（首尾少量字符、中间为 `*` 的预览）。

- `GET <站点>/api/status`：读取 `quota_per_unit` 与 `quota_display_type`（USD/CNY）。
- `GET <站点>/api/user/self`：使用 `Authorization: Bearer <Access Token>` 和 `New-Api-User: <数字用户 ID>`，读取 `data.quota` 并换算为账户钱包余额。

插件不加载 CDN 资源，没有遥测。它依赖 New API 标准的 `/api/user/self` 和 `/api/status`；如果站点做了改路径、改字段或强制额外验证码，可能不适用。只支持 DSH 内置的 Web UI。

## 更新

本插件直接从 GitHub 安装，没有发布到 npm，也不在官方插件索引里。因此 DSH 不会对此安装来源显示自动的 **Update available**；需要安装者手动重装最新版本：

1. 打开 **Plugins → 已安装插件 → New API balance → Remove（移除）**，并按界面提示确认。
2. 再次点击 **Add plugin**，粘贴同一个地址 `https://github.com/ifzc/dsh-newapi-balance` 并安装。
3. 已填写的站点地址、数字用户 ID、访问令牌保存在 DSH 凭据存储中，**移除插件不会删除这些设置，不需要重新填写**。如果页面仍显示旧版，刷新一次 DSH 页面即可。

也可以直接告诉 DSH 助手：“卸载 `dsh-newapi-balance`，再从 GitHub 重新安装最新版本”。

插件版本显示在 **Plugins** 的插件卡片上；新版本会记录在 [GitHub Releases](https://github.com/ifzc/dsh-newapi-balance/releases)。

## 从 1.x（Airouter 版）升级

这是新的包名和插件 ID。若旧版仍安装，请先在 DSH 插件页卸载旧版，再安装本仓库；旧版的 `cordis.patch.yml` 配置和 `AIROUTER_*` 凭据引用不再读取。在新版配置页重新填写本站地址、数字用户 ID、访问令牌。

## 开发与测试

修改 [src/client.jsx](./src/client.jsx) 后，在仓库根目录重新生成 `client.js`，并将源码和产物一起提交。

```sh
npm install --no-save --package-lock=false sucrase@3.35.1
node build.mjs
node client.test.mjs
```

客户端测试覆盖余额按钮、配置面板、手动刷新和遮挡预览。[宿主测试](./host.test.mjs) 使用真实 Cordis 和模拟凭据、模拟网络响应，检查账户校验、金额换算和并发请求。Windows 默认安装目录下可在临时 PowerShell 会话运行以下命令。

```powershell
$dsh = "$env:LOCALAPPDATA/Programs/DeepSeek Harness"
$env:DSH_INSTALL_DIR = "$dsh/resources/app.asar/dsh"
$env:ELECTRON_RUN_AS_NODE = "1"
& "$dsh/DeepSeek Harness.exe" host.test.mjs
```

反馈问题时请注明 DSH 版本、插件版本和错误提示，隐去站点、用户 ID、余额及令牌。若余额一直显示旧数字，请先手动刷新并查看面板中的错误信息。

## 许可与署名

[MIT](./LICENSE) · 作者：[@ifzc](https://github.com/ifzc)
