# 验收标准与验证记录

> 适用范围：`docs/requirements/REQUIREMENTS.md` 中已实现的功能需求。
> 最后更新：2026-12-09。

## 1. 通用验收命令

在仓库根目录执行：

```bash
bun install --frozen-lockfile
bun test
bun run build
```

判定标准：

- `bun test` 全部通过（0 fail）；
- `bun run build` 退出码 0 并生成 `dist/`；
- 涉及 API 变更时，额外启动 `bun run api` 做接口冒烟。

> PowerShell 下把 stderr 重定向到文件时，`bun` 可能显示 `Exit code: 1`，应以 `$LASTEXITCODE` 为准。

## 2. 功能需求验收

| 需求 | 验收方式 | 证据 |
|------|----------|------|
| FR-1 登录与会话 | 单元测试 + API 冒烟 | `api/services/users.service.test.js`；登录 → 未改密访问返回 403 → 改密后返回 200 |
| FR-2 账号管理 | 单元测试 + API 冒烟 | `users.service.test.js`（最多 2 个账号、管理员不可删、改密后旧会话 401） |
| FR-3 见面记录 | 单元测试 + API 冒烟 | `api/services/meetings.service.test.js`、`web/src/calendar/day-meetings.test.js`；同日多分类可分别编辑，分类冲突返回 409 |
| FR-4 统计与日历视图 | 手动检查 + 单元测试 | 日历切换月份、统计数与 `GET /api/meetings` 一致；`dateParser.test.js` 覆盖 UTC+8 的“今天”边界 |
| FR-5 日历订阅 | 路由测试 + API 冒烟 | `api/routes/subscriptions.test.js`；账号 B 操作账号 A 的订阅返回 404 |
| FR-6 CalDAV | 服务测试 + 路由测试 | `api/services/caldav.service.test.js`、`api/routes/caldav.test.js`；PUT/GET/REPORT/DELETE 全链路 |
| FR-7 导出 | 纯函数单元测试 + 浏览器手测 | `web/src/export/*.test.js`；PNG/PDF 下载与离线导出 |
| FR-8 安全与运维 | 中间件测试 + API 冒烟 | `api/middleware/cors.test.js`、`api/routes/health.test.js`、`api/utils/rate-limit.test.js` |

## 3. 本轮缺陷修复验收

| 项 | 缺陷 | 验收标准 | 状态 |
|----|------|----------|------|
| 8 | “今天”按 UTC 计算，凌晨时段可能高亮前一天 | “今天”高亮、初始月份、天数统计使用固定 UTC+8；边界测试通过 | 已修复 |
| 9 | 同日多分类只显示第一条 | 点击日期可切换分类分别编辑；纯函数测试覆盖按日期取多条记录 | 已修复 |
| 16 | CalDAV 写入 category 缺失导致回读失败、数据半提交 | PUT 返回 201/204；写入与回读同事务；回读失败整体回滚 | 已修复 |
| 38 | CalDAV `<D:href>` 使用绝对路径被误判为不合规 | 文档与 ADR 说明 RFC 4918 §8.3 允许 path-absolute，客户端按 RFC 3986 解析 | 已修复（文档澄清，无需改代码） |
| 49 | `docs/DATABASE.md` 与 schema 严重漂移 | 文档覆盖 v5 的 5 张业务表、索引、迁移与语句约束 | 已修复 |
| 50 | `README.md` 数据库章节遗漏表与字段 | README 列出 5 张业务表 + 迁移表并链接 DATABASE.md | 已修复 |
| 60 | 订阅更新/删除未按账号隔离 | 越权更新/删除返回 404，数据不变 | 已修复 |
| 61 | 改密后旧会话仍可用 | 改密删除该用户全部 session，旧 Cookie 访问返回 401 | 已修复 |
| 69 | CI 的 Bun 版本与 Docker 不一致 | CI `bun-version` 与 `oven/bun` 镜像一致（1.4.2） | 已修复 |
| 71 | `REQUIREMENTS.md` 为空骨架 | 填充已实现需求、验收标准与范围边界 | 已修复 |
| 72 | `CHANGELOG.md` 仅有初始化记录 | 补齐 Unreleased 变更并说明维护规则 | 已修复 |
| 73 | ADR 索引为空 | 建立索引并补充 4 条关键决策 | 已修复 |
| 74 | 缺少质量/风险文档 | 新增验收标准与本风险台账 | 已修复 |
| 75 | 改分类撞唯一约束返回 500 | 预检 + 唯一约束兜底，返回 409 与中文提示 | 已修复 |

## 4. 手工验收清单

1. 同日添加“见面”与“旅行”记录，分别点击分类编辑，刷新后内容保持。
2. 把“见面”记录改为“旅行”，提示“该日期已存在「旅行」记录”，原记录不变。
3. 使用 CalDAV 客户端创建跨 2 天的事件，确认生成 2 条记录且事件可再次编辑/删除。
4. 修改密码后，另一浏览器中的旧会话被登出。
5. 账号 B 无法通过接口修改/删除账号 A 的订阅链接。