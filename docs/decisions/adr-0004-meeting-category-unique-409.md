# ADR-0004：见面记录按 (date, category) 唯一，冲突返回 409

- 状态：已接受
- 日期：2026-12-09
- 相关：`api/db/migrations.js` v5、`api/services/meetings.service.js`、`api/controllers/meetings.controller.js`

## 背景

v5 迁移把 `meetings.date` 的全局唯一约束改为 `UNIQUE(date, category)`，允许同一天记录多个
分类。但更新分类时若目标分类当天已存在记录，SQLite 会抛出 `SQLITE_CONSTRAINT_UNIQUE`，
原实现未处理，接口返回 500 且错误信息无意义。前端也只能看到当天第一条记录。

## 决策

1. 数据库保留 `UNIQUE(date, category)` 作为最终约束。
2. 更新分类前先查询该记录所在日期与目标分类：
   - 目标分类已被占用 → 抛出业务错误 `MEETING_CATEGORY_CONFLICT`；
   - 控制器捕获后返回 **409** 与中文提示（如“该日期已存在「旅行」记录”）；
   - 未命中则执行更新。
3. 兜底：若并发导致预检失效、UPDATE 仍触发唯一约束（`SQLITE_CONSTRAINT_UNIQUE` / errno 2067），
   同样映射为 409。
4. 前端弹窗接收当天全部记录，通过分类下拉框切换编辑对象，避免误改或重复创建。

## 影响

- 分类冲突不再产生 500，也不会出现“报错但数据已改”的半更新。
- 前端同一天的多条记录都可访问；分类下拉框中已有分类会标注“（已记录）”。
- 新增分类时需同时更新 `MEETING_CATEGORIES`、校验枚举与前端常量。

## 参考

- SQLite 扩展错误码：`SQLITE_CONSTRAINT_UNIQUE`（2067）
- RFC 9110 §15.5.10（409 Conflict）