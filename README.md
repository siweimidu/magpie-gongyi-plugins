# magpie-gongyi-plugins

两个公益中转站的 **Magpie provider 插件** —— `apifuli（AI福利站）`、`100milionseek`。

一个仓库、一条命令装好两个站，装完即可在 [Magpie](https://usemagpie.ai) 里选用这些站的模型；支持**多账号**（多把 Key 轮换）与**每日自动签到**。

> 纯 ESM、零依赖、无绝对路径、无硬编码账号 —— 换任何装了 Magpie 的电脑都能用，用你自己的账号登录即可。
> （原「星驰API」已移除：它的签到需要 Cloudflare 人机验证且 token 会轮换，不适合无状态插件，改由本地脚本 / DSH 定时任务负责。）

## 安装（一条命令）

```bash
magpie plugin add github:siweimidu/magpie-gongyi-plugins
magpie plugin list        # 可见 gongyi-apifuli / gongyi-100milionseek
```

## 登录

每个 provider 用**模型 Key**登录（站点控制台创建令牌），可选填站点账号用于签到：

| Provider | 命令 | 模型 Key | 可选签到凭据 |
|---|---|---|---|
| apifuli | `magpie plugin login gongyi-apifuli` | `sk-…` | 账号邮箱 + 密码 |
| 100milionseek | `magpie plugin login gongyi-100milionseek` | `hms-…`（同时就是签到凭据） | 无需额外填 |

也可在 Magpie 图形界面 → Providers 里登录。

## 多账号（可加很多个账号）

- 一个 provider 支持**多个账号**：每登一次填一个**不同的模型 Key**（+该账号签到信息）就新增一个账号；同一个 Key 重登只是替换，不会重复。
- 命令行可重复 `magpie plugin login <provider>` 依次添加。
- 实现上：`authorize()` 返回稳定 `accountId = gongyi:sha256(key)`，magpie 据此把不同 Key 存成不同账号；账号行会显示该账号邮箱。

## 每天自动签到

- Magpie 自带「插件每日签到」会**逐个账号**调用 `checkin`（apifuli 账号密码、100milionseek Key 本身），全部账号可自动签到。
- 也可以在 Magpie 设置里手动触发，或对单个账号点「立即签到」。
- 未填签到凭据也能正常用模型。

## 可用模型

| Provider | 模型 |
|---|---|
| apifuli | `gpt-6.1-sol`、`gpt-6.2-sol` |
| 100milionseek | `deepseek-v4.1-flash-free`、`jev-1.13-free` |

> 名单在 `lib/sites.mjs` 的 `models` 里，可自行修改。

## 结构 / 安全 / 许可

- `index.mjs` 导出 2 个插件函数；`lib/relay.mjs` 通用构建器（config/auth/loader/usage/checkin/models）；`lib/sites.mjs` 两站规格与签到。
- 仓库**不含任何账号、密钥、令牌**；凭据只存在你本机 Magpie 本地存储。
- 第三方公益站接入，与各站官方无关，额度/可用性以各站为准，请遵守各站条款自行评估风险。
- License: [MIT](./LICENSE)
