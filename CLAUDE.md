# CLAUDE.md - sharejob.vn (AI-CV v2)

Trang tuyển dụng **sharejob.vn**: tìm việc theo tỉnh/thành, ngành, mức lương (có bản đồ phân bổ việc làm) và tạo CV phù hợp với JD (mô tả công việc) bằng AI, **không bao giờ gửi dữ liệu cá nhân của ứng viên lên AI**. Có trang quản trị đầy đủ, gửi email (SMTP / Google OAuth) và Zalo ZNS.

> Dự án khởi đầu là "AI-CV by noti.vn" (chỉ tạo CV). Từ 02/12/2026 chủ dịch vụ đổi thương hiệu toàn bộ web sang sharejob.vn và mở rộng thành trang tuyển dụng - xem mục 12. Tên repo, tên gói (`ai-cv`), cookie (`aicv_*`) giữ nguyên.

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
| Bản đồ          | Leaflet (bản đồ đường phố ở trang chủ; ảnh nền raster của bên thứ ba, cấu hình trong Admin › Cài đặt › Bản đồ). Bản đồ cả nước là SVG tự vẽ, không dùng thư viện                        |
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
    (public)/            # ba khu: / (ứng viên), /nha-tuyen-dung (doanh nghiệp), /cong-tac-vien (cộng tác viên);
                         # /viec-lam, /viec-lam/[slug], /ban-do-viec-lam (bản đồ lớn + bộ lọc), /cv-ai (giới thiệu tạo CV),
                         # /cam-nang, /cam-nang/[slug] (cẩm nang xin việc), /gioi-thieu,
                         # /dieu-khoan, /bao-mat, /cookie, /chinh-sach-ai ...
    (auth)/dang-nhap
    (candidate)/         # dashboard ứng viên: tạo CV, hồ sơ, CV đã tạo, quyền dữ liệu
    admin/               # toàn bộ quản trị
    api/                 # route handlers (webhook ZNS, OAuth callback, file PDF)
  components/ui/         # shadcn (không sửa tay quá mức - wrap lại)
  components/            # component dùng chung: PageHeader, GlassPanel, EmptyState...
  components/jobs/       # trang việc làm: bản đồ (job-map, vn-map-data tự sinh), thẻ việc, khung tìm kiếm, các *-view
  components/landing/    # khối dựng trang giới thiệu ba khu: tiêu đề mục, các bước, hỏi đáp, hình minh hoạ, ước tính hoa hồng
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
      review.ts          # chấm CV 6 tiêu chí bằng quy tắc, không gọi AI
    jobposting/          # tin tuyển dụng do doanh nghiệp đăng: repo, action người đăng, action duyệt
    profile/             # đọc/ghi hồ sơ, mã hoá/giải mã
    handbook/            # cẩm nang xin việc: index = lớp đọc từ DB (bài PUBLISHED), articles = bộ bài khởi đầu (nguồn seed + dự phòng khi chưa có DB)
    jobboard/            # đọc dữ liệu trang việc làm (index = DB + nguồn tin, query = lọc/thống kê thuần, sample = tin minh hoạ)
    messaging/           # email (smtp, gmail-oauth), zns, campaign
    legal/               # phiên bản chính sách, consent log
    audit/               # nhật ký thao tác admin
  lib/                   # format vi-VN, crypto, redact, utils, jobboard (kiểu + bộ lọc URL của trang việc làm)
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

Nội dung chính sách hiển thị trên web **lấy từ DB** (seed từ `docs/legal/*.md`), admin sửa được. Đây là bản nháp, cần luật sư rà trước khi công bố. Sửa file mặc định thì **tăng `version` ở đầu file** và viết `summary` - `pnpm db:seed` tạo **bản nháp** mới (không tự công bố), admin rà rồi bấm Công bố (bản trọng yếu `material: true` buộc người dùng đồng ý lại). Biến `{{nhom.khoa}}` trong văn bản lấy từ Admin › Cài đặt (`tests/unit/legal-docs.test.ts` kiểm tra mọi biến đều có giá trị). Trang hiển thị: `LegalPage` nạp dữ liệu, `LegalView` (`src/components/legal/`) dựng giao diện bài đọc có mục lục cuộn mượt - xem `docs/design-system.md` mục "Trang đọc dài".

---

## 8. Design system (bắt buộc) - chi tiết `docs/design-system.md`

- shadcn `radix-maia`, Tailwind v4, chỉ Hugeicons nét 2px, Inter + Geist Mono (mã, số kỹ thuật).
- Màu thương hiệu sharejob.vn khai báo OKLCH trong `globals.css`: **xanh lá** (chính, `--primary` `#007C40`) + **xanh dương** (nhấn, `--brand-blue` `#1C6FD2`), nút chính gradient xanh lá → xanh dương (`--brand-from` → `--brand-to`). **Nền màu ghi sáng** `#F5F6F8`, thẻ trắng, xám lạnh (hue 250). Chữ trắng chỉ đặt trên `--primary` hoặc gradient (đã đạt 4.5:1) - **không chữ trắng trên `--brand-green` thuần** (sắc sáng, chỉ dùng cho chấm/điểm nhấn).
- Logo: file gốc của chủ dịch vụ nằm ở `public/logo/` (không sửa); giao diện dùng bản đã cắt viền trong `public/brand/` + favicon `src/app/icon.png`, sinh bằng `node scripts/build-brand-assets.mjs` - đổi logo thì chạy lại script.
- **Giao diện mặc định là sáng (nền ghi sáng) kể cả khi máy người dùng ở chế độ tối** (chủ dịch vụ chốt 02/12/2026); người dùng tự đổi sang tối bằng phím `d` hoặc menu. `theme-color` `#f5f6f8`. Bản tối: `--primary` sáng hơn và chữ trên nền `--primary` là chữ tối (`text-primary-foreground`, đừng viết cứng `text-white`).
- Trang công khai chia **ba khu theo người xem** (chủ dịch vụ yêu cầu 11/12/2026, tham khảo rekom.ai và jobind.id): Ứng viên `/` · Doanh nghiệp `/nha-tuyen-dung` · Cộng tác viên `/cong-tac-vien`. Thanh đầu trang là **thanh nổi bo tròn** (`glass`, `public-header.tsx`) gồm logo, nút chuyển khu, menu và **một nút chính riêng của khu đang xem**; khai báo khu và menu ở `src/lib/audience.ts`. Dưới 1024px nút chuyển khu xuống hàng riêng ngay dưới thanh. Nội dung tối đa **1440px** (`max-w-page`, biến `--container-page` trong `globals.css`), khối lớn bo `rounded-3xl`.
- Trang chủ (khu ứng viên) mở bằng tiêu đề + ô tìm việc bên trái, thư mục hồ sơ mở ra các thẻ ứng viên (Folder của React Bits) bên phải. Cả ba khu dùng chung nền gạch kính trắng xám, gạch to ở trên tan dần xuống dưới, **không bọc khối đầu trong khung** (chủ dịch vụ chốt 11/12/2026); tiếp theo là việc đang tuyển, công ty đang tuyển, ngành và khu vực, bốn bước tìm việc, công cụ chuẩn bị hồ sơ, AI được thấy gì, ba thẻ dẫn sang ba khu, cẩm nang, hỏi đáp. **Không đặt bản đồ hay biểu đồ ở trang chủ** (bản đồ có trang riêng).
- Glass (blur 18px, saturate 1.8, viền sáng, bóng nhẹ) cho: sidebar, topbar, popover, dialog, thẻ KPI. Card đặc cho bảng, form, JSON, timeline. **Không kính chồng kính.** Có tuỳ chọn "giảm trong suốt".
- Bo góc: nút/select/badge/tabs `rounded-4xl`; input/textarea `rounded-xl` cao 40px; card `rounded-2xl`; dialog desktop `rounded-4xl`; sheet mobile `rounded-t-3xl`.
- Layout: sidebar nổi 16.5rem, thu về icon; topbar: toggle sidebar · breadcrumb · ticker thông báo · "Hướng dẫn" · ⌘K · đổi theme. Breakpoint: ≥1280 sidebar mở; 768-1279 chỉ icon; <768 bottom tab 4 mục + "Menu"; <640 dialog → bottom sheet.
- Mỗi trang: `PageHeader` (tiêu đề + 1 câu mô tả + **đúng 1** nút chính brand; phụ trong "Thêm ▾"); đủ trạng thái skeleton / trống có CTA / lỗi tiếng Việt / toast / xác nhận thao tác nguy hiểm / nhập lại mật khẩu cho thao tác nhạy cảm.
- Văn phong: xưng "bạn", câu ngắn, nút bắt đầu bằng động từ; dùng "-" thay gạch dài, phân cách " · "; số/tiền/ngày theo `vi-VN`, múi giờ `Asia/Ho_Chi_Minh` (dùng helper trong `src/lib/format.ts`, không gọi `toLocaleString` rải rác).

