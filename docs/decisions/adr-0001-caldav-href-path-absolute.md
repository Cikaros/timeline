# ADR-0001：CalDAV 响应使用绝对路径 href

- 状态：已接受
- 日期：2026-12-09
- 相关：README“CalDAV 同步”、`api/services/caldav.service.js`、提交 `92c4037`

## 背景

CalDAV 的 Multi-Status 响应需要返回资源 `href`。服务端返回的是绝对路径形式（例如
`/caldav/calendars/owner/travel/<uid>.ics`），而不是完整的
`https://host/caldav/...`。自检曾把这种写法判为“不合规”。

## 调研结论

- RFC 4918 §8.3 明确允许两种形式：完整 URI 或相对引用；WebDAV 扩展中使用的相对引用只有
  **absolute path**（`path-absolute`）。§14.7 规定 `href` 为 `Simple-ref`。
- 同一 Multi-Status 响应内的 `href` 必须格式一致，且不得包含点段或与请求 URI 不匹配的前缀。
- RFC 4791（CalDAV）没有额外限制，`calendar-multiget` 的请求示例本身就使用绝对路径。
- 客户端按 RFC 3986 §5 相对请求 URI 解析；Evolution 使用 `g_uri_parse_relative`，
  sabre/dav 自身也输出 `<d:href>/calendars/johndoe/home/</d:href>` 这类绝对路径。

## 决策

保持绝对路径 `href`，不改为完整 URL。

理由：

1. 规范允许，且主流客户端实际支持；
2. 完整 URL 依赖 `Host` / `X-Forwarded-*` 推导，反向代理、端口与协议不一致时会生成错误地址；
3. 同一响应内格式统一即可满足 RFC 4918 的一致性要求。

## 影响

- 需要在 README 中说明该格式，避免再次被误判。
- 极老的、不按 RFC 3986 解析相对引用的客户端可能不兼容；当前未收到此类反馈。

## 参考

- RFC 4918 §8.3、§8.3.1、§14.7
- RFC 4791 §7.9、§9.10
- RFC 3986 §5
- sabre/dav 客户端开发文档