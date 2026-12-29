# Luồng AI tạo CV - không PII, không bịa

## 1. Mục tiêu

- AI phân tích JD, đề xuất tiêu chí, cấu trúc, câu khung và thiết kế.
- **Không** gửi bất kỳ giá trị nào của hồ sơ ứng viên lên AI.
- **Không** để AI tạo ra dữ kiện mới. Mọi dữ kiện trong CV đến từ biến hồ sơ.

## 2. Các bước

### B1. Nhận JD
- Nguồn: dán văn bản, tải file (PDF/DOCX → trích text phía server), hoặc URL (fetch phía server, chỉ lấy text).
- Giới hạn độ dài (cấu hình admin, mặc định 15.000 ký tự).
- `redact(jd)`: che email, SĐT (`(\+?84|0)\d{9,10}`), URL hồ sơ cá nhân (linkedin/in, facebook), số CCCD/CMND, tên người liên hệ sau các cụm "Liên hệ:", "Contact:" (heuristic). Lưu JD gốc (của nhà tuyển dụng, không phải PII ứng viên) và JD đã redact.

### B2. AI phân tích JD → `JdAnalysis`
```ts
type JdAnalysis = {
  jobTitle: string; seniority: "intern"|"fresher"|"junior"|"middle"|"senior"|"lead"|"manager";
  fields: string[];                 // map về danh mục lĩnh vực của hệ thống (slug)
  language: "vi" | "en";            // ngôn ngữ CV nên dùng
  criteria: Array<{                 // tiêu chí đánh giá CV tốt cho JD này
    id: string; label: string; weight: number;       // tổng weight = 1
    type: "skill"|"experience_domain"|"years"|"education"|"certificate"|"language"|"soft_skill"|"tool";
    keywords: string[];             // từ khoá ATS (đồng nghĩa, viết tắt)
    mustHave: boolean;
  }>;
  atsKeywords: string[];
  sectionPriority: SectionKey[];    // thứ tự mục nên trình bày
  tone: "formal"|"dynamic"|"creative"|"technical";
  designSuggestion: { accentColor: string; fontPairing: string; density: "compact"|"normal"|"airy"; showPhoto: boolean; rationale: string };
};
```

### B3. Matcher LOCAL (không AI)
`src/server/cv/matcher.ts` nhận `JdAnalysis` + hồ sơ đã giải mã:
- Chuẩn hoá văn bản tiếng Việt (bỏ dấu, lowercase), so khớp `keywords` với kỹ năng, mô tả kinh nghiệm, lĩnh vực, bằng cấp.
- Chấm điểm từng kinh nghiệm/dự án/kỹ năng theo `criteria` → chọn top theo `maxItems` của template, xếp thứ tự.
- Với mỗi gạch đầu dòng mô tả kinh nghiệm do **ứng viên tự viết**: chọn những dòng khớp nhiều tiêu chí nhất (không viết lại).
- Tính các biến dẫn xuất: `{{derived.yearsTotal}}`, `{{derived.yearsInField.<slug>}}`, `{{derived.yearsTopField}}`, `{{derived.matchedSkills}}`, `{{derived.topFieldLabel}}`.
- Xuất `MatchReport` (độ phủ tiêu chí, tiêu chí thiếu) để hiển thị cho ứng viên: "JD yêu cầu X nhưng hồ sơ chưa có - bạn bổ sung nếu bạn thực sự có kinh nghiệm này."

### B4. AI lập `CvBlueprint`
Input (`AiSafeInput`): `JdAnalysis` rút gọn, manifest template, **chỉ tên các biến có dữ liệu** (không giá trị, không liệt kê biến rỗng). Khi `ai.shareItemCounts` bật (mặc định), AI nhận thêm **số mục có dữ liệu mỗi mục CV** (VD `experience≤5(3 with data)`) - chỉ là số đếm, không định danh được ai; tắt trong Admin › Cài đặt › AI nếu muốn nghiêm ngặt hơn.

**Chặn dán nhầm CV vào ô JD** (`src/server/cv/own-data-guard.ts`): trước khi lưu JD và gọi AI, hệ thống so khớp LOCAL với hồ sơ của chính người dùng; nếu thấy họ tên, câu mô tả kinh nghiệm, hoặc ≥ 3 tên công ty/trường/dự án của họ thì từ chối và giải thích.

Output:
```ts
type CvBlueprint = {
  sectionOrder: SectionKey[];
  headline: TemplateString;             // VD "{{profile.targetTitle}} · {{derived.topFieldLabel}}"
  summaryVariants: TemplateString[];    // 2-3 phương án, mỗi câu chỉ nối các biến
  sectionTitles: Record<SectionKey, string>;  // "Kinh nghiệm làm việc" / "Work Experience"
  skillGrouping: Array<{ title: string; criteriaIds: string[] }>;
  design: { accentColor: string; fontPairing: string; density: string; showPhoto: boolean; headerStyle: string };
};
```
`TemplateString` ví dụ hợp lệ:
`"Thế mạnh {{derived.matchedSkills.0}} và {{derived.matchedSkills.1}}, định hướng vị trí {{profile.targetTitle}}."`

