# dsh-airouter-balance

在 DeepSeek Harness（DSH）输入框下方的状态栏末端，安静地显示 Airouter 账户余额。

**A small DeepSeek Harness plugin that shows your Airouter account balance below the composer.**

## 安装 / Install

1. 在 DSH 中正常配置 Airouter 模型，并使用现有的 API Key。插件默认读取 DSH 凭据 `OPENAI_API_KEY`。
2. 在 Airouter 控制台的令牌设置中为这个 API Key 开启“允许查询用户额度”。这样 `/api/usage/token/` 才会返回账户的 `user_quota`。
3. 打开 DSH 的 **Plugins → Add plugin**，粘贴 `https://github.com/ifzc/dsh-airouter-balance` 并安装。
   也可以让 DSH 助手调用 `plugin_manager` 的 `install_bundle`，目标填 `github:ifzc/dsh-airouter-balance`。
4. 打开任意会话，输入框下方的状态栏末尾会显示 `余额 $123.45`。

在 DSH Desktop `0.3.0-rc.4` 上验证。插件没有运行时 npm 依赖，安装时不需要构建脚本。

### 如果余额没有显示

- **API Key 的凭据名不是 `OPENAI_API_KEY`**：在 DSH 的插件配置中把 `apiKeyEnv` 改成实际使用的凭据引用名。
- **Airouter 令牌不允许查询账户额度**：普通模式不会把无限额令牌的负的“令牌已用额度”当作账户余额。此时可以改用下面的账户钱包模式；或者等到该 Airouter 网关支持 `user_quota` 并开启权限。

## 账户钱包模式（可选，最准确）

Airouter 的账户钱包还可以通过 `GET /api/user/self` 的 `data.quota` 读取。这个接口需要一个**访问令牌**（Access Token，不是模型 API Key）和数字账户 ID。插件只从 DSH 的凭据存储读取它们，不把值写进配置。

在 DSH 的凭据存储（Desktop 默认是 `%USERPROFILE%\.dsh\.credentials.yaml`，macOS/Linux 是 `~/.dsh/.credentials.yaml`）已有的 `refs:` 下添加两项，保留文件里原有的其他项：

```yaml
refs:
  AIROUTER_ACCOUNT_ID: "123"       # New-Api-User，你的数字账户 ID
  AIROUTER_ACCESS_TOKEN: "在此填写访问令牌"   # Airouter 个人设置中的访问令牌
```

两个引用都成功解析时，插件会用它们读取账户钱包；任一缺失时会回退到上面的模型 API Key 模式。访问令牌的读取权限高于普通 API Key，请只保存在 DSH 凭据存储中，不要提交到代码仓库或发给别人。

## 行为

- 在输入框下方、原生的上下文占用百分比之后显示纯文本，不占用模型选择器。
- 是静态读数，不是按钮：没有点击刷新、悬停浮层或键盘操作。
- 页面打开时读取一次；DSH 的运行中会话数量下降（生成回合结束）时更新。
- 5 分钟低频兜底；页面从后台回到前台且读数超过 60 秒时也会更新。宿主端合并并发请求。
- 读取失败时保留上次成功的数字；初次读取前显示 `…`，从未成功时显示 `—`。
- 余额变化只会在上述时机反映，不是逐 token 的实时账本。

## 配置

默认值都在 [cordis.patch.yml](./cordis.patch.yml)：

| 字段 | 默认值 | 用途 |
| --- | --- | --- |
| `baseURL` | `https://airouter.ziggie.cn/v1` | Airouter 网关地址；宿主只接受该 HTTPS 主机 |
| `apiKeyEnv` | `OPENAI_API_KEY` | 普通模式的 DSH 凭据引用名 |
| `accessTokenRef` | `AIROUTER_ACCESS_TOKEN` | 账户钱包模式的访问令牌引用名 |
| `accountIdRef` | `AIROUTER_ACCOUNT_ID` | 账户钱包模式的数字账户 ID 引用名 |

查看 [DSH 插件配置文档](https://deepseek-harness.github.io/deepseek-harness/) 了解如何在当前 profile 中覆盖 `config`。更改配置后由 DSH 重新加载插件。仓库的默认配置只包含凭据引用名，不包含任何令牌、账户 ID 或邮箱。

## 隐私与请求

余额由本机 DSH 宿主持有凭据查询；浏览器只收到 `{ ok, available, currency, updatedAt }`，不接触 API Key 或访问令牌。宿主注册的 `/plugins/airouter-balance/balance` 路由需要 DSH 登录鉴权。

- `GET https://airouter.ziggie.cn/api/status`：读取 `quota_per_unit` 与 `quota_display_type`（USD/CNY）。
- 普通模式：`GET /api/usage/token/`，使用 `OPENAI_API_KEY`。
- 账户钱包模式：`GET /api/user/self`，使用 `AIROUTER_ACCESS_TOKEN` 和 `New-Api-User: <AIROUTER_ACCOUNT_ID>`。

没有遥测，没有 CDN 资源，也没有运行时第三方依赖。网络失败时只记录不含令牌的简短错误。源代码：[index.js](./index.js)、[src/client.jsx](./src/client.jsx)；安装的 [client.js](./client.js) 是它的生产构建。

## 开发与测试

`client.js` 已随仓库提交，直接安装即可，无需构建。修改 `src/client.jsx` 后安装 `sucrase@3.35.1`，把 `NODE_PATH` 指向其 `node_modules`，再运行 `node build.mjs`。

- `node client.test.mjs`：验证只注册到输入框下方的 `conversation.composer.dock`，读数不是按钮，无悬停浮层，清理正确。
- `host.test.mjs`：使用真实 Cordis Context 和模拟的 DSH 凭据/远端响应，覆盖账户钱包、普通回退、货币与额度换算、错误保留、并发合并。在 DSH 自带的运行时中执行（需要 `DSH_INSTALL_DIR`）；不访问真实网络或真实凭据。

## 许可

[MIT](./LICENSE) · 作者：[@fengzc](https://github.com/fengzc)
