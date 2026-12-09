# 数据库设计文档

> 本文档以 `api/db/migrations.js` 与 `api/db/statements.js` 的实现为准，最后核对于 2026-12-09（schema v5）。

## 技术栈

- **数据库引擎**: SQLite（通过 `bun:sqlite` 驱动）
- **存储路径**: `./data/timeline.db`（受 `DB_PATH` 环境变量控制）
- **日志模式**: WAL（Write-Ahead Logging）
- **迁移系统**: 版本化迁移，记录于 `_migrations` 表

## 存储配置

```javascript
// api/db/index.js
db.run('PRAGMA journal_mode = WAL;')    // WAL 模式，读写不互相阻塞
db.run('PRAGMA synchronous = NORMAL;')  // 正常同步，平衡性能与安全
db.run('PRAGMA foreign_keys = ON;')     // 启用外键约束
db.run('PRAGMA temp_store = MEMORY;')   // 临时对象存于内存
db.run('PRAGMA cache_size = -20000;')   // 约 20MB 页缓存
db.run('PRAGMA busy_timeout = 5000;')   // 忙等 5 秒后报错
```

## 表结构（v5）

### 1. meetings（单日记录）

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT | 自增主键 |
| `date` | TEXT | NOT NULL | 日期（`YYYY-MM-DD`） |
| `note` | TEXT | | 备注 |
| `created_at` | INTEGER | NOT NULL, 默认当前毫秒 | 创建时间 |
| `uid` | TEXT | | CalDAV 事件 UID，多日事件的多条记录共享同一 UID |
| `updated_at` | INTEGER | NOT NULL DEFAULT 0 | 更新时间 |
| `category` | TEXT | NOT NULL DEFAULT `'meetings'` | 分类：见 `api/services/categories.service.js` |

约束与索引：

```sql
UNIQUE(date, category)
CREATE INDEX idx_meetings_date_category ON meetings(date, category);
CREATE INDEX idx_meetings_uid ON meetings(uid);
```

- 同一天同一分类只允许一条记录，由 `UNIQUE(date, category)` 保证。
- 同一天允许存在多个不同分类的记录（例如“见面”+“旅行”）。
- v5 重建表后不再保留 v1 的 `idx_meetings_date` 单列索引，日期查询使用 `idx_meetings_date_category`。

### 2. settings（应用设置）

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `key` | TEXT | PRIMARY KEY | 设置键名 |
| `value` | TEXT | NOT NULL | 设置值 |
| `updated_at` | INTEGER | NOT NULL, 默认当前毫秒 | 更新时间 |

当前使用的键：

- `password_hash`：管理员密码的 bcrypt 哈希
- `password_is_default`：`1` 表示仍使用初始密码，`0` 表示已修改

### 3. sessions（登录会话）

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `token` | TEXT | PRIMARY KEY | 原始 token 的 SHA-256 摘要 |
| `expires` | INTEGER | NOT NULL | 过期时间（毫秒） |
| `created_at` | INTEGER | NOT NULL, 默认当前毫秒 | 创建时间 |
| `user_id` | INTEGER | REFERENCES users(id) ON DELETE CASCADE | 所属账号 |

```sql
CREATE INDEX idx_sessions_expires ON sessions(expires);
CREATE INDEX idx_sessions_user_id ON sessions(user_id);
```

- 数据库中不保存原始 token，只保存摘要。
- 删除账号时，其会话随外键级联删除。

### 4. users（账号）

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT | 自增主键 |
| `username` | TEXT | NOT NULL UNIQUE | 用户名（仅英文、数字、下划线、连字符） |
| `password_hash` | TEXT | NOT NULL | bcrypt 哈希 |
| `created_at` | INTEGER | NOT NULL, 默认当前毫秒 | 创建时间 |
| `updated_at` | INTEGER | NOT NULL, 默认当前毫秒 | 更新时间 |
| `role` | TEXT | NOT NULL DEFAULT `'user'` | `admin` 或 `user` |

```sql
CREATE UNIQUE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_role ON users(role);
```

- 全局最多 2 个账号，由服务层校验。
- `owner` 在迁移 v4 中被设为 `admin`；管理员账号不允许删除。

### 5. calendar_subscriptions（日历订阅链接）

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT | 自增主键 |
| `name` | TEXT | NOT NULL | 订阅名称 |
| `token` | TEXT | NOT NULL UNIQUE | 订阅凭证 |
| `enabled` | INTEGER | NOT NULL DEFAULT 1, CHECK IN (0,1) | 是否启用 |
| `access_count` | INTEGER | NOT NULL DEFAULT 0 | 访问次数 |
| `last_accessed_at` | INTEGER | | 最近访问时间 |
| `created_at` | INTEGER | NOT NULL, 默认当前毫秒 | 创建时间 |
| `updated_at` | INTEGER | NOT NULL, 默认当前毫秒 | 更新时间 |
| `user_id` | INTEGER | REFERENCES users(id) ON DELETE CASCADE | 所属账号 |

```sql
CREATE INDEX idx_calendar_subscriptions_token ON calendar_subscriptions(token);
CREATE INDEX idx_calendar_subscriptions_user_id ON calendar_subscriptions(user_id);
```

- 订阅链接按账号隔离：更新/删除必须同时匹配 `id` 与 `user_id`，非本人操作返回 404。

### 6. _migrations（迁移日志）