**Số năm kinh nghiệm không do AI viết.** Tên các biến số năm không được gửi cho AI và câu AI có biến đó, hoặc nói về số năm / thâm niên bằng chữ, đều bị từ chối. Hệ thống tự ghép một câu cố định vào đầu mỗi phương án giới thiệu: "N năm kinh nghiệm <lĩnh vực đứng đầu>." (N = số năm của các kinh nghiệm gắn đúng lĩnh vực đó), chưa gắn lĩnh vực thì "N năm kinh nghiệm làm việc."; chưa đi làm thì không có câu này.

### B5. Validator chống bịa
`src/server/cv/validator.ts` - từ chối (→ yêu cầu AI làm lại / dùng fallback mặc định của template) khi:
- Placeholder không thuộc whitelist (mục 3).
- Phần văn bản ngoài placeholder chứa: chữ số, `%`, năm, tên riêng viết hoa giữa câu không thuộc từ điển cho phép, tên công ty/trường có trong JD, các động từ thành tích kèm số liệu ("tăng 30%"), từ khoá kỹ năng không có trong `derived.matchedSkills`.
- Biến số năm, hoặc chữ nói về số năm / thâm niên ("nhiều năm", "lâu năm", "years of experience").
- Câu dài hơn `maxChars` của template.
- Màu thiết kế không đạt tương phản AA với nền template.
Khi render: câu có biến rỗng/undefined → bỏ cả câu; mục không còn nội dung → ẩn mục.

### B6. Render
`renderer.ts` ghép biến (escape HTML) vào template → HTML → Playwright PDF. Lưu PDF (mã hoá at-rest nếu storage hỗ trợ), link tải có chữ ký, hết hạn.
Ứng viên xem trước, sửa trực tiếp nội dung trên CV (sửa này lưu vào bản CV, không gửi AI), chọn phương án summary, đổi màu trong palette cho phép.

## 3. Biến hồ sơ (whitelist) {#bien-ho-so}

```
profile.fullName  profile.workEmail  profile.phone  profile.city  profile.avatarUrl
profile.targetTitle  profile.links.linkedin  profile.links.portfolio  profile.links.github
profile.fields[]            (slug + label, chọn từ danh mục)
education[i].school         (chọn từ danh mục)  .major .degree .startYear .endYear .gpa .honors
experience[i].company .title .startDate .endDate .isCurrent .location .bullets[] .fieldSlug .skills[]
projects[i].name .role .bullets[] .link .skills[]
skills[]  (name, level)   languages[] (name, level)   certificates[] (name, issuer, year)
activities[i].name .role .bullets[]
derived.yearsTotal*  derived.yearsInField.<slug>*  derived.yearsTopField*  derived.topFieldLabel  derived.matchedSkills[]
(* chỉ câu do hệ thống viết được dùng, AI không được dùng)
```
Thêm biến mới = sửa schema Zod + whitelist + tài liệu này + test.

## 4. Router & failover

```
call(task, input):
  for provider in [primary, ...backups sorted by priority] where enabled && circuit closed:
    try (timeout provider.timeoutMs):
      raw = adapter.complete(input)
      parsed = zod.parse(raw)  (lỗi → thử lại 1 lần với thông điệp sửa lỗi schema; vẫn lỗi → next)
      log success; return parsed
    catch AiError e:
      log failure(e.kind); if e.kind == "auth": disable + alert; continue
  throw AllProvidersFailed  → UI: thông báo bận, job tự thử lại theo backoff
```
- Circuit breaker: lỗi liên tiếp ≥ N (mặc định 5) trong M phút (mặc định 2) → bỏ qua provider K phút (mặc định 5).
- Cache `JdAnalysis` theo hash JD đã redact (JD giống nhau không gọi lại AI).
- Prompt lưu trong bảng `Prompt` có phiên bản; admin sửa, xem diff, chạy thử, kích hoạt.

## 5. Tại sao thiết kế này đủ chặt

- Ranh giới kiểu (`AiSafeInput`) + ranh giới module (hook `guard.mjs`) + review (`pii-guardian`).
- AI không bao giờ thấy giá trị nên không thể làm lộ, và không thể "viết đẹp" thêm dữ kiện về ứng viên.
- Đánh đổi: câu tóm tắt mang tính khung; chất lượng nội dung dựa vào gạch đầu dòng do ứng viên tự viết. Bù lại bằng: gợi ý cách viết (AI tạo **hướng dẫn chung** từ JD, VD "Nêu kết quả đo được khi chạy chiến dịch quảng cáo"), hiển thị cho ứng viên để họ tự bổ sung vào hồ sơ.
