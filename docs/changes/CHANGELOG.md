# Changelog

timeline 所有重要变更。分组参考 Keep a Changelog，版本号遵循语义化版本。

> `Unreleased` 汇总 `0.1.0` 之后已合入主干的变更，发布时整体归入下一个版本号。

## [Unreleased]

### Added

- 账号体系：全局最多 2 个账号，`owner` 为管理员，支持创建/删除账号与独立密码
- 日历订阅链接：创建、命名、启用/停用、删除，并提供 `/api/calendar/<token>.ics`
- CalDAV 双向同步：发现入口、按分类的日历集合、全天事件的增删改查
- 记录分类：见面、旅行、约会、纪念日、生日，并按分类着色
- 海报式导出：PNG（1080×1440）与单页 A4 PDF，均在前端本地生成
- HTTPS 开发脚本：`bun run cert:dev` / `bun run dev:https`，用于 macOS 日历本地同步
- 文档基线：需求文档、ADR、验收标准与风险台账

### Changed

- 同一天可存在多个分类的记录，日历点击后通过分类切换分别编辑
- 日历的“今天”高亮、初始月份与“在一起天数”固定按 UTC+8 计算（日期存储仍为 UTC）
- `README.md` 数据库章节改为按 schema v5 描述，并链接 `docs/DATABASE.md`
- 重写 `docs/DATABASE.md`：补齐 v1–v5 迁移、5 张业务表、索引与语句约束
- CI 的 Bun 版本与 Docker 基础镜像对齐（1.4.2）

### Fixed

- 日历订阅的更新/删除按账号隔离，越权请求返回 404
- 修改密码后终止该账号的全部会话并重新签发，旧 Cookie 立即失效
- CalDAV 查询补全 `category` 列，修复按分类过滤恒为空导致写入后回读失败的问题
- CalDAV 写入与回读放入同一事务，回读失败时整体回滚，避免数据半提交
- 修改记录分类命中同日已有分类时返回 409（不再 500），且原记录保持不变
- 同日多分类记录不再只显示第一条

### Docs

- 补充 CalDAV `href` 使用绝对路径的规范说明（RFC 4918 §8.3）
- 新增 ADR-0001 至 ADR-0005 并建立索引
- 新增 `docs/quality/ACCEPTANCE.md` 与 `docs/quality/RISK-REGISTER.md`

## [0.1.0] - 2026-09-02

### Added

- 初始版本