| 字段 | 类型 | 约束 | 说明 |
|------|------|------|------|
| `version` | INTEGER | PRIMARY KEY | 迁移版本号 |
| `description` | TEXT | | 迁移描述 |
| `applied_at` | INTEGER | NOT NULL | 执行时间（毫秒） |

## 迁移历史

| 版本 | 描述 | 关键变更 |
|------|------|----------|
| v1 | 初始表结构 | 创建 `meetings`、`settings`、`sessions` 及索引 |
| v2 | 新增日历订阅链接表 | 创建 `calendar_subscriptions` |
| v3 | 新增账号与 CalDAV 同步字段 | 创建 `users`；`sessions` / `calendar_subscriptions` 增加 `user_id`；`meetings` 增加 `uid`、`updated_at` |
| v4 | 为账号增加管理员角色 | `users` 增加 `role`，`owner` 设为 `admin` |
| v5 | 新增见面记录分类 | 重建 `meetings`（`category` + `UNIQUE(date, category)`），历史数据归入 `meetings` 分类 |

迁移执行逻辑（`api/db/migrations.js`）：

```javascript
const current = db.query('SELECT MAX(version) as v FROM _migrations').get()?.v || 0
for (const migration of migrations) {
  if (migration.version > current) {
    db.transaction(() => {
      for (const sql of migration.up) db.run(sql)
      db.run('INSERT INTO _migrations (version, description, applied_at) VALUES (?, ?, ?)',
        [migration.version, migration.description, Date.now()])
    })()
  }
}
```

- 每个版本在一个事务内执行，失败即回滚。
- 新增迁移必须追加到数组末尾并使用递增版本号，不得修改已发布版本。

## 预编译语句

所有 SQL 集中在 `api/db/statements.js`，启动时预编译为 `preparedStatements`。按模块分组：

| 模块 | 代表语句 | 说明 |
|------|----------|------|
| 设置 | `getSetting` / `setSetting` | `INSERT OR REPLACE` 写入 |
| 会话 | `createSession` / `getSession` / `deleteSession` / `deleteSessionsByUser` / `deleteSessionsByUserExcept` / `cleanupExpiredSessions` | `getSession` 关联 `users` 返回用户名 |
| 账号 | `getUsers` / `getUserByUsername` / `insertUser` / `updateUserRole` / `updateUserPassword` / `deleteUser` | 删除账号前清理订阅 |
| 见面 | `getMeetings` / `getMeetingsByCategory` / `getMeetingByDate` / `getMeetingById` / `insertMeeting` / `updateMeetingNote` / `deleteMeeting` | 列表按 `date DESC, id DESC` |
| CalDAV / ICS | `getCalDavMeetings*` / `getIcsMeetings` / `deleteMeetingsByUid` | 查询结果必须带上 `category` |
| 订阅 | `getCalendarSubscriptionsByUser` / `getCalendarSubscriptionById` / `getCalendarSubscriptionByToken` / `touchCalendarSubscription` | 按 `user_id` 过滤 |

> 修改 SQL 时请同步检查依赖列：CalDAV 与 ICS 查询若漏选 `category`，会导致按分类过滤恒为 false。

## 数据完整性规则

1. `meetings` 的 `(date, category)` 唯一；改分类前服务层预检冲突并返回 409。
2. `sessions.user_id` 与 `calendar_subscriptions.user_id` 外键指向 `users`，删除账号级联清理。
3. `meetings` 不绑定账号：账号删除后记录保留（产品约定）。
4. `calendar_subscriptions.token` 唯一，停用/删除后旧 URL 立即失效。
5. CalDAV 事件以 `uid` 归组；删除事件会删除该 UID 下的全部日期。

## 配置项

```javascript
// api/config/index.js
export const CONFIG = {
  PORT: Number(process.env.PORT) || 3000,
  PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL?.replace(/\/+$/, '') || '',
  CALDAV_DEBUG: ['1', 'true'].includes(process.env.CALDAV_DEBUG?.toLowerCase()),
  DB_PATH: process.env.DB_PATH || './data/timeline.db',
  SESSION_DURATION: Number(process.env.SESSION_DURATION) || 24 * 60 * 60 * 1000,
  SESSION_CLEANUP_INTERVAL: 6 * 60 * 60 * 1000,
  STATIC_CACHE_MAX_AGE: 31536000,
  MAX_REQUEST_BODY_SIZE: 1024 * 1024,
  DEFAULT_PASSWORD: process.env.DEFAULT_PASSWORD || ''
}
```

## 环境变量

| 变量 | 说明 |
|------|------|
| `DB_PATH` | 数据库文件路径 |
| `PORT` | 后端服务端口（默认 3000） |
| `SESSION_DURATION` | 会话有效期（毫秒） |
| `DEFAULT_PASSWORD` | 首次初始化账号密码；初始化新库前必须设置 |
| `PUBLIC_BASE_URL` | 可选公网 Origin，用于覆盖代理头推导并参与 Origin 校验（CalDAV href 固定为绝对路径） |
| `CALDAV_DEBUG` | 设为 `1`/`true` 时输出 CalDAV 请求与响应日志 |

## 存储位置与备份

- **生产/开发**: `./data/timeline.db`（WAL 模式会同时生成 `-wal` / `-shm` 文件）
- **Docker**: 宿主 `./data` 挂载到容器 `/app/data`
- **备份**: 当前未内置自动备份。手动备份请先停止写入或使用 `sqlite3 data/timeline.db ".backup backup.db"`，直接复制主文件可能丢失 WAL 中的最新事务。