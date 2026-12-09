# ADR-0003：修改密码后终止该账号的全部会话

- 状态：已接受
- 日期：2026-12-09
- 相关：`api/services/users.service.js`、`api/controllers/auth.controller.js`

## 背景

修改密码时原实现只删除“其他”会话，保留当前会话。自检复现：改密后，另一浏览器持有的旧
Cookie 仍可访问 `/api/settings`。攻击者若已窃取会话，改密无法将其踢出。

## 决策

修改密码时：

1. 写入新密码哈希并清除 `password_is_default`；
2. `DELETE FROM sessions WHERE user_id = ?`，删除该账号**全部**会话（包括发起请求的会话）；
3. 在同一响应中签发全新 token 并写入新 Cookie。

## 理由

- OWASP Session Management Cheat Sheet 要求密码变更后必须轮换会话 ID，旧会话必须销毁。
- ASVS 5.0 7.2.4 / 7.4.1 要求认证或再认证后终止当前 token，且服务端必须真正失效。
- ASVS 7.4.3 只要求提供“终止其他会话”的选项，本实现更严格，属主动加固。

## 影响

- 用户改密后其他设备立即掉线，需要重新登录。
- 当前浏览器凭响应中的新 Cookie 保持登录，前端无需额外处理。
- 会话表以 `user_id` 维度清理，依赖 v3 迁移增加的 `sessions.user_id`。

## 参考

- OWASP Session Management Cheat Sheet — Renew the Session ID After Any Privilege Level Change
- OWASP Forgot Password Cheat Sheet
- OWASP ASVS 5.0 §7.2.4、§7.4.1、§7.4.3