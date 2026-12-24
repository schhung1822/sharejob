# Kết nối AI qua MCP & Kho tri thức tuyển dụng

Mỗi ứng viên tạo **1 khoá MCP** (số lượng cấu hình được) để dùng AI của riêng họ (Claude, ChatGPT, Gemini, Cursor...) sửa CV với **tri thức tuyển dụng** do admin biên soạn: tiêu chí tuyển dụng theo ngành / vị trí / công ty (có mức quan trọng 1-5 sao), đặc điểm công ty, bố cục CV chuẩn, mẫu CV.

Quyết định của chủ dịch vụ (09/11/2026):

- Xác minh trước khi tạo key: **email** (đăng nhập Google/link một lần = đã xác minh, hoặc OTP email) + **SĐT bằng OTP qua ZNS**.
- **MCP không đọc hồ sơ/CV của ứng viên.** Chỉ trả tri thức đã xuất bản. Ranh giới PII (CLAUDE.md §0) giữ nguyên.
- URL kết nối: `https://<domain đang deploy>/mcp?key=<API_KEY>` (domain lấy từ `APP_URL` → host request → Cài đặt › Website, xem `src/server/mcp/url.ts`). Không hard-code noti.vn.
- Mọi thứ cấu hình trong Admin.

## 1. Thành phần

```
Ứng dụng AI của người dùng ── POST /mcp?key=... (Streamable HTTP, stateless, JSON) ──┐
                                                                                    ▼
src/app/mcp/route.ts ─► resolveKey() (src/server/mcp/keys.ts, cache 60s)
                     ─► rate limit (Redis, fallback bộ nhớ) ─► McpServer (SDK) ─► tools
                     ─► McpUsageLog (không lưu nội dung)                        │
                                                                                ▼
                                   src/server/knowledge/query.ts (chỉ đọc PUBLISHED)
                                                                                ▲
Admin › Kho tri thức (CRUD + xuất bản) ─────────────────────────────────────────┤
Admin › Nhập liệu bằng AI: nguồn thô ─► job knowledge.extract ─► AI router ─► KnowledgeDraft ─► duyệt ─► xuất bản
```

## 2. Dữ liệu (prisma/schema.prisma)

| Bảng | Ghi chú |
|---|---|
| `User.emailVerifiedAt`, `phoneVerifiedAt`, `verifiedPhoneEnc`, `verifiedPhoneHash` (unique) | SĐT đã xác minh tách khỏi SĐT trên CV (`CandidateProfile.phoneEnc`). 1 SĐT chỉ xác minh cho 1 tài khoản. |
| `VerificationCode` | OTP: `codeHash = HMAC(id:code)`, hết hạn, số lần thử. Không lưu mã gốc. |
| `McpKey` | `prefix` (hiển thị), `keyHash` (HMAC, tra cứu), `keyEnc` (chủ tài khoản xem lại URL), `status` ACTIVE/SUSPENDED/REVOKED, hạn mức riêng (null = theo cài đặt), `statusReason/By/At`. |
| `McpUsageLog` | method, tool, client, `ipHash`, status, errorCode, latency. **Không lưu tham số/nội dung.** |
| `FieldCategory` | = **Ngành** (danh mục sẵn có). |
| `JobRole` | Vị trí thuộc ngành, aliases, cấp bậc, từ khoá. |
| `Company` | Tổng quan, văn hoá, quy trình tuyển, lưu ý, nguồn tham khảo. |
| `HiringCriteria` | scope FIELD/ROLE/COMPANY (+ seniority tuỳ chọn), `items` = [{label, description, importance 1-5, kind must/nice/redflag, keywords, evidence}]. |
| `CvGuideline` | Bố cục CV theo ngành/vị trí × cấp bậc: sections, số trang, tips, pitfalls, câu mẫu `{{bien}}`, template gợi ý. |
| `KnowledgeSource` / `KnowledgeDraft` | Nguồn thô (đã redact) và bản nháp AI chờ duyệt. |

Trạng thái tri thức: `DRAFT` → `PUBLISHED` → `ARCHIVED`. MCP chỉ đọc `PUBLISHED`. Kiểu dữ liệu & Zod dùng chung: `src/server/knowledge/schema.ts`.

## 3. Cài đặt (src/server/settings.ts)

- `mcp`: bật/tắt, tên máy chủ, instructions gửi cho AI, yêu cầu xác minh, số key/user, hạn key, hạn mức ngày/phút, cho phép header Bearer, ngưỡng IP/ngày + tự tạm khoá, thời hạn lưu nhật ký, chèn link về site, bật/tắt + sửa mô tả từng tool, prompt soạn sẵn.
- `verification`: tin email đăng nhập, độ dài OTP, hạn OTP, số lần thử, thời gian chờ gửi lại, số lần gửi/ngày.
- `knowledge`: giới hạn ký tự nguồn thô, tự xuất bản (mặc định tắt), hiện nguồn tham khảo.

