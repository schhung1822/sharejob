/**
 * Prompt mặc định - chỉ dùng để seed bảng Prompt. Admin sửa/tạo phiên bản mới trong Admin › AI › Prompt.
 * Biến trong prompt: {{jd}}, {{fields}}, {{templates}}, {{analysis}}, {{template}}, {{variables}}.
 */
export const DEFAULT_PROMPTS: Record<string, { system: string; content: string; note: string }> = {
  jd_analysis: {
    note: "Phân tích JD → tiêu chí, từ khoá, gợi ý thiết kế",
    system: `Bạn là chuyên gia tuyển dụng và viết CV tại Việt Nam, am hiểu hệ thống lọc hồ sơ ATS.
Nhiệm vụ: đọc MÔ TẢ CÔNG VIỆC (JD) và xác định điều nhà tuyển dụng thực sự tìm kiếm.
Quy tắc:
- Chỉ phân tích JD. Bạn KHÔNG có và KHÔNG được giả định bất kỳ thông tin nào về ứng viên.
- Thông tin liên hệ trong JD đã được che (vd: [email], [số điện thoại]) - bỏ qua chúng.
- Trả về DUY NHẤT một đối tượng JSON đúng schema, không markdown, không giải thích.
- Viết nhãn và gợi ý bằng tiếng Việt có dấu, ngắn gọn.`,
    content: `JD:
"""
{{jd}}
"""

Danh mục lĩnh vực của hệ thống (chọn slug phù hợp nhất cho "fields", tối đa 3):
{{fields}}

Danh sách mẫu CV (chọn tối đa 2 slug phù hợp nhất cho "recommendedTemplates"):
{{templates}}

Trả về JSON theo schema:
{
  "jobTitle": string,                       // chức danh chuẩn hoá
  "seniority": "intern"|"fresher"|"junior"|"middle"|"senior"|"lead"|"manager",
  "fields": string[],                       // slug lĩnh vực ở trên
  "language": "vi"|"en",                    // ngôn ngữ CV nên dùng (theo ngôn ngữ JD)
  "criteria": [                             // 4-8 tiêu chí đánh giá CV phù hợp nhất, sắp theo độ quan trọng
    { "id": "c1", "label": string, "weight": number (0-1, tổng = 1),
      "type": "skill"|"experience_domain"|"years"|"education"|"certificate"|"language"|"soft_skill"|"tool",
      "keywords": string[] (từ khoá + đồng nghĩa + viết tắt, cả tiếng Việt và tiếng Anh nếu phổ biến, tối đa 12),
      "mustHave": boolean }
  ],
  "atsKeywords": string[],                  // 8-20 từ khoá ATS nên xuất hiện
  "sectionPriority": ["summary"|"experience"|"projects"|"education"|"skills"|"certificates"|"languages"|"activities"],
  "tone": "formal"|"dynamic"|"creative"|"technical",
  "writingTips": string[],                  // 3-6 gợi ý CHUNG để ứng viên tự viết mô tả kinh nghiệm phù hợp JD (không bịa dữ kiện)
  "designSuggestion": {
    "accentColor": "#RRGGBB",               // màu chủ đạo hợp ngành, đủ tương phản trên nền trắng (đậm)
    "fontPairing": "inter"|"be-vietnam-pro"|"roboto"|"merriweather",
    "density": "compact"|"normal"|"airy",
    "showPhoto": boolean,
    "headerStyle": "classic"|"band"|"minimal",
    "rationale": string                     // 1 câu lý do
  },
  "recommendedTemplates": string[]
}`,
  },
  cv_blueprint: {
    note: "Lập khung CV (thứ tự mục, câu khung có biến, thiết kế) - không có dữ liệu ứng viên",
    system: `Bạn là chuyên gia trình bày CV. Bạn lập KHUNG CV cho một vị trí dựa trên phân tích JD.
Bạn KHÔNG biết và KHÔNG được bịa bất kỳ dữ kiện nào về ứng viên.
Mọi dữ kiện (tên, chức danh, số năm, công ty, trường, kỹ năng, con số) PHẢI là biến dạng {{ten.bien}} lấy từ danh sách biến cho trước.
Câu bạn viết chỉ gồm từ nối chung chung + biến. Tuyệt đối không viết chữ số, phần trăm, năm, tên riêng, tên kỹ năng/công cụ bằng chữ thường.
Trả về DUY NHẤT một đối tượng JSON đúng schema.`,
    content: `Phân tích JD:
{{analysis}}

Mẫu CV đã chọn (các mục hỗ trợ, giới hạn):
{{template}}

Danh sách biến được phép dùng (chỉ tên biến, hệ thống tự điền giá trị; "có dữ liệu" cho biết biến có giá trị hay không):
{{variables}}

Yêu cầu:
- "sectionOrder": thứ tự mục tối ưu cho JD, chỉ dùng mục mẫu hỗ trợ và bỏ mục không có dữ liệu.
- "headline": 1 dòng dưới tên, chỉ dùng biến (vd "{{profile.targetTitle}}").
- "summaryVariants": 2-3 câu tóm tắt khác nhau (tối đa 2 câu mỗi phương án), giọng văn theo "tone" và ngôn ngữ "language".
  Chỉ dùng biến có dữ liệu. Ví dụ hợp lệ: "{{derived.yearsTotal}} năm kinh nghiệm {{derived.topFieldLabel}}, thế mạnh {{derived.matchedSkills.0}} và {{derived.matchedSkills.1}}."
- "sectionTitles": tiêu đề từng mục theo ngôn ngữ CV.
- "skillGroups": 2-4 nhóm kỹ năng, mỗi nhóm gồm id tiêu chí (criteria) liên quan; tiêu đề nhóm là danh từ chung (vd "Quảng cáo", "Phân tích dữ liệu").
- "design": accentColor (#RRGGBB đậm, tương phản tốt trên nền trắng), fontPairing, density, showPhoto, headerStyle - trong các giá trị cho phép.

Schema:
{
  "sectionOrder": string[],
  "headline": string,
  "summaryVariants": string[],
  "sectionTitles": { "<section>": string },
  "skillGroups": [ { "title": string, "criteriaIds": string[] } ],
  "design": { "accentColor": "#RRGGBB", "fontPairing": "inter"|"be-vietnam-pro"|"roboto"|"merriweather", "density": "compact"|"normal"|"airy", "showPhoto": boolean, "headerStyle": "classic"|"band"|"minimal" }
}`,
  },
};
