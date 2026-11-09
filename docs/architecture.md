# Kiến trúc & mô hình dữ liệu

## 1. Thành phần

```
Next.js app (web + server actions + route handlers)
 ├─ PostgreSQL (Prisma)        - dữ liệu chính, PII mã hoá cấp trường
 ├─ Redis + BullMQ worker      - cv.generate, cv.render, message.send, campaign.dispatch, privacy.erase, backup.prune
 ├─ Chromium headless (playwright-core) - xuất PDF khi tải, từ dữ liệu CV đã mã hoá (không lưu file PDF)
 ├─ AI providers (bên ngoài)   - chỉ nhận AiSafeInput
 ├─ Email: SMTP / Gmail API OAuth
 └─ Zalo OA ZNS API (+ webhook trạng thái)
```

## 2. Mô hình dữ liệu (rút gọn)

| Bảng | Ghi chú |
|---|---|
| `User` | id, googleSub, emailHash (tra cứu), email (mã hoá), role (`candidate`/`admin`), status, createdAt, lastLoginAt, deletedAt |
| `AdminMember` | userId, role (`owner`/`admin`/`support`/`viewer`), permissions[], 2FA secret (mã hoá) |
| `CandidateProfile` | userId, fullName*, workEmail*, phone*, city, birthYear (chỉ để kiểm tra ≥16), dataEnc* (JSON học vấn, kinh nghiệm, kỹ năng...), avatarEnc* (ảnh WebP 400×400 đã nén ở máy chủ, xoá EXIF/GPS - `src/server/profile/avatar.ts`), nameTokens (HMAC từng từ để tìm), completeness, `keyVersion` (* = mã hoá) |
| `CandidateField` | profile ↔ `FieldCategory` (n-n) |
| `School`, `FieldCategory`, `SkillCatalog` | danh mục admin quản lý; `status` (`active`/`pending` cho mục "Khác" do người dùng đề xuất) |
| `CandidateTag`, `CandidateSegment` | thẻ thủ công; phân khúc = bộ lọc lưu sẵn (JSON) |
| `JobDescription` | userId, rawText, redactedText, hash, source |
| `CvTemplate` | slug, manifest, html, css, designTokens, preview, active, order |
| `CvDocument` | userId, jdId, templateId, analysis (JSON, không PII), blueprint (JSON, không PII), matchReport, contentEnc (dữ liệu đã ghép - mã hoá), overridesEnc, status |
| `AiProvider` | type, name, baseUrl, apiKey (mã hoá), model, role, priority, timeoutMs, maxRetries, enabled, pricing, dailyBudget |
| `Prompt` | key (`jd_analysis`/`cv_blueprint`/`writing_tips`), version, content, active |
| `AiCallLog` | providerId, task, latencyMs, tokensIn/Out, cost, status, errorKind, failoverFrom (không PII) |
| `EmailChannel` | driver (`smtp`/`gmail_oauth`), config (mã hoá), fromName, fromEmail, isDefault, priority |
| `ZaloOa` | oaId, appId, secret/refreshToken (mã hoá), tokenExpiresAt |
| `MessageTemplate` | channel (`email`/`zns`), purpose (`transactional`/`marketing`), subject, body / znsTemplateId + paramMapping |
| `Campaign` | name, channel, templateId, segment filter, scheduledAt, status, stats |
| `MessageLog` | campaignId?, userId, channel, providerMsgId, status, error, sentAt (không lưu nội dung đầy đủ) |
| `Suppression` | channel, emailHash/phoneHash, reason (unsubscribe/bounce/complaint) |
| `LegalDocument` | type (`terms`/`privacy`/`cookie`/`ai_notice`/`marketing_consent`), version, content (markdown), contentHash, effectiveAt, material (bool), published |
| `ConsentRecord` | userId, type, documentVersion, contentHash, granted (bool), at, ip, userAgent, channel |
| `DataSubjectRequest` | userId, type (`access`/`export`/`rectify`/`withdraw`/`restrict`/`object`/`erase`), status, receivedAt, acknowledgedAt, dueAt, completedAt, handlerId, note |
| `AuditLog` | actorId, action, targetType, targetId, diff (đã che PII), ip, at |
| `Setting` | key/value: thông tin pháp nhân, SEO, giờ gửi, giới hạn, ticker, hướng dẫn |

Mã hoá: `lib/crypto.ts` - AES-256-GCM, IV ngẫu nhiên, lưu `v{keyVersion}:{iv}:{tag}:{cipher}`; tìm kiếm bằng HMAC-SHA256 (`emailHash`, `phoneHash`). Admin tìm theo SĐT/email → so khớp hash, không quét giải mã.