Màn hình: **Admin › MCP & tri thức › Cài đặt MCP** (quyền `mcp.manage`).

## 4. Quyền (src/server/auth/rbac.ts)

| Quyền | Chủ sở hữu | Quản lý vận hành | Chăm sóc người dùng | Nội dung | Vai trò khác |
|---|---|---|---|---|---|
| `knowledge.manage` - kho tri thức, nhập liệu AI, duyệt | ✓ | ✓ | - | ✓ | - |
| `knowledge.publishCompany` - xuất bản thông tin/tiêu chí về công ty cụ thể | ✓ | ✓ | - | - | - |
| `mcp.view` - xem key, nhật ký, tạm khoá/mở lại key | ✓ | ✓ | ✓ | - | - |
| `mcp.manage` - thu hồi key, hạn mức riêng, cài đặt MCP | ✓ | ✓ | - | - | - |

Tuyển dụng, Kế toán, Chỉ xem không xem được MCP (nhật ký sử dụng có thể là dữ liệu nhạy cảm theo NĐ 356/2025). Email/SĐT bị che với admin thiếu `candidates.viewPii`. Mọi thao tác ghi `AuditLog`.

## 5. Endpoint /mcp

- `src/app/mcp/route.ts`, runtime Node. `POST` = JSON-RPC (SDK `@modelcontextprotocol/sdk`, `WebStandardStreamableHTTPServerTransport`, stateless, `enableJsonResponse: true`). `GET`/`DELETE` → 405. `OPTIONS` → CORS.
- Key: query `key` hoặc `Authorization: Bearer <key>` (nếu `mcp.allowHeaderAuth`).
- Từ chối → HTTP 401/403 + JSON-RPC error với thông điệp tiếng Việt (`DENY_REASONS`). Quá hạn mức → 429.
- **Không bao giờ log `req.url`, query string hay key.** Lỗi chỉ log mã lỗi.
- Mỗi request: 1 dòng `McpUsageLog` + `McpKey.lastUsedAt/totalCalls/lastClient`.
- Lạm dụng: đếm IP khác nhau/24h theo key (`ipHash`); vượt `maxIpsPerDay` → cảnh báo trên Admin, tự tạm khoá nếu bật `autoSuspendOnAbuse`.

### Tools (chỉ đọc)

| Tool | Mô tả |
|---|---|
| `list_industries` | Ngành có tri thức đã xuất bản (số vị trí, công ty). |
| `list_roles` | Vị trí theo ngành / từ khoá. |
| `search_companies` | Tìm công ty theo tên / ngành. |
| `get_company_profile` | Tổng quan, văn hoá, quy trình tuyển, lưu ý, nguồn + tiêu chí riêng của công ty. |
| `get_hiring_criteria` | Tiêu chí gộp ngành → vị trí → công ty theo cấp bậc, sắp theo số sao. |
| `get_cv_layout` | Bố cục CV chuẩn cho vị trí/ngành × cấp bậc + template gợi ý. |
| `list_cv_templates` | Mẫu CV đang bật, link xem trước, link tạo CV trên site. |
| `analyze_jd` | Nhận văn bản JD (redact ngay), so khớp **local** với kho tri thức → vị trí/ngành/cấp bậc đoán được, tiêu chí liên quan, từ khoá JD nên có trong CV. **Không gọi AI, không lưu JD.** |
| `get_cv_checklist` | Checklist rà CV trước khi nộp (chung + theo vị trí). |

Prompts MCP: lấy từ `mcp.prompts` (Admin sửa), mặc định có "sua-cv-theo-jd", "ra-soat-cv", "chuan-bi-ung-tuyen-cong-ty".

## 6. Xác minh

- Email: nếu `verification.trustSignInEmail` và user đăng nhập bằng Google/link một lần → `emailVerifiedAt` đặt tự động (lúc đăng ký + backfill trong migration cho user có `googleSub`). Ngược lại gửi OTP qua mẫu email hệ thống `email_otp`.
- SĐT: OTP qua mẫu ZNS hệ thống `phone_otp` (admin chọn template Zalo loại OTP và map tham số trong **Admin › Mẫu tin**). Gửi **đồng bộ** (không qua hàng đợi để mã không nằm trong Redis), ghi `MessageLog` không có mã.
- Giới hạn: cooldown gửi lại, số lần gửi/ngày theo user và theo SĐT, số lần nhập sai.
- Môi trường dev (`NODE_ENV !== "production"`) khi chưa cấu hình ZNS: in mã ra console server để test.