> Lưu ý: template **CV** (sản phẩm in ra) có hệ màu riêng do AI đề xuất theo JD - quy tắc màu thương hiệu ở trên áp dụng cho **giao diện web**, không áp dụng cho nội dung CV.

---

## 9. Admin - phạm vi tối thiểu

Dashboard KPI · Ứng viên (bảng lọc/tìm/thẻ/phân loại, chi tiết, lịch sử CV, consent, xuất CSV, xoá) · CV & JD đã tạo · Tin tuyển dụng (duyệt / từ chối / gỡ) · Template CV (CRUD, xem trước, biến hỗ trợ) · Danh mục (trường học, lĩnh vực, kỹ năng) · Nhà cung cấp AI & thứ tự failover · Prompt (phiên bản, A/B) · Nhật ký AI & chi phí · Email (SMTP/Gmail OAuth, mẫu) · ZNS (OA, template, mapping) · Chiến dịch & phân khúc · Chính sách pháp lý (phiên bản) · Yêu cầu quyền dữ liệu (SLA) · Quản trị viên & phân quyền (RBAC: owner, admin, support, viewer) · Nhật ký kiểm toán · Cài đặt chung (tên, logo, SEO, thông tin pháp nhân dùng trong chính sách).

Mọi thao tác admin ghi `AuditLog`. Viewer không thấy PII đầy đủ (che một phần SĐT/email).

### Kết nối AI (MCP) & kho tri thức - chi tiết `docs/mcp.md`

- Ứng viên xác minh email + SĐT (OTP qua ZNS) → tạo khoá MCP → dán `https://<domain deploy>/mcp?key=<key>` vào Claude/ChatGPT/Gemini. Domain lấy từ `src/server/mcp/url.ts`, **không hard-code**.
- MCP **chỉ đọc kho tri thức đã xuất bản** (ngành = `FieldCategory`, `JobRole`, `Company`, `HiringCriteria` 1-5 sao, `CvGuideline`). **Không bao giờ** thêm tool đọc hồ sơ/CV ứng viên - nếu được yêu cầu, dừng lại và hỏi.
- Không log key, URL `/mcp?key=...` hay nội dung người dùng gửi qua MCP. `McpUsageLog` chỉ lưu metadata.
- Admin nhập dữ liệu thô → job `knowledge.extract` (AI, prompt `knowledge_extract`) → `KnowledgeDraft` → admin duyệt → xuất bản.
- Cấu hình: Admin › MCP & tri thức (`mcp`, `verification`, `knowledge` trong `src/server/settings.ts`). MCP mặc định tắt.
- MCP ghi nhận **nhu cầu tìm việc** (`JobInterest`, `User.jobSeekingAt`) từ các lần tra cứu - chỉ thực thể trong danh mục, không câu chữ người dùng, **không ghi vào hồ sơ CV**; đã công khai trong Chính sách bảo mật. Mọi thay đổi cách thu thập phải cập nhật lại chính sách.
- Địa lý: bảng `Province` (34 tỉnh/thành + "Làm việc từ xa"; `null` = Toàn quốc). Tiêu chí gắn rõ ngành · vị trí · công ty · nơi làm việc · cấp bậc.
- Cập nhật hệ thống theo **git tag** (semver `vX.Y.Z`) - phát hành: `scripts/release.sh` (hoặc `git tag -a vX.Y.Z -m "..." && git push sharejob vX.Y.Z`). Remote mặc định là `sharejob` (github.com/schhung1822/sharejob) - repo mà VPS cài và cập nhật từ đó; đổi bằng `RELEASE_REMOTE`. Cài VPS lần đầu: `deploy/remote-install.sh`.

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

### Chế độ xem giao diện (chưa có cơ sở dữ liệu)

- Không có biến `DATABASE_URL` (`hasDatabase()` trong `src/lib/runtime.ts`) thì các trang công khai vẫn chạy: `getSetting` trả mặc định của schema, `getJobCatalog` lấy `prisma/seed/provinces` + `prisma/seed/catalog`, tin việc làm lấy từ bộ tin thật nhập sẵn `prisma/seed/iconnex-jobs.ts`, `getAuthState` trả khách chưa đăng nhập (vẫn gọi `connection()` để trang không bị build thành tĩnh), trang chính sách và trang đăng nhập hiện lời báo, không gắn đo lường. Dùng cho bản xem thử trên Vercel.
- **Chỉ xét việc có biến môi trường hay không, không bắt lỗi kết nối** - đã cấu hình mà DB hỏng thì phải báo lỗi, không lặng lẽ trả dữ liệu mặc định. Không mở rộng chế độ này sang `/app`, `/admin`, server action hay bất cứ thứ gì đọc/ghi dữ liệu người dùng.
- Trang công khai mới cần dữ liệu từ DB phải có nhánh cho `!hasDatabase()` (dữ liệu seed, mặc định, hoặc lời báo) và được thêm vào `tests/unit/no-database.test.ts`. Unit test khác chạy với `DATABASE_URL` giả đặt trong `tests/setup.ts`.

## 11. Definition of Done

- [ ] lint, typecheck, test xanh
- [ ] Không có đường đi nào đưa giá trị hồ sơ vào `src/server/ai/**` (chạy agent `pii-guardian` khi đụng AI/CV)
- [ ] Trang mới đạt checklist UI (agent `ui-reviewer`), responsive 4 breakpoint, sáng/tối
- [ ] Thay đổi liên quan dữ liệu cá nhân / gửi tin → chạy `legal-reviewer`
- [ ] Cấu hình mới có màn hình Admin tương ứng

