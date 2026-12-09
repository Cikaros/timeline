# ADR-0002：资源归属用限定查询，越权统一返回 404

- 状态：已接受
- 日期：2026-12-09
- 相关：`api/db/statements.js`、`api/services/subscriptions.service.js`、`api/controllers/subscriptions.controller.js`

## 背景

日历订阅的更新/删除原先只按 `id` 操作，任何已登录账号都能改动他人的订阅（IDOR/BOLA）。
自检复现：账号 B 对账号 A 的订阅发起更新请求返回 200，并成功改名。

## 决策

1. SQL 层按“对象 + 归属”限定：

   ```sql
   UPDATE calendar_subscriptions SET ... WHERE id = ? AND user_id = ?
   DELETE FROM calendar_subscriptions WHERE id = ? AND user_id = ?
   ```

2. 服务层强制要求 `userId`，控制器从当前会话（`getCurrentUser(req)?.userId`）传入，绝不使用请求体中的用户标识。
3. 受影响行数为 0 时统一返回 **404**，不区分“不存在”和“不属于你”，避免泄露资源是否存在。

## 理由

- OWASP API Security Top 10（API1:2023 BOLA）要求对每个使用客户端 ID 访问对象的操作做对象级授权。
- OWASP 推荐的作用域查询写法（`current_user.projects.find(id)`）比“先查再判断”更不易出现竞态与遗漏。
- RFC 9110 §15.5.5 允许用 404 隐去资源存在性；此处选择 404 而非 403。

## 影响

- 所有针对订阅的写操作必须带 `user_id` 条件；新增类似资源时复用该模式。
- 不再需要“先查后改”的检查，减少一次查询与竞态窗口。
- 测试需覆盖“账号 B 操作账号 A 的 id 返回 404”。

## 参考

- OWASP API Security Top 10 2023 — API1 Broken Object Level Authorization
- OWASP Authorization Cheat Sheet、IDOR Prevention Cheat Sheet
- RFC 9110 §15.5.5