## 7. Nhập liệu bằng AI

1. Admin dán văn bản / tải PDF, DOCX, TXT (dùng `extractJdText`) hoặc ảnh (OCR `ocrJdImages`), chọn gợi ý (ngành, vị trí, công ty).
2. Lưu `KnowledgeSource` (rawText đã `redactText`), job `knowledge.extract`.
3. Job: `buildAiSafeInput` + prompt `knowledge_extract` (Admin › Prompt AI) + danh sách ngành/vị trí/công ty hiện có (chỉ tên/slug) → `callAi` với Zod schema → tạo `KnowledgeDraft` (create/update, khớp entity sẵn có theo slug/tên chuẩn hoá).
4. Admin xem từng bản nháp, sửa, **Duyệt & xuất bản** / **Lưu thành bản nháp** / **Từ chối**. `knowledge.autoPublish` = true thì xuất bản luôn (không khuyến nghị).
5. AI không được bịa: prompt yêu cầu chỉ dùng thông tin có trong nguồn; trường không có thì bỏ trống.

## 8. Giao diện

- Ứng viên: `/app/ket-noi-ai` - các bước xác minh, tạo/xem lại/tạo lại/thu hồi key, URL kết nối, hướng dẫn từng ứng dụng AI, lượt dùng hôm nay / hạn mức. Ẩn khỏi menu khi MCP tắt.
- Admin:
  - `/admin/tri-thuc` - tab Vị trí · Công ty · Tiêu chí · Bố cục CV (ngành dùng Danh mục › Lĩnh vực).
  - `/admin/tri-thuc/nhap-lieu` - nguồn thô + hàng chờ duyệt.
  - `/admin/mcp` - KPI, danh sách key, chi tiết key (nhật ký, IP khác nhau, tạm khoá / mở / thu hồi / hạn mức riêng).
  - `/admin/mcp/nhat-ky` - nhật ký gọi MCP, lọc theo tool/trạng thái/ngày.
  - `/admin/mcp/cai-dat` - cài đặt MCP + xác minh + kho tri thức + prompt MCP + tool.
  - `/admin/nguoi-dung/[id]` - thêm khối "Xác minh & MCP".

## 9. Không ảnh hưởng hệ thống hiện tại

- Migration chỉ **thêm** bảng/cột (nullable), không đổi dữ liệu cũ ngoài backfill `emailVerifiedAt`.
- `mcp.enabled` mặc định **tắt**; menu ứng viên và endpoint chỉ hoạt động khi admin bật.
- Không sửa luồng tạo CV, gửi tin, đăng nhập (chỉ thêm đặt `emailVerifiedAt` khi đăng ký).

## 10. Địa lý & nhu cầu tìm việc (10/11/2026)

- **Tỉnh/thành**: bảng `Province` - 34 tỉnh/thành sau sắp xếp 2025 + "Làm việc từ xa"; "Toàn quốc" = `null`. `aliases` chứa tên tỉnh cũ đã sáp nhập và viết tắt (vd "Bình Dương", "Sài Gòn", "HCM" → TP. Hồ Chí Minh) để nhận diện khu vực người dùng nói. Quản lý ở Admin › Danh mục › Tỉnh/thành.
- **Tiêu chí tuyển dụng** gắn rõ: ngành (bắt buộc) · vị trí · công ty · nơi làm việc · cấp bậc. `scope` suy ra từ mức cụ thể nhất (`criteriaScopeOf`). Gộp tiêu chí khi trả qua MCP: công ty > vị trí > ngành; đúng tỉnh > toàn quốc; đúng cấp bậc > mọi cấp. Công ty có danh sách nơi làm việc.
- **Hỏi khu vực**: khi lấy tiêu chí / bố cục mà chưa có `location`, MCP vẫn trả kết quả toàn quốc nhưng nhắc AI hỏi người dùng muốn làm việc ở đâu rồi gọi lại (`mcp.askLocation`).
- **Nhu cầu tìm việc** (`mcp.trackJobInterest`): mỗi lần tra cứu tiêu chí / bố cục / công ty / phân tích JD qua MCP → `User.jobSeekingAt = now` và tăng đếm `JobInterest` (ngành, vị trí, công ty, tỉnh, cấp bậc). **Chỉ lưu thực thể đã chuẩn hoá trong danh mục, không lưu câu chữ người dùng gửi; không ghi vào hồ sơ CV.** "Đang tìm việc" = có hoạt động trong `mcp.jobSeekingDays` ngày. Dùng cho bộ lọc Ứng viên / Phân khúc. Đã công khai trong Chính sách bảo mật (1.2.0) và trang Kết nối AI; có trong file xuất dữ liệu, bị xoá khi xoá tài khoản.