## 12. Trang tuyển dụng (sharejob.vn)

> Tài liệu kinh doanh đầy đủ (sàn 3 bên: doanh nghiệp, cộng tác viên, ứng viên) nằm ở `docs/share-jobs-doc/`; quyết định đã chọn ở `DECISIONS.md` trong thư mục đó. Đợt đầu (11/12/2026) chỉ làm: đăng tin thật, 2 trang giới thiệu, chấm CV. Cổng cộng tác viên, tiền, rank chưa làm.

- Giao diện chỉ đọc dữ liệu qua `src/server/jobboard` (`index.ts`). Nguồn tin: **tin thật đã duyệt, còn hạn**. Tin minh hoạ (`sample.ts`) **mặc định tắt** (chủ dịch vụ yêu cầu bỏ tin demo 11/12/2026): chỉ hiện khi quản trị viên bật `jobs.sampleWhenEmpty` mà chưa có tin thật, hoặc khi kiểm thử với `JOBS_SAMPLE=1` - không bao giờ trộn hai loại. `jobsAreSample()` đúng thì trang phải hiện ghi chú "dữ liệu minh hoạ", đặt `noindex`, không gắn dữ liệu có cấu trúc JobPosting. Tỉnh/thành (`Province`) và ngành (`FieldCategory`) lấy từ danh mục thật. `jobs.sampleWhenEmpty` **tự tắt khi duyệt tin thật đầu tiên** (để tin tự sinh mang tên thương hiệu thật không hiện lại); vẫn phải tắt tay nếu công bố trang trước khi có tin thật.
- **Tin nhập từ iconnex.vn** (trang tuyển dụng khác của chủ dịch vụ): dữ liệu ở `prisma/seed/iconnex-jobs.ts`, đưa vào cơ sở dữ liệu bằng `pnpm jobs:import` (chạy lại không trùng, không ghi đè; tin quá hạn lưu "Đã đóng"). Khi thêm tin vào bộ này: chỉ chép nội dung có trong tin gốc, bỏ yêu cầu giới tính / độ tuổi / ngoại hình và thông tin liên hệ trong phần nội dung (`tests/unit/imported-jobs.test.ts` kiểm tra). Việc ở nước ngoài dùng nơi làm việc `nuoc-ngoai` (`ABROAD` trong `src/lib/jobboard.ts`), không thêm vào bảng `Province`, không lên bản đồ. Logo công ty của các tin này do chủ dịch vụ gửi: file gốc ở `public/logo/`, sinh bằng `JOB_LOGOS` trong `scripts/build-brand-assets.mjs`, gắn qua `importedLogo` (`src/server/jobboard/imported.ts`) - chỉ cho đúng tin nhập sẵn, tin người khác đăng cùng tên công ty không được dùng. Tin do người dùng đăng có thể tải logo (xem mục "Đăng tin").
- **Đăng tin**: người dùng đã đăng nhập đăng ở `/app/tin-tuyen-dung`, quản trị viên duyệt ở `/admin/tin-tuyen-dung` (quyền `jobs.view`, `jobs.moderate`): trang là **danh sách gọn** (logo, tên tin, công ty · nơi làm việc · lương, giờ gửi, số cảnh báo), bấm một tin mở **hộp chi tiết** (`posting-list.tsx`) có đủ thông tin, cảnh báo, logo và khối nội dung; duyệt / từ chối / gỡ làm ngay trong hộp (bước nhập toạ độ hoặc lý do rồi quay lại được). Dữ liệu từ trang sang danh sách là **dữ liệu thuần** (`PostingItem`), không truyền React element dựng ở máy chủ - làm vậy sinh cảnh báo `key` giả của React ở môi trường dev. Mã ở `src/server/jobposting` (`repo` = server-only, `actions` = người đăng, `admin` = duyệt); kiểm tra dữ liệu và cảnh báo tin phân biệt đối xử / thu phí ở `src/lib/job-posting.ts`. Mọi lần sửa đưa tin về "Chờ duyệt". Email nhận hồ sơ lưu mã hoá (`applyEmailEnc`) và hiển thị công khai trên tin; mỗi lần gửi tin ghi `ConsentRecord` loại `JOB_POSTING_PUBLIC`. Trang tin có link "Báo cáo tin này" gửi tới email hỗ trợ. Cấu hình: Admin › Cài đặt › Tin tuyển dụng.
- Link công khai dẫn vào trang cần đăng nhập (tạo CV theo tin, tạo CV, chấm CV, đăng tin) dùng `resumeHref` (`src/lib/resume-path.ts`) để đăng nhập xong quay lại đúng chỗ; thêm đích mới phải thêm vào danh sách cho phép ở đó.
- **Logo tin đăng**: tải ở form đăng tin (PNG/JPEG/WebP, nhận diện bằng byte đầu file, tối đa 800 KB); máy chủ dùng `sharp` đưa về WebP 256×256 nền trắng, bỏ EXIF, tối đa 60 KB, **không giữ file gốc** (`src/lib/job-logo.ts`, `src/server/jobposting/logo.ts`), lưu ở bảng `JobPostingLogo` (tách khỏi `JobPosting` - truy vấn danh sách chỉ đọc `logoAt`, **không bao giờ** kéo cột ảnh). Phục vụ qua `/api/viec-lam/logo/[slug]?v=<logoAt>`: công khai chỉ khi tin đang hiển thị, chủ tin và admin có `jobs.view` xem được trước đó, còn lại 404; cache 7 ngày (không để một năm vì còn phải gỡ được logo vi phạm). Đổi hoặc xoá logo cũng đưa tin về "Chờ duyệt".
- **Email báo người đăng** (`src/server/jobposting/notify.ts`): `job_approved` và `job_rejected` (dùng cả cho "gỡ tin" qua `{{statusText}}`), là tin giao dịch, lỗi gửi không làm hỏng thao tác duyệt.
- **Tự xoá tin cũ**: `jobs.retentionDays` (Admin › Cài đặt › Tin tuyển dụng, mặc định 180, từ 1 đến 3650 - không có chế độ tắt vì chính sách luôn nêu số ngày) - bước `job-postings` của `dailyMaintenance` xoá tin đã đóng / bị từ chối quá hạn lưu và tin hết hạn hiển thị quá hạn lưu, kèm logo, hồ sơ ứng tuyển và công ty không còn tin; tin "Chờ duyệt" không được xử lý quá hạn đó cũng bị xoá (nếu không, hồ sơ ứng viên gắn tin đó sẽ bị giữ vô hạn). **Số ngày này đang là mặc định do đội kỹ thuật chọn, chủ dịch vụ chưa chốt**; Chính sách bảo mật mục 7 lấy đúng số này qua `{{jobs.retentionDays}}` nên đổi số thì không cần sửa văn bản.
- Còn thiếu: luật sư rà Điều khoản và Chính sách bảo mật bản 1.3.0 (đã soạn cho tính năng đăng tin, logo, bản đồ bên thứ ba; kèm câu hỏi giấy phép dịch vụ việc làm) và công bố bản nháp trong Admin › Chính sách trước khi mở cho người thật. Bản xuất dữ liệu cá nhân (`/api/privacy/export`) mới liệt kê tin đăng, chưa kèm ảnh logo.
- **Ứng tuyển qua sharejob.vn** (chủ dịch vụ yêu cầu làm 12/12/2026, làm theo từng phần; công tắc `jobs.applicationsEnabled` **mặc định TẮT** cho tới khi luật sư rà văn bản và chủ dịch vụ công bố - xem "Điều kiện trước khi bật công tắc"). Phần 1 (phía ứng viên) đã xong: doanh nghiệp tích "Nhận hồ sơ qua sharejob.vn" **cho từng tin** (`JobPosting.acceptApplications`; tin cũ và tin nhập iconnex giữ cách nhận cũ); ứng viên ở `/app/ung-tuyen/[slug]` chọn **một CV đã tạo (READY)** + lời nhắn tuỳ chọn (≤1000 ký tự, kiểm tra số giấy tờ), tích ô đồng ý (mặc định không tích) rồi nộp. Hệ thống **chụp bản PDF của CV tại lúc nộp** (`renderCvDocument` + `htmlToPdf`, dựng trước khi ghi DB), lưu mã hoá ở `JobApplicationFile` (tách khỏi `JobApplication` để truy vấn danh sách không kéo dữ liệu nặng), ghi `ConsentRecord` loại `APPLICATION_SHARE` cho **từng lần nộp**; bản đã nộp không đổi khi ứng viên sửa/xoá CV. Hồ sơ **cascade-delete cùng tin** nên theo `jobs.retentionDays` (180 ngày sau khi tin đóng / hết hạn; tin chờ duyệt quá hạn đó cũng bị xoá). **Bằng chứng đồng ý** (rà pháp lý 12/12/2026): câu đồng ý dựng bởi `buildApplicationConsent` (một nguồn cho form và máy chủ, máy chủ dựng lại từ DB và từ chối nếu khác bản ứng viên đã đọc); mỗi hồ sơ lưu `consentHash`, `postingTitle`, `companyName`, `recipientId`, `termsVersion`, `privacyVersion`, và `ConsentRecord` (`APPLICATION_SHARE`, `refId` = id hồ sơ, `contentHash` = mã băm câu đồng ý); rút hồ sơ ghi thêm bản ghi `granted=false`. **Cổng phiên bản**: không cho nộp khi Điều khoản hoặc Chính sách bảo mật đã công bố thấp hơn `APPLICATION_MIN_DOC_VERSION` (1.4.0). Đổi tên công ty bị chặn khi tin đã có hồ sơ chưa rút. Doanh nghiệp tích nhận hồ sơ phải tích thêm cam kết xử lý dữ liệu (`receiverDuty`, ghi `APPLICATION_RECEIVER`). Ứng viên rút hồ sơ bất cứ lúc nào (kể cả khi công tắc tắt): xoá PDF, lời nhắn, tên CV, ghi chú, giữ dòng `WITHDRAWN` kèm bằng chứng tối thiểu. Nộp lại sau khi rút được. Giới hạn `jobs.applicationMaxPerDay` (20/ngày). **Không có AI trong luồng này** (không import từ `src/server/ai`). Trang `/app/ung-tuyen` (danh sách đã nộp), route `/api/ung-tuyen/[id]/pdf` (chủ hồ sơ, và doanh nghiệp đăng tin theo điều kiện ở bullet "Hộp thư hồ sơ" ngay dưới), mã ở `src/server/jobapply`. Câu chữ đồng ý đang viết cứng trong `apply-form.tsx` (chỉ phiên bản Chính sách bảo mật được ghi lại), muốn đổi nội dung đồng ý phải cân nhắc ghi phiên bản riêng. Chính sách bảo mật / Điều khoản bản 1.4.0 (mục 4c) đã soạn nhưng **chưa công bố**, phải công bố trước khi bật công tắc (cổng phiên bản chặn nộp cho tới lúc đó). **Điều kiện trước khi bật công tắc** (rà pháp lý): hộp thư hồ sơ, xác minh doanh nghiệp, nút khoá khẩn cấp, nhật ký xem/tải + hạn mức, lọc ghi chú, báo doanh nghiệp khi ứng viên rút hồ sơ **đã làm xong ở phần 2**; còn lại: luật sư rà bản 1.4.0 (Điều khoản mục 4b.10, 4c; Chính sách bảo mật mục 2, 3, 5, 7, 8) rồi công bố trong Admin › Chính sách, và câu hỏi giấy phép dịch vụ việc làm. Bản 1.4.0 đã sửa theo rà pháp lý lần 2 (12/12/2026): căn cứ xử lý của nhật ký và xác minh là hợp đồng + đồng ý (Luật BVDLCN 2025 không có căn cứ "lợi ích chính đáng" cho các dòng này), vai trò bên kiểm soát nhất quán giữa Điều khoản và Chính sách, doanh nghiệp báo lộ dữ liệu trong 24 giờ, không xác nhận quyền đại diện, MST 12 chữ số chưa được nhận; `marketing-policy.md` 1.2.0 liệt kê thêm các tin giao dịch. Còn **chờ chủ dịch vụ quyết** (xem báo cáo cuối phần 2): tên hiển thị hay tên pháp lý đã xác minh trong câu đồng ý, 180 ngày lưu PDF, hạn mức 200 bản/ngày, giữ bằng chứng tối thiểu khi người đăng xoá tin / tài khoản, hàng chờ gỡ ghi chú vi phạm, email báo doanh nghiệp khi bị huỷ xác minh, băm / đánh phiên bản khối "Thông tin bạn sẽ chia sẻ".
- **Hộp thư hồ sơ của doanh nghiệp** (phần 2, 12/12/2026; mã ở `src/server/jobapply/employer*.ts`, `notify.ts`; trang `/app/tin-tuyen-dung/[id]/ho-so`). **Một hàm phân quyền duy nhất** `applicationViewerRole` (`src/lib/job-application.ts`): ứng viên luôn xem được hồ sơ của mình; chủ tin chỉ xem khi tài khoản đăng tin đang hoạt động, `Employer.verifiedAt` có giá trị, công tắc `jobs.applicationViewEnabled` bật và hồ sơ chưa rút. Ứng viên đã xoá tài khoản (`User.status` DELETED, chờ job xoá cứng) cũng khiến doanh nghiệp mất quyền xem ngay (`applicantActive`; hộp thư và bộ đếm lọc `applicant.status ACTIVE`, `recordAccess` từ chối). Admin **không** được xem CV qua đường này. Thêm đường xem/tải mới phải đi qua hàm đó và qua `recordAccess`. Đường doanh nghiệp (route tải PDF và action đổi trạng thái) còn bắt **đã đồng ý bản Điều khoản / Chính sách bảo mật mới nhất** (`needsReconsent`, `RECONSENT_MESSAGE`); ứng viên xem lại CV của mình thì không bị bắt. **Xác minh doanh nghiệp**: tin tích "Nhận hồ sơ qua sharejob.vn" bắt buộc khai mã số thuế (10 hoặc 13 số; 12 số bị từ chối vì trùng số CCCD, `normalizeTaxCode`) và tên pháp lý (lưu ở `Employer`, **không hiển thị công khai**); quản trị viên đối chiếu thủ công ở **Admin › Xác minh doanh nghiệp** (`reviewEmployerAction`, xem mục "Xác minh doanh nghiệp" ở bullet Vai trò tài khoản bên dưới; thao tác chỉ áp dụng khi hồ sơ chưa đổi kể từ lúc người duyệt xem; "yêu cầu bổ sung" và "từ chối" cũng thu hồi xác minh, thay cho nút huỷ xác minh trong hộp chi tiết tin ngày trước; nhật ký `employer.verify` chỉ ghi cách xác minh, không MST, tên pháp lý hay mã băm của chúng, vì nhật ký được giữ sau khi xoá tài khoản và băm trần của MST dò ngược được). Người đăng đổi MST hoặc tên pháp lý thì mất xác minh (`syncEmployerIdentity`); chưa xác minh thì tin không nhận hồ sơ (`postingToJob`, `canApply`) và admin không duyệt được tin chỉ nhận hồ sơ qua sharejob.vn. **Nhật ký** `JobApplicationAccess` (xem/tải, chỉ mã tài khoản và thời điểm, không FK người xem): ghi **trước** khi trả file (lỗi ghi thì không trả file), đồng thời chuyển "Đã nộp" → "Nhà tuyển dụng đã xem"; hạn mức `jobs.applicationViewMaxPerDay` (mặc định 200/ngày, đếm từ DB theo giờ Việt Nam); không có tải hàng loạt hay xuất CSV; ứng viên thấy thời điểm mở xem đầu tiên và số lần tải. Công tắc khẩn cấp toàn hệ thống: `jobs.applicationViewEnabled` (mặc định BẬT, tắt thì doanh nghiệp không xem được gì). **Ghi chú trạng thái** (≤300 ký tự, gửi ứng viên): `checkStatusNote` chặn số giấy tờ, đường dẫn (email liên hệ được phép), thu tiền và phân biệt đối xử; nhật ký kiểm toán chỉ có mã và trạng thái từ → đến, không có tên hay nội dung ghi chú; ứng viên có link "Báo cáo ghi chú này" (mailto hỗ trợ). Họ tên trên CV lưu riêng mã hoá ở `JobApplication.applicantNameEnc` để hiện trong danh sách, xoá khi rút hồ sơ. **Email giao dịch** (mẫu sửa ở Admin › Mẫu tin: `application_received`, `application_status`, `application_withdrawn`; không email nào mang tên, nội dung CV hay ghi chú): báo doanh nghiệp có hồ sơ mới (≤1/giờ/tin, giữ chỗ nguyên tử bằng `JobPosting.lastApplicationNoticeAt`), báo ứng viên khi trạng thái sang rút gọn / phỏng vấn / đề nghị / nhận việc / chưa phù hợp (≤5/hồ sơ/ngày), báo doanh nghiệp khi ứng viên rút hồ sơ hoặc xoá tài khoản **sau khi họ đã mở xem hay tải** (nhắc xoá bản đã tải). Link trong các email này đi qua `resumeHref` (đích `/app/ung-tuyen` và `/app/tin-tuyen-dung/<id>/ho-so` nằm trong danh sách cho phép) để người chưa đăng nhập quay lại đúng chỗ. Ứng viên nộp lại sau khi rút thì nhật ký mở xem / tải của lần nộp trước bị xoá (`saveApplication`). Mọi hàm gửi nuốt lỗi, không làm hỏng thao tác chính. Cài đặt ở Admin › Cài đặt › Tin tuyển dụng (`applicationViewEnabled`, `applicationViewMaxPerDay`, `applicationNotifyCandidate`, `applicationNotifyEmployer`). Xuất dữ liệu cá nhân gồm nhật ký truy cập của hồ sơ ứng viên và MST / tên pháp lý / thời điểm xác minh của người đăng. Sau khi triển khai: chạy lại `pnpm db:seed` (thêm 3 mẫu email, tạo bản nháp 1.4.0) và khởi động lại `pnpm dev` để nạp Prisma client mới.
- **Trang cho doanh nghiệp và cộng tác viên** (`/nha-tuyen-dung`, `/cong-tac-vien`): chỉ giới thiệu, không thu dữ liệu. Dịch vụ tuyển hộ và chương trình cộng tác viên ghi rõ "Sắp ra mắt"; mức phí, hoa hồng lấy từ Admin › Cài đặt › Phí và hoa hồng. Không nhắc hoa hồng mạng lưới F1/F2 khi luật sư chưa duyệt. Nút "Đăng ký trước" ở trang cộng tác viên chỉ dẫn sang đăng nhập (`resumeHref`), trang không tự thu dữ liệu.
- **Vai trò tài khoản** (chủ dịch vụ yêu cầu 15/12/2026, kế hoạch và quyết định ở `docs/roles-onboarding.md`; đợt 1, đợt 2 (khảo sát) và đợt 3 (xác minh doanh nghiệp) đã làm, xác minh SĐT và CCCD kể cả hộ kinh doanh chưa làm): sau khi đăng ký, người dùng chọn Ứng viên / Doanh nghiệp / Cộng tác viên ở `/chon-vai-tro`; **một tài khoản có nhiều vai trò** (`UserRole`, `User.activeRole`), thêm sau được; quản trị viên không phải chọn và vào được mọi khu. Mỗi vai trò một khu: Ứng viên `/app`, Doanh nghiệp `/app/doanh-nghiep` + `/app/tin-tuyen-dung`, Cộng tác viên `/app/cong-tac-vien`; trang chung `/app/tai-khoan`, `/app/thong-bao`, `/app/quyen-du-lieu`. **Khu của một đường dẫn xác định bằng `roleForPath`** (`src/lib/account-role.ts`) - thêm trang mới vào khu nào thì phải khớp tiền tố ở đó và đặt `layout.tsx` gọi `requireRole`; nav theo vai trò ở `src/config/nav.ts`. `requireRole` chỉ điều hướng, **không phải ranh giới bảo mật** - kiểm tra chủ sở hữu dữ liệu vẫn ở từng action. Đường dẫn dở dang trước khi đăng nhập (cookie `aicv_next`) được gợi ý lên trang chọn vai trò nếu người dùng chưa có vai trò đó. Cộng tác viên phải tự xác nhận đủ 18 tuổi lúc thêm vai trò (`ConsentRecord` loại `AGE_18`); khu cộng tác viên hiện là bản tạm: chỉ xem và sao chép link việc làm thường (không ghi nhận người giới thiệu), chưa có hoa hồng, tiền, CCCD. Quyết định của chủ dịch vụ: xác minh SĐT làm công tắc **tắt** cho tới khi có Zalo OA; hộ kinh doanh được xác minh bằng CCCD (cần sửa quy tắc "không thu CCCD" ở mục 7, Chính sách bảo mật và `normalizeTaxCode` cùng rà pháp lý trước khi làm); CCCD của cộng tác viên chỉ thu trước lần rút tiền đầu tiên. Bản 1.5.0 của Điều khoản và Chính sách bảo mật (mục vai trò, cộng tác viên 18+, khảo sát) là **bản nháp chưa công bố**. **Khảo sát theo vai trò** (đợt 2, mã ở `src/server/survey`, `src/lib/survey.ts`, `src/components/survey`, trang `/app/khao-sat`, `/app/doanh-nghiep/khao-sat`, `/app/cong-tac-vien/khao-sat`, `/app/viec-phu-hop`; Admin › Khảo sát, quyền `surveys.view` / `surveys.manage`; câu hỏi seed bằng `pnpm db:seed` khi bảng `SurveyQuestion` còn trống): chọn vai trò xong đi thẳng sang khảo sát, "Để sau" thì có banner nhắc. **Chỉ mở khi Chính sách bảo mật đã công bố từ 1.5.0** (`SURVEY_MIN_DOC_VERSION`; chưa đủ thì trang hiện "Khảo sát chưa mở", không chuyển hướng, máy chủ từ chối lưu) nên phải công bố 1.5.0 ở Admin › Chính sách trước. Đồng ý bằng ô tích riêng không tích sẵn; mã băm SHA-256 của nội dung người dùng được thấy (`surveyFingerprint`) lưu trong `ConsentRecord` `SURVEY_RESPONSE`, máy chủ dựng lại và từ chối nếu form cũ - sửa câu hỏi hoặc `SURVEY_NOTICE` thì người dùng phải đồng ý lại, và phải sửa Chính sách bảo mật mục 2, 3, 7 cho khớp. Thống kê ở Admin ẩn khi nhóm ít hơn `survey.minGroupSize` (mặc định 5). Đường dẫn hồ sơ nghề nghiệp (chỉ vai trò cộng tác viên, luôn tuỳ chọn) lưu mã hoá, bỏ tham số, chặn IP / nội bộ / trang chia sẻ tệp, không vào thống kê. Nhãn và gợi ý câu hỏi không được hỏi các chủ đề nhạy cảm (`findForbiddenTopic`). **Không dùng câu trả lời khảo sát để gửi AI, MCP, nhà tuyển dụng, chọn người nhận chiến dịch** (`tests/unit/survey-isolation.test.ts` canh); nếu tính năng mới cần, dừng lại và hỏi. Thêm câu hỏi kiểu mới hay thu thêm dữ liệu từ khảo sát phải cập nhật Chính sách bảo mật và chạy `legal-reviewer`.
- **Xác minh doanh nghiệp** (đợt 3, 15/12/2026; mã ở `src/server/employer`, `src/lib/employer-verify.ts`; người đăng ở `/app/doanh-nghiep/xac-minh[/moi|/<id>]`, hàng chờ ở **Admin › Xác minh doanh nghiệp** `/admin/doanh-nghiep`, quyền xem `jobs.view`, xử lý `jobs.moderate`): hồ sơ nằm ở bảng `Employer` (`verifyStatus` DRAFT, PENDING, NEEDS_INFO, VERIFIED, REJECTED; `verifiedAt` có giá trị ⇔ VERIFIED, các nơi khác như `applicationViewerRole` dựa vào đó). Địa chỉ trụ sở và người liên hệ (họ tên, chức danh, email, số điện thoại) lưu mã hoá (`hqAddressEnc`, `contactEnc`), không hiển thị công khai, không vào AI, MCP hay chiến dịch (`tests/unit/employer-isolation.test.ts`). **Chỉ một hành động xử lý** `reviewEmployerAction`: xác minh (kèm cách xác nhận `EMAIL_DOMAIN` hoặc `PHONE_CALL`), yêu cầu bổ sung, từ chối; hai việc sau gỡ xác minh và gửi lời nhắn qua email; chỉ áp dụng khi hồ sơ chưa đổi kể từ lúc người duyệt mở (`version`) và tài khoản người đăng còn hoạt động; hộp xác nhận nói rõ số hồ sơ ứng viên doanh nghiệp sẽ không xem được nữa. **Không có cách xác nhận bằng giấy giới thiệu** (hay in số CCCD, nhận ngoài hệ thống): giá trị `LETTER` còn trong enum nhưng không dùng. Duyệt tin cần doanh nghiệp đã xác minh khi `jobs.requireVerifiedEmployer` bật (mặc định bật; tin đã hiển thị không bị ẩn khi mất xác minh). Đổi MST hoặc tên pháp lý (ở form xác minh hay form đăng tin) thì mất xác minh; tên công ty không đổi được sau khi tạo. **Cam kết**: bốn ô tích không tích sẵn (cam kết thứ tư: người liên hệ là họ hoặc đã đồng ý, vì người đăng không đồng ý thay người khác được), form gửi kèm `commitHash` của nội dung đã hiển thị và máy chủ từ chối nếu khác; mỗi lần gửi ghi `ConsentRecord` `EMPLOYER_COMMITMENT` (`refId` = mã doanh nghiệp), xoá doanh nghiệp đã gửi thì ghi thêm bản ghi `granted=false`. **Cổng phiên bản**: chỉ mở khi cả Chính sách bảo mật và Điều khoản đã công bố từ 1.5.0 (`EMPLOYER_MIN_DOC_VERSION`). Hồ sơ không có tin và người đăng không lưu trong `jobs.retentionDays` ngày (theo `profileSavedAt`, kể cả bản nháp) bị xoá trong `dailyMaintenance`. Chưa làm: gửi mã vào email liên hệ để chứng minh quyền kiểm soát hộp thư, nhật ký khi quản trị viên xem dữ liệu cá nhân, mã hoá lời nhắn, hộ kinh doanh bằng CCCD (`docs/roles-onboarding.md` mục 8).
- **Chấm CV** (`/app/cham-cv`, `src/server/cv/review.ts`): 6 tiêu chí chấm bằng quy tắc trên máy chủ, **không gọi AI** (chủ dịch vụ chốt 11/12/2026). Gợi ý viết lại chỉ thêm chỗ trống `[...]`, không tự điền số liệu. Bộ từ nhận diện sửa ở Admin › Cài đặt › Chấm CV.
- Bộ lọc nằm hết trên URL (`/viec-lam?tinh=&nganh=&luong=&kinh-nghiem=&cap-bac=&loai=&sap-xep=&trang=`), parse bằng `parseJobFilters` (Zod), tạo link bằng `jobsHref`. Không đưa PII vào các tham số này.
- **Bản đồ việc làm có 2 chế độ** (`job-map-explorer.tsx`): mặc định "Theo khu vực" = bản đồ đường phố của một tỉnh/thành với chấm việc làm (`job-street-map.tsx`, Leaflet); "Cả nước" = hình 34 tỉnh/thành tô theo số việc. Tỉnh mở sẵn: `map.defaultProvince`, để trống thì lấy tỉnh nhiều việc nhất. Chấm của tỉnh khác tải qua `GET /api/viec-lam/ban-do?tinh=`.
- Chấm trên bản đồ đường phố: màu theo 5 nhóm ngành (`JOB_GROUPS` ↔ `--chart-1..5`, ngành lạ vào "Khác" màu xám), tin tuyển gấp là chấm lớn có ngọn lửa. Chấm chỉ là lớp nhìn nhanh: danh sách việc bên cạnh mang cùng dữ liệu cho bàn phím và trình đọc màn hình. Tin minh hoạ có toạ độ giả quanh các khu văn phòng (`src/lib/vn-geo.ts`); tin thật chỉ có chấm khi có toạ độ tra theo địa chỉ nơi làm việc. Nhiều tin cùng một toà nhà đang chồng chấm lên nhau; trên 300 chấm mỗi tỉnh thì phải gom cụm.
- **Ảnh nền bản đồ là của bên thứ ba**, cấu hình trong Admin › Cài đặt › Bản đồ (`settings.map`: mẫu địa chỉ sáng/tối, dòng ghi nguồn, tải thẳng hay qua máy chủ). Đã thử 12/2026 trên mạng VNPT: máy chủ ảnh nền chính của OpenStreetMap không phân giải được DNS, CARTO bắt buộc có khoá API. Mặc định hiện là Stadia Maps: chạy được trên localhost, **tên miền thật phải đăng ký với nhà cung cấp** (hoặc đổi sang nhà cung cấp khác, ưu tiên nhà cung cấp bản đồ trong nước) trước khi mở cho người dùng. Ảnh nền lỗi thì bản đồ vẫn hiện chấm kèm dòng báo.
- Tải thẳng (mặc định) nghĩa là trình duyệt người xem gửi địa chỉ IP tới nhà cung cấp ảnh nền ở nước ngoài. Tải qua máy chủ (`proxyTiles`, route `/api/map/tile/...`) chỉ bật khi điều khoản nhà cung cấp cho phép (Stadia cấm); route chỉ phục vụ ô từ mức 11 và chạm đất liền Việt Nam.
- **Chưa đủ điều kiện công bố bản đồ đường phố** (agent `legal-reviewer` rà 02/12/2026, chờ chủ dịch vụ quyết): (1) gói miễn phí của Stadia không cho dùng thương mại - phải mua gói hoặc đổi nhà cung cấp, ưu tiên nhà cung cấp trong nước hoặc tự lưu trữ; (2) nếu vẫn tải thẳng từ nước ngoài thì bật `map.askBeforeLoad` (bản đồ đường phố chỉ tải sau khi người xem bấm nút, trang mở bản đồ Cả nước) - hiện đang tắt vì chủ dịch vụ muốn bản đồ đường phố mở sẵn; (3) bổ sung nhà cung cấp bản đồ vào Chính sách bảo mật (mục dữ liệu thu thập, mục đích, bên nhận, chuyển ra nước ngoài) và Chính sách cookie, luật sư rà; (4) xem lại bằng mắt ảnh nền ở các tỉnh biên giới, ven biển. Không tự sửa `docs/legal/*` cho việc này khi chủ dịch vụ chưa chốt nhà cung cấp.
- Dòng ghi nguồn (`map.attribution`) bắt buộc, viết dạng `[nhãn](https://...) · [nhãn](https://...)` để mỗi nguồn có liên kết riêng; không che bằng nút hay lớp phủ.
- **Không nới giới hạn khung nhìn của bản đồ đường phố** (thu phóng tối thiểu mức 11, không kéo quá ±0,7 độ quanh tâm tỉnh): ở mức thu nhỏ, ảnh nền bên thứ ba thể hiện Biển Đông và các quần đảo theo cách của họ. Xem toàn quốc chỉ bằng bản đồ "Cả nước" tự vẽ.
- CSS ghi đè Leaflet đặt **ngoài `@layer`** trong `globals.css` (CSS của Leaflet không nằm trong layer nên thắng mọi quy tắc trong layer). Nội dung tooltip dựng bằng `textContent`, không ghép chuỗi HTML từ dữ liệu tin tuyển dụng.
- Hằng số dùng chung giữa component client và server (vd `AUDIENCES`) đặt trong module thường, **không export từ file `"use client"`** - đọc ở server chỉ ra tham chiếu, gọi `.map()` sẽ làm sập cả layout.
- Logo nhà tuyển dụng: `JobCompany.logo` (ô vuông nền trắng, `CompanyAvatar`); chưa có logo thì hiện ô chữ cái nhiều kiểu. Dữ liệu minh hoạ có 6 thương hiệu thật do chủ dịch vụ cung cấp logo (`public/logo/` → `public/brand/employers/` qua `scripts/build-brand-assets.mjs`; lưu ý hai file gốc `dxacodemy.webp` và `iconnex.webp` bị đặt tên chéo nhau). **Tin tuyển dụng dưới các thương hiệu này vẫn là tin tự sinh** - không thêm mô tả, quy mô hay dữ kiện tự đặt về họ, không lấy logo thương hiệu khác từ internet, và phải thay bằng tin thật hoặc gỡ trước khi công bố.
- Công ty minh hoạ (không có thật) dùng **logo tự thiết kế**: `JobCompany.mark` = hình vẽ Hugeicons trắng trên ô màu riêng (`COMPANY_MARKS` trong `sample.ts`, bộ hình trong `components/jobs/company-mark.ts`). `CompanyAvatar` ưu tiên `logo` → `mark` → ô chữ cái. Thêm công ty minh hoạ thì thêm một dòng `COMPANY_MARKS` (unit test bắt buộc đủ logo, không trùng, màu đạt 3:1 với trắng).
- **Chuyển động trang công khai** (chi tiết `docs/design-system.md` mục "Chuyển động"): dùng CSS + `tw-animate-css`; riêng khối đầu ba khu được dùng component chép từ React Bits ở `src/components/reactbits/` (chủ dịch vụ yêu cầu 11/12/2026, giấy phép MIT + Commons Clause, giữ file `LICENSE.md`). Ngoại lệ về thư viện: `matter-js` (động cơ vật lý của Folder Float ở trang 404, chủ dịch vụ yêu cầu 12/12/2026), chỉ tải qua `dynamic` ở `not-found-folder.tsx`, không đưa vào gói chung. Mọi hiệu ứng phải tắt khi người dùng chọn giảm chuyển động; khối trượt vào khi cuộn tới đánh dấu `.reveal`/`.reveal-grid`, do `src/components/animated-content.tsx` chạy (hiệu ứng Animated Content của React Bits, chủ dịch vụ chọn 11/12/2026, viết lại không dùng GSAP). Chỉ giấu nội dung sau khi JavaScript đã chạy và chỉ phần chưa vào màn hình - không giấu sẵn từ máy chủ; chuyển động tự chạy quá 5 giây phải có nút tạm dừng (khối đầu trang dùng `HeroMotion`).
- **Số liệu trên trang công khai** (số việc đang tuyển, số tỉnh/thành, số việc theo ngành và khu vực) phải **đếm từ tin đang hiển thị** qua `src/server/jobboard` - không viết cứng, không thêm số liệu kiểu "số doanh nghiệp tin dùng", "tỉ lệ hài lòng", logo khách hàng hay lời nhận xét khi chủ dịch vụ chưa cung cấp nguồn. Hình minh hoạ giao diện (`cv-folder.tsx`, `applicant-board.tsx`) phải ghi chú là hình minh hoạ, người trong thẻ là nhân vật 3D do chủ dịch vụ cung cấp (`public/brand/avatars/`); thẻ ứng viên ở khu doanh nghiệp phải ghi rõ theo dõi trạng thái thuộc dịch vụ tuyển hộ **sắp ra mắt**, không tên và ảnh người thật.
- **Trang 404** (`src/components/not-found-view.tsx`, dùng ở `app/not-found.tsx` và `app/(public)/not-found.tsx`): nền gạch đứng yên và thư mục Folder Float "Có thể bạn quan tâm" chứa các trang gợi ý (`SUGGESTIONS` trong `not-found-folder.tsx`). Chỉ gợi ý trang luôn tồn tại và không cần đăng nhập; không đọc cơ sở dữ liệu để trang này luôn dựng được. Đường dẫn lạ được `(public)/[...slug]/page.tsx` bắt rồi `notFound()` để trang 404 nằm trong khung công khai (có thanh đầu trang và chân trang); `app/not-found.tsx` (dựng đứng một mình, `standalone`) chỉ còn cho khu quản trị và khu ứng viên đã đăng nhập.
- **Trang bản đồ việc làm** (`/ban-do-viec-lam`, `job-map-explorer.tsx`, dữ liệu `getJobMap()` → `jobMapIn()`): bản đồ lớn + bộ lọc đầy đủ (từ khoá, tỉnh/thành, ngành, lương, kinh nghiệm, cấp bậc, hình thức). Bộ lọc nằm trên URL, **cùng tên tham số với trang danh sách** (`jobMapHref`, `toJobMapFilters`); đổi bộ lọc = `router.replace` để máy chủ trả số liệu mới (không gọi API riêng). `tinh` chỉ chọn khu vực đang xem, số việc theo tỉnh tính trên các bộ lọc còn lại. Mục "Bản đồ việc làm" trên menu trỏ về trang này (trang chủ chỉ có link dẫn sang, không nhúng bản đồ). Từ 1024px bản đồ **tràn hết bề ngang và lên sát mép trên**, thanh đầu trang nổi kính phía trên (kéo lên bằng lề âm 4.75rem; nút và hộp nổi trên bản đồ có class `map-top-offset` để nằm dưới thanh đó; cột bộ lọc bên trái chừa chỗ cho thanh đó trừ khi màn ≥2300px, vì thanh rộng tối đa 1440px nằm giữa nên không còn che cột này), không có chân trang (`data-hide-footer` + `body:has(...)` trong `globals.css`). Mọi quy tắc về ảnh nền bên thứ ba, giới hạn khung nhìn và `map.askBeforeLoad` ở trên áp dụng y nguyên cho trang này. Chưa có định vị "việc gần tôi": vị trí người xem là dữ liệu cá nhân, muốn làm phải hỏi chủ dịch vụ và chạy `legal-reviewer`.
- **Chân trang công khai** (`src/components/public-footer.tsx`): mỗi khu một cột link, hàng link khu vực/ngành lấy theo số việc đang tuyển; thông tin pháp nhân và liên hệ lấy từ Admin › Cài đặt và chỉ hiện mục đã điền thật (`isFilled`). **Chưa có ô đăng ký nhận bản tin**: thu email của người chưa có tài khoản để gửi tin là xử lý dữ liệu cá nhân cho mục đích quảng cáo - trước khi làm phải hỏi chủ dịch vụ, có consent riêng + cách huỷ, cập nhật chính sách và chạy `legal-reviewer`. Không thêm hotline, giấy phép, huy hiệu, link mạng xã hội hay ứng dụng di động khi chủ dịch vụ chưa cung cấp.
- **Cẩm nang xin việc** (`/cam-nang`, `/cam-nang/[slug]`): giao diện đọc qua `src/server/handbook`. Bài viết nằm trong DB (`HandbookArticle`, `HandbookCategory`), soạn / sửa / xuất bản / sắp xếp ở **Admin › Cẩm nang** (`/admin/cam-nang`, quyền `content.manage`, mọi thao tác ghi `AuditLog`); bộ bài khởi đầu ở `articles.ts` chỉ là nguồn seed (`prisma/seed/handbook.ts`, chỉ chèn khi cả hai bảng còn trống) và dữ liệu dự phòng khi chưa có DB. Nội dung markdown, mỗi mục lớn mở bằng `## ` để tạo mục lục. Quy ước nội dung: lời khuyên thực hành, không số liệu thống kê hay trích dẫn không có nguồn, không tên tác giả tự đặt; bài soạn có AI hỗ trợ đặt `aiAssisted: true` để trang ghi nhãn "Nội dung được hỗ trợ bởi AI". Ảnh bìa lấy từ `public/handbook/` (ảnh chủ dịch vụ cung cấp, chọn `coverImage` trong màn soạn bài; chưa có chức năng tải ảnh lên); bài chưa có ảnh thì `ArticleCover` tự vẽ bằng CSS.
- **Trang giới thiệu tạo CV** (`/cv-ai`, `src/components/landing/cv-ai.tsx`): cùng khung với trang chủ (khối đầu `HeroTiles` + `CvFolderShowcase`, cuối trang `Faq` + `CtaBand`). Có ví dụ cách ghép câu khung ↔ hồ sơ (ghi rõ "ví dụ minh hoạ"), `PrivacyFlow`, nhóm mẫu CV (tên mẫu phải trùng `src/server/cv/templates/*`, đổi mẫu thì sửa `GROUPS` và con số "hơn 20 mẫu"), khối chấm CV chỉ hiện khi `cvReview.enabled`. Không thêm số liệu người dùng hay lời nhận xét; nút dẫn vào trang cần đăng nhập dùng `resumeHref`.
- **Trang giới thiệu** (`/gioi-thieu`): chỉ mô tả tính năng đang có và các cam kết đã nêu trong chính sách - không thêm số liệu, lịch sử hay đội ngũ khi chủ dịch vụ chưa cung cấp. Mục "Đối tác của dự án" lấy từ `PARTNERS` (`src/lib/handbook.ts`), logo sinh từ `public/logo/` bằng `scripts/build-brand-assets.mjs`; thêm đối tác = thêm file logo + một dòng trong `PARTNERS` và `EMPLOYERS` của script. Logo bên ngoài đặt trên `bg-logo-surface` (trắng cố định) hoặc `bg-logo-surface-dark` cho logo chữ trắng.
- Bản đồ cả nước: hình 34 tỉnh/thành trong `src/components/jobs/vn-map-data.ts` là file **tự sinh** từ Natural Earth bằng `scripts/build-vn-map.mjs` - không sửa tay. Bản đồ Việt Nam hiển thị cho người dùng **phải có quần đảo Hoàng Sa (Đà Nẵng) và Trường Sa (Khánh Hòa)**; có unit test giữ điều này. Màu bản đồ: 1 sắc xanh lá, càng nhiều việc càng đậm (`--map-0..5`), mọi con số trên bản đồ phải có trong danh sách bên cạnh.
- Link tới trang việc làm trong danh sách dài dùng `prefetch={false}` hoặc `NavLink` (tải trước khi rê chuột) để không dội máy chủ.