## 3. Phân quyền admin

| Quyền | owner | admin | support | viewer |
|---|---|---|---|---|
| Xem ứng viên (PII đầy đủ) | ✓ | ✓ | ✓ | che một phần |
| Xoá ứng viên / xuất hàng loạt | ✓ | ✓ | - | - |
| Gửi chiến dịch | ✓ | ✓ | - | - |
| AI provider, prompt, email/ZNS config | ✓ | ✓ | - | - |
| Chính sách pháp lý, quản trị viên | ✓ | - | - | - |
| Xử lý yêu cầu quyền dữ liệu | ✓ | ✓ | ✓ | - |

## 4. Gửi tin

- Chiến dịch: segment → snapshot danh sách người nhận lúc gửi → lọc: consent marketing (nếu purpose = marketing), suppression, kênh có dữ liệu (email/SĐT), giới hạn tần suất (mặc định ≤ 1 tin marketing/ngày/người) → đưa vào hàng đợi theo tốc độ cấu hình → ghi `MessageLog`.
- Email marketing: header `List-Unsubscribe` + `List-Unsubscribe-Post` (one-click), link huỷ trong thân, địa chỉ & tên pháp nhân ở chân thư.
- Khung giờ marketing (mặc định 08:00-21:00 Asia/Ho_Chi_Minh), tin hẹn ngoài khung sẽ chờ đến khung kế tiếp.
- ZNS: template đã duyệt ở Zalo; đồng bộ danh sách template qua API; mapping tham số → biến hệ thống; SĐT chuẩn hoá `84xxxxxxxxx`; xử lý webhook `user_received_message`; refresh access token tự động.
- Gmail OAuth: admin kết nối tài khoản gửi (Google Workspace khuyến nghị), scope `https://www.googleapis.com/auth/gmail.send`; tôn trọng hạn mức gửi của Google.

## 5. Xoá ứng viên

1. Đánh dấu `deletedAt`, thu hồi phiên, huỷ job đang chờ của user.
2. Job `privacy.erase`: xoá profile, `CvDocument`, JD của user, tag (cascade); `MessageLog` & `ConsentRecord` & `AuditLog` giữ lại nhưng thay userId bằng pseudonym, xoá IP sau thời hạn lưu (mặc định 24 tháng).
3. Thêm email/SĐT hash vào `Suppression` nếu người dùng yêu cầu không liên hệ lại.
4. Backup: hết hạn tự nhiên theo chu kỳ (mặc định 30 ngày) - ghi rõ trong Chính sách bảo mật.
5. Ghi `DataSubjectRequest` + `AuditLog`.

## 6. Bảo mật nền tảng

- **Header HTTP** (`next.config.ts`): mọi đường dẫn có `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy` (tắt camera, micro, vị trí, thanh toán, USB, Topics) và `Strict-Transport-Security` (chỉ production). Trang HTML (trừ `/api/**`, `/mcp`) thêm `Content-Security-Policy` mức nền và `Referrer-Policy: strict-origin-when-cross-origin`. Header trong `next.config` **ghi đè** header cùng tên do route handler đặt, nên `/api/**` và `/mcp` được loại ra để giữ CSP `sandbox` của `/api/mau-cv/[id]/xem-truoc` và `Referrer-Policy: no-referrer` của `/mcp`.
- **CSP mức nền**: `script-src 'self' 'unsafe-inline' https:` (Next chèn script inline; GTM - chỉ tải sau khi đồng ý cookie - có thể tải thẻ bên thứ ba), `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'self'`, `form-action 'self' https://accounts.google.com`. iframe `srcDoc` (xem trước CV/email) kế thừa CSP này. Muốn chặt hơn: middleware sinh nonce + `'strict-dynamic'` (mọi trang phải render động).
- **Worker** (`src/worker.ts`): payload job chỉ chứa id; mặc định 3 lần thử, backoff mũ 5 giây - handler phải idempotent. Job bảo trì hằng ngày không retry. Dừng an toàn khi nhận SIGTERM (chờ job đang chạy tối đa 25 giây, sau đó BullMQ coi job dở là "stalled" và chạy lại).
- **Log lỗi**: dùng `errorSummary()` (`src/lib/utils.ts`) - chỉ tên/mã lỗi + dòng đầu; message lỗi Prisma liệt kê nguyên tham số truy vấn (có thể chứa PII) ở các dòng sau.
