# ADR-0005：日历“今天”固定使用 UTC+8

- 状态：已接受
- 日期：2026-12-09
- 相关：`api/utils/dateParser.js`、`web/src/utils/dateParser.js`、`web/src/calendar/render.js`、`web/src/state.js`、`web/src/main.js`

## 背景

后端日期解析与存储统一使用 UTC。前端此前用浏览器本地时间构造 `Date`，再用 `getUTC*`
取“今天”，实际得到的是 UTC 日期：在 UTC+8 的 00:00–08:00 之间，高亮会落在前一天。
自检第 8 项记录了该口径不一致。

产品确认：目标用户使用 UTC+8 时间，展示层按 UTC+8 判断“今天”。

## 决策

- 新增 `DISPLAY_UTC_OFFSET_HOURS = 8`、`toDisplayDate()`、`todayInDisplayZone()`，
  放在前后端共享的 `dateParser.js` 中，两份文件保持字节级一致。
- 以下位置统一改用 `toDisplayDate()`：
  1. 日历“今天”高亮；
  2. 初始展示的年/月（`state.js`）；
  3. “在一起天数”的结束日期；
  4. 导出海报的“今天”与下载文件名日期。
- 日期本身仍按 `YYYY-MM-DD` 存储和比较，迁移、CalDAV、ICS 均不受影响。

## 影响

- UTC+8 用户在凌晨时段看到的“今天”与手机系统日期一致。
- 其他时区用户看到的是 UTC+8 日期；这是产品选择，不是通用时区适配。
- 导出海报的“在一起天数”与下载文件名同样使用展示日期（UTC+8）；PDF 元数据中的创建时间仍按 UTC 写入。
- 新增测试覆盖 16:00Z 边界、跨月/跨年与自定义偏移。

## 参考

- `api/utils/dateParser.test.js` — display time zone 测试组
- `docs/quality/RISK-REGISTER.md` R-01