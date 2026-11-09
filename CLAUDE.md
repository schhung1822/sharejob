# CLAUDE.md - AI-CV v2 (noti.vn)

Hệ thống giúp ứng viên tạo CV phù hợp với JD (mô tả công việc) bằng AI, **không bao giờ gửi dữ liệu cá nhân của ứng viên lên AI**. Có trang quản trị đầy đủ, gửi email (SMTP / Google OAuth) và Zalo ZNS.

> Đọc file này trước mọi việc. Chi tiết nằm trong `docs/`. Khi quy tắc ở đây mâu thuẫn với yêu cầu tức thời của người dùng, hỏi lại trước khi làm.

---

## 0. Ba nguyên tắc bất di bất dịch

1. **Không gửi PII lên AI.** AI chỉ nhận JD (đã che email/SĐT/URL cá nhân trong JD), danh mục template, danh sách _tên biến_ (không có giá trị). Mọi giá trị của ứng viên chỉ được ghép vào CV **sau khi** AI trả kết quả, ở phía server, bằng renderer nội bộ. Xem `docs/ai-pipeline.md`.
2. **Không bịa thông tin.** Mọi dữ kiện trong CV (tên công ty, chức danh, số năm, trường, kỹ năng, con số thành tích) phải đến từ biến hồ sơ. Văn bản AI sinh ra chỉ là câu nối/khung có chỗ trống `{{bien}}`; validator từ chối output có dữ kiện không thuộc whitelist. Biến rỗng thì bỏ cả câu/mục, không điền chữ thay thế.
3. **Mọi thứ cấu hình được trong Admin.** Không hard-code nhà cung cấp AI, prompt, template CV, danh mục trường học/lĩnh vực, nội dung chính sách, cấu hình SMTP/OAuth/ZNS, mẫu email/ZNS. Hard-code chỉ cho giá trị mặc định khi seed.

Hook `.claude/hooks/guard.mjs` chặn một phần vi phạm (1) ở cấp file; agent `pii-guardian` rà soát sâu hơn. Đừng tìm cách lách hook - sửa code.

---

## 1. Công nghệ (đã chốt)

| Lớp             | Lựa chọn                                                                                                                                                                                |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework       | Next.js (App Router, RSC, Server Actions), TypeScript `strict`                                                                                                                          |
| UI              | Tailwind CSS v4, shadcn/ui style `radix-maia` (base `neutral`, `menuAccent: subtle`), **Hugeicons** (`@hugeicons/react` + `@hugeicons/core-free-icons`, strokeWidth 2) - **cấm lucide** |
| Font            | Inter (subset `vietnamese`) + Geist Mono qua `next/font`                                                                                                                                |
| Auth            | Auth.js (NextAuth v5) - Google cho ứng viên; admin dùng Google + allowlist email, bắt 2FA/nhập lại mật khẩu cho thao tác nhạy cảm                                                       |
| DB              | PostgreSQL + Prisma. PII mã hoá cấp trường (AES-256-GCM, khoá trong env `DATA_ENCRYPTION_KEY`, có `keyVersion` để xoay khoá)                                                            |
| Hàng đợi        | Redis + BullMQ: sinh CV, render PDF, gửi email/ZNS theo lô, job xoá dữ liệu                                                                                                             |
| PDF             | HTML template → PDF bằng Playwright (Chromium headless)                                                                                                                                 |
| Validate        | Zod ở mọi biên (form, API, output AI, cấu hình admin)                                                                                                                                   |
| Email           | Nodemailer (SMTP) + Gmail API (OAuth 2.0, scope `gmail.send`)                                                                                                                           |
| ZNS             | Zalo OA Open API (ZNS), refresh token lưu mã hoá                                                                                                                                        |
| Test            | Vitest (unit), Playwright (e2e)                                                                                                                                                         |
| Package manager | pnpm                                                                                                                                                                                    |

Khi thêm thư viện mới: ưu tiên thứ đã có trong bảng; giải thích lý do trong commit.

---

## 2. Lệnh

```bash
pnpm install
pnpm dev                 # http://localhost:3000
pnpm lint && pnpm typecheck && pnpm test   # bắt buộc xanh trước khi commit
pnpm test:e2e
pnpm prisma migrate dev  # tạo migration; không sửa migration đã merge
pnpm db:seed             # seed danh mục trường, lĩnh vực, template, chính sách v1
pnpm worker              # chạy BullMQ worker
```

(Nếu script chưa tồn tại thì tạo đúng tên này trong `package.json`.)

---

## 3. Cấu trúc thư mục

```
src/
  app/
    (public)/            # landing, /dieu-khoan, /bao-mat, /cookie, /chinh-sach-ai ...
    (auth)/dang-nhap
    (candidate)/         # dashboard ứng viên: tạo CV, hồ sơ, CV đã tạo, quyền dữ liệu
    admin/               # toàn bộ quản trị
    api/                 # route handlers (webhook ZNS, OAuth callback, file PDF)
  components/ui/         # shadcn (không sửa tay quá mức - wrap lại)
  components/            # component dùng chung: PageHeader, GlassPanel, EmptyState...
  server/
    ai/                  # VÙNG CẤM PII - xem mục 4
      providers/         # adapter từng nhà cung cấp
      router.ts          # chính + backup, failover
      prompts/           # chỉ load prompt từ DB, file ở đây là default seed
      schemas.ts         # Zod schema cho output AI
    cv/
      matcher.ts         # so khớp hồ sơ ↔ tiêu chí JD, chạy LOCAL, không gọi AI
      renderer.ts        # ghép biến vào blueprint → HTML → PDF
      validator.ts       # chống bịa: kiểm tra placeholder whitelist
    profile/             # đọc/ghi hồ sơ, mã hoá/giải mã
    messaging/           # email (smtp, gmail-oauth), zns, campaign
    legal/               # phiên bản chính sách, consent log
    audit/               # nhật ký thao tác admin
  lib/                   # format vi-VN, crypto, redact, utils
prisma/
docs/
```

---

## 4. Luồng tạo CV và ranh giới PII

```
Ứng viên dán JD ─► redact(JD) ─► [AI] phân tích JD → JdAnalysis (tiêu chí, từ khoá, trọng số, gợi ý thiết kế)
                                       │
Chọn template ──────────────────────► [AI] lập CvBlueprint: thứ tự mục, câu khung có {{bien}}, màu/typography
                                       │   (input: JdAnalysis + template schema + DANH SÁCH TÊN BIẾN, không giá trị)
Hồ sơ ứng viên (DB, giải mã) ─► matcher LOCAL: chọn/xếp kinh nghiệm, kỹ năng theo tiêu chí
                                       │
                         validator chống bịa ─► renderer ghép biến ─► HTML/PDF
```

Quy tắc code cho `src/server/ai/**`:

- **Không import** từ `src/server/profile/**`, `@prisma/client` model `Candidate*`, hay bất kỳ hàm giải mã nào.
- Hàm gọi AI nhận kiểu `AiSafeInput` (branded type) - chỉ tạo được qua `buildAiSafeInput()` có chạy `redact()` và kiểm tra không chứa giá trị hồ sơ.
- Log request/response AI được phép (để debug) vì không có PII; vẫn chạy `redact()` trước khi log.
- Output AI luôn parse bằng Zod; sai schema → thử lại 1 lần cùng provider → chuyển backup.

Nếu tính năng mới "cần" gửi dữ liệu ứng viên lên AI: **dừng lại và hỏi người dùng**, không tự làm.

Lần tạo CV đầu tiên: bắt nhập hồ sơ đầy đủ. Từ lần 2: tự lấy hồ sơ đã lưu, cho sửa nhanh trước khi tạo.
Trường "trường học" và "lĩnh vực làm việc" là **chọn từ danh mục** (combobox có tìm kiếm, cho chọn nhiều lĩnh vực), danh mục quản lý trong Admin; cho phép "Khác" nhưng đưa vào hàng chờ admin duyệt.

---

## 5. Nhà cung cấp AI

- Bảng `AiProvider`: `type` (`openai_compatible` | `anthropic` | ...), `baseUrl`, `apiKey` (mã hoá), `model`, `timeoutMs`, `maxRetries`, `enabled`, `priority`, `role` (`primary` | `backup`), giới hạn chi phí/ngày.
- DeepSeek, OpenAI, 9router, OpenRouter... dùng chung adapter `openai_compatible`; Claude dùng adapter `anthropic`. Thêm provider = thêm bản ghi trong Admin, không cần deploy (trừ khi là giao thức mới).
- `router.ts`: chạy primary → lỗi (timeout, 5xx, 429, output sai schema 2 lần) → backup theo `priority`. Có circuit breaker (tạm bỏ qua provider lỗi liên tiếp N lần trong M phút). Mỗi lần gọi ghi `AiCallLog` (provider, model, latency, tokens, chi phí, trạng thái, lý do failover) - không có PII.
- Admin có nút "Kiểm tra kết nối" và "Chạy thử với JD mẫu".

---

## 6. Email & ZNS

- Email: hai driver `smtp` và `gmail_oauth`, chọn driver mặc định + backup trong Admin. Mẫu email có biến, xem trước trước khi gửi.
- ZNS: chỉ gửi template đã được Zalo duyệt; map biến hệ thống ↔ tham số template trong Admin. Tôn trọng hạn mức, xử lý webhook trạng thái.
- Chiến dịch: chọn phân khúc ứng viên (lĩnh vực, trường, trạng thái, thẻ, ngày đăng ký, số CV đã tạo...) → xem trước số người nhận → gửi ngay / hẹn giờ → báo cáo.
- **Tin quảng cáo/marketing chỉ gửi cho người đã đồng ý nhận** (theo quyết định của chủ dịch vụ ngày 06/11/2026: đồng ý nhận tin nằm trong Điều khoản dịch vụ mục 7.2, chấp nhận khi đăng ký; người dùng huỷ từng kênh bất cứ lúc nào), luôn có link huỷ đăng ký, giờ gửi quảng cáo theo NĐ 91/2020 (cấu hình được, mặc định chặn ngoài 8h-21h). Tin giao dịch (CV đã tạo xong, bảo mật tài khoản) không cần consent marketing.

---

## 7. Pháp lý (tóm tắt - chi tiết `docs/legal/`)

- Đăng ký: **bắt buộc tích ô** đồng ý Điều khoản dịch vụ + Chính sách bảo mật (không tích sẵn). Chỉ 2 ô bắt buộc: Điều khoản + Bảo mật, và đủ 16 tuổi. Theo quyết định của chủ dịch vụ (06/11/2026, đã được báo rủi ro pháp lý), đồng ý nhận email/ZNS giới thiệu nằm trong Điều khoản (mục 7.2) - ghi `ConsentRecord` MARKETING_* gắn phiên bản Điều khoản; luôn giữ cách huỷ dễ dàng (link trong tin, trang Thông báo). Không tự đổi lại nếu chủ dịch vụ chưa yêu cầu. Lưu `ConsentRecord` (user, loại, phiên bản văn bản, thời điểm, IP, user agent) - đây là bằng chứng "rõ ràng và kiểm chứng được" theo NĐ 356/2025.
- Chính sách có phiên bản; khi phiên bản mới có thay đổi trọng yếu → bắt người dùng đồng ý lại khi đăng nhập.
- Tuổi tối thiểu 16. Không xử lý dữ liệu nhạy cảm (CCCD, sức khoẻ, tài khoản ngân hàng...) - form không có các trường này; ảnh chân dung là tuỳ chọn.
- **Không thu số CCCD/CMND/hộ chiếu** kể cả trong ô văn bản tự do: mọi ô tự do (hồ sơ, sửa CV, yêu cầu dữ liệu, phản hồi) phải kiểm tra bằng `src/lib/sensitive-id.ts` trước khi lưu. Ô văn bản tự do mới cũng phải dùng.
- Trang "Quyền dữ liệu của tôi": xem, tải về (JSON), sửa, rút đồng ý, yêu cầu xoá tài khoản. SLA theo NĐ 356: phản hồi 2 ngày làm việc; xoá trong 20 ngày. Admin có hàng chờ yêu cầu và đồng hồ SLA.
- Xoá ứng viên (admin hoặc tự xoá): xoá cứng PII + file CV + token; giữ log consent/audit đã ẩn danh hoá theo thời hạn lưu trữ. Có hộp xác nhận + nhập lại mật khẩu/2FA.
- Ghi nhãn "Nội dung được hỗ trợ bởi AI" trong ứng dụng (Luật AI 134/2025) và nhắc ứng viên tự kiểm tra CV trước khi nộp.

Nội dung chính sách hiển thị trên web **lấy từ DB** (seed từ `docs/legal/*.md`), admin sửa được. Đây là bản nháp, cần luật sư rà trước khi công bố.

---

## 8. Design system (bắt buộc) - chi tiết `docs/design-system.md`

- shadcn `radix-maia`, Tailwind v4, chỉ Hugeicons nét 2px, Inter + Geist Mono (mã, số kỹ thuật).
- Màu thương hiệu noti.vn khai báo OKLCH trong `globals.css`: đỏ `#ED3C47`, cam `#F26A1B`, nút chính gradient `#D6303C → #CC4A0E`. Xám pha ấm (hue 30). **Không chữ trắng trên nền `#ED3C47` thuần.**
- Sáng/tối theo hệ thống, phím `d` đổi; `theme-color` `#fcfaf9` / `#141010`.
- Glass (blur 18px, saturate 1.8, viền sáng, bóng nhẹ) cho: sidebar, topbar, popover, dialog, thẻ KPI. Card đặc cho bảng, form, JSON, timeline. **Không kính chồng kính.** Có tuỳ chọn "giảm trong suốt".
- Bo góc: nút/select/badge/tabs `rounded-4xl`; input/textarea `rounded-xl` cao 40px; card `rounded-2xl`; dialog desktop `rounded-4xl`; sheet mobile `rounded-t-3xl`.
- Layout: sidebar nổi 16.5rem, thu về icon; topbar: toggle sidebar · breadcrumb · ticker thông báo · "Hướng dẫn" · ⌘K · đổi theme. Breakpoint: ≥1280 sidebar mở; 768-1279 chỉ icon; <768 bottom tab 4 mục + "Menu"; <640 dialog → bottom sheet.
- Mỗi trang: `PageHeader` (tiêu đề + 1 câu mô tả + **đúng 1** nút chính brand; phụ trong "Thêm ▾"); đủ trạng thái skeleton / trống có CTA / lỗi tiếng Việt / toast / xác nhận thao tác nguy hiểm / nhập lại mật khẩu cho thao tác nhạy cảm.
- Văn phong: xưng "bạn", câu ngắn, nút bắt đầu bằng động từ; dùng "-" thay gạch dài, phân cách " · "; số/tiền/ngày theo `vi-VN`, múi giờ `Asia/Ho_Chi_Minh` (dùng helper trong `src/lib/format.ts`, không gọi `toLocaleString` rải rác).

> Lưu ý: template **CV** (sản phẩm in ra) có hệ màu riêng do AI đề xuất theo JD - quy tắc màu thương hiệu ở trên áp dụng cho **giao diện web**, không áp dụng cho nội dung CV.

---

## 9. Admin - phạm vi tối thiểu

Dashboard KPI · Ứng viên (bảng lọc/tìm/thẻ/phân loại, chi tiết, lịch sử CV, consent, xuất CSV, xoá) · CV & JD đã tạo · Template CV (CRUD, xem trước, biến hỗ trợ) · Danh mục (trường học, lĩnh vực, kỹ năng) · Nhà cung cấp AI & thứ tự failover · Prompt (phiên bản, A/B) · Nhật ký AI & chi phí · Email (SMTP/Gmail OAuth, mẫu) · ZNS (OA, template, mapping) · Chiến dịch & phân khúc · Chính sách pháp lý (phiên bản) · Yêu cầu quyền dữ liệu (SLA) · Quản trị viên & phân quyền (RBAC: owner, admin, support, viewer) · Nhật ký kiểm toán · Cài đặt chung (tên, logo, SEO, thông tin pháp nhân dùng trong chính sách).

Mọi thao tác admin ghi `AuditLog`. Viewer không thấy PII đầy đủ (che một phần SĐT/email).

### Kết nối AI (MCP) & kho tri thức - chi tiết `docs/mcp.md`

- Ứng viên xác minh email + SĐT (OTP qua ZNS) → tạo khoá MCP → dán `https://<domain deploy>/mcp?key=<key>` vào Claude/ChatGPT/Gemini. Domain lấy từ `src/server/mcp/url.ts`, **không hard-code**.
- MCP **chỉ đọc kho tri thức đã xuất bản** (ngành = `FieldCategory`, `JobRole`, `Company`, `HiringCriteria` 1-5 sao, `CvGuideline`). **Không bao giờ** thêm tool đọc hồ sơ/CV ứng viên - nếu được yêu cầu, dừng lại và hỏi.
- Không log key, URL `/mcp?key=...` hay nội dung người dùng gửi qua MCP. `McpUsageLog` chỉ lưu metadata.
- Admin nhập dữ liệu thô → job `knowledge.extract` (AI, prompt `knowledge_extract`) → `KnowledgeDraft` → admin duyệt → xuất bản.
- Cấu hình: Admin › MCP & tri thức (`mcp`, `verification`, `knowledge` trong `src/server/settings.ts`). MCP mặc định tắt.
- MCP ghi nhận **nhu cầu tìm việc** (`JobInterest`, `User.jobSeekingAt`) từ các lần tra cứu - chỉ thực thể trong danh mục, không câu chữ người dùng, **không ghi vào hồ sơ CV**; đã công khai trong Chính sách bảo mật. Mọi thay đổi cách thu thập phải cập nhật lại chính sách.
- Địa lý: bảng `Province` (34 tỉnh/thành + "Làm việc từ xa"; `null` = Toàn quốc). Tiêu chí gắn rõ ngành · vị trí · công ty · nơi làm việc · cấp bậc.
- Cập nhật hệ thống theo **git tag** (semver `vX.Y.Z`) - phát hành: `git tag -a vX.Y.Z -m "..." && git push origin vX.Y.Z`.

---

## 10. Quy ước code

- Server Actions/route handlers: kiểm tra quyền **trước**, validate Zod, trả lỗi tiếng Việt thân thiện; không lộ stack trace.
- **Mọi hàm export trong file `"use server"` đều là endpoint công khai** - ai cũng gọi được với tham số tuỳ ý. Chỉ export action đã tự kiểm tra quyền (`assertUser`/`assertAdmin`) và validate input. Hàm nội bộ (bootstrap admin, gửi tin, xoá dữ liệu...) đặt trong module `import "server-only"`, không đặt trong file `"use server"`.
- Kết quả action dùng `runAction()` + `ActionResult` (`src/lib/action.ts`); UI hiển thị bằng `toastResult()`.
- Không log PII (dùng `redact()`); không đưa PII vào URL query.
- Secret chỉ ở env; không commit `.env*` (trừ `.env.example`).
- Tên file `kebab-case`, component `PascalCase`, không `any` (dùng `unknown` + Zod).
- Mỗi tính năng: unit test cho logic (đặc biệt `redact`, `validator`, `matcher`, `router` failover) + 1 e2e cho luồng chính.
- Commit nhỏ, message tiếng Anh dạng conventional (`feat:`, `fix:`, `docs:`...).

## 11. Definition of Done

- [ ] lint, typecheck, test xanh
- [ ] Không có đường đi nào đưa giá trị hồ sơ vào `src/server/ai/**` (chạy agent `pii-guardian` khi đụng AI/CV)
- [ ] Trang mới đạt checklist UI (agent `ui-reviewer`), responsive 4 breakpoint, sáng/tối
- [ ] Thay đổi liên quan dữ liệu cá nhân / gửi tin → chạy `legal-reviewer`
- [ ] Cấu hình mới có màn hình Admin tương ứng
