/**
 * Danh mục công cụ & prompt MCP - nguồn sự thật duy nhất cho tên tool, mô tả mặc định, prompt mặc định.
 * Endpoint /mcp đọc mô tả/bật-tắt từ Cài đặt MCP (`mcp.tools`, `mcp.prompts`), rỗng thì dùng mặc định ở đây.
 * File thuần (không "server-only") để trang Admin hiển thị được.
 */

export const MCP_TOOL_NAMES = [
  "list_industries",
  "list_roles",
  "search_companies",
  "get_company_profile",
  "get_hiring_criteria",
  "get_cv_layout",
  "list_cv_templates",
  "analyze_jd",
  "get_cv_checklist",
] as const;
export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

export const MCP_TOOLS: Record<McpToolName, { title: string; description: string }> = {
  list_industries: {
    title: "Danh sách ngành",
    description:
      "Liệt kê các ngành nghề có tri thức tuyển dụng (số vị trí, số công ty). Dùng đầu tiên để biết người dùng thuộc ngành nào.",
  },
  list_roles: {
    title: "Danh sách vị trí",
    description:
      "Liệt kê vị trí công việc theo ngành hoặc từ khoá (kèm tên gọi khác và cấp bậc áp dụng). Dùng để chọn đúng vị trí trước khi lấy tiêu chí và bố cục CV.",
  },
  search_companies: {
    title: "Tìm công ty",
    description:
      "Tìm công ty/doanh nghiệp có hồ sơ tuyển dụng theo tên, ngành hoặc nơi làm việc (location: tỉnh/thành, vd Hà Nội, TP. Hồ Chí Minh, hoặc Làm việc từ xa).",
  },
  get_company_profile: {
    title: "Hồ sơ tuyển dụng công ty",
    description:
      "Lấy tổng quan, văn hoá, quy trình tuyển dụng, nơi làm việc, đặc điểm cần lưu ý và tiêu chí riêng của một công ty. Dùng khi người dùng ứng tuyển vào công ty cụ thể. Truyền location (tỉnh/thành muốn làm việc) nếu công ty có tiêu chí riêng theo khu vực.",
  },
  get_hiring_criteria: {
    title: "Tiêu chí tuyển dụng",
    description:
      'Lấy tiêu chí tuyển dụng đã gộp theo ngành → vị trí → công ty, khu vực làm việc và cấp bậc. Mỗi tiêu chí có mức quan trọng 1-5 sao, loại (bắt buộc / điểm cộng / cần tránh), từ khoá và cách thể hiện trên CV. Truyền location = tỉnh/thành người dùng muốn làm việc (vd Hà Nội, TP. Hồ Chí Minh) hoặc "Làm việc từ xa"; chưa biết thì hỏi người dùng trước. Ưu tiên tiêu chí nhiều sao khi sửa CV.',
  },
  get_cv_layout: {
    title: "Bố cục CV chuẩn",
    description:
      "Lấy bố cục CV chuẩn cho vị trí/ngành và cấp bậc: thứ tự mục, mục bắt buộc, độ dài, mẹo, lỗi cần tránh, câu mẫu có chỗ trống và mẫu CV gợi ý. Truyền location (tỉnh/thành muốn làm việc hoặc Làm việc từ xa) nếu đã biết.",
  },
  list_cv_templates: {
    title: "Mẫu CV",
    description: "Liệt kê mẫu CV đang có trên hệ thống kèm link xem trước và link tạo CV.",
  },
  analyze_jd: {
    title: "Phân tích JD",
    description:
      "Phân tích văn bản mô tả công việc (JD) bằng kho tri thức: đoán ngành, vị trí, cấp bậc, công ty, khu vực làm việc; trả tiêu chí liên quan và từ khoá nên có trong CV. Không lưu JD. Không gửi thông tin cá nhân của người dùng vào công cụ này.",
  },
  get_cv_checklist: {
    title: "Checklist rà CV",
    description: "Checklist rà soát CV trước khi nộp (chung và theo vị trí nếu có).",
  },
};

/** Dòng nhắc AI hỏi khu vực - đặt đầu kết quả tiêu chí / bố cục khi chưa có location (mcp.askLocation). */
export const ASK_LOCATION_NOTE =
  "Chưa biết khu vực làm việc. Hãy hỏi người dùng muốn làm việc ở tỉnh/thành nào (vd Hà Nội, TP. Hồ Chí Minh, Đà Nẵng) hoặc làm việc từ xa, rồi gọi lại công cụ với location=...";

/**
 * Câu thêm vào instructions gửi cho AI khi bật mcp.askLocation (nếu instructions do admin soạn chưa nhắc tới
 * location).
 */
export const LOCATION_INSTRUCTION =
  "Khi lấy tiêu chí tuyển dụng hoặc bố cục CV, nếu chưa biết người dùng muốn làm việc ở đâu, hãy hỏi tỉnh/thành (vd Hà Nội, TP. Hồ Chí Minh, Đà Nẵng) hoặc làm việc từ xa, rồi truyền vào tham số location.";

export type McpPromptDef = { name: string; title: string; description: string; content: string; enabled: boolean };

/** Prompt soạn sẵn. Biến: {{jd}}, {{role}}, {{company}} - ứng dụng AI sẽ hỏi người dùng điền. */
export const DEFAULT_MCP_PROMPTS: McpPromptDef[] = [
  {
    name: "sua-cv-theo-jd",
    title: "Sửa CV theo JD",
    description: "Đối chiếu CV với JD và tiêu chí tuyển dụng, đề xuất chỉnh sửa cụ thể.",
    enabled: true,
    content: `Tôi muốn sửa CV để ứng tuyển vị trí trong JD dưới đây.
1. Gọi analyze_jd với JD để xác định ngành, vị trí, cấp bậc, khu vực làm việc.
2. Gọi get_hiring_criteria và get_cv_layout cho vị trí/cấp bậc đó, kèm location là khu vực làm việc (JD không ghi thì hỏi tôi muốn làm việc ở tỉnh/thành nào hoặc làm từ xa); thêm công ty nếu JD nêu tên công ty và có hồ sơ.
3. Hỏi tôi CV hiện tại nếu tôi chưa gửi (nhắc tôi có thể bỏ số điện thoại, email, địa chỉ trước khi dán).
4. So sánh CV với tiêu chí (ưu tiên tiêu chí nhiều sao): chỉ ra điểm thiếu, điểm cần làm nổi bật, từ khoá nên thêm.
5. Viết lại từng mục theo bố cục chuẩn. Chỉ dùng dữ kiện có trong CV của tôi - chỗ nào thiếu số liệu thì để [cần bổ sung] và hỏi tôi, không tự bịa.

JD:
{{jd}}`,
  },
  {
    name: "ra-soat-cv",
    title: "Rà soát CV theo vị trí",
    description: "Chấm CV theo tiêu chí của vị trí và checklist trước khi nộp.",
    enabled: true,
    content: `Hãy rà soát CV của tôi cho vị trí: {{role}}.
Hỏi tôi muốn làm việc ở tỉnh/thành nào (hoặc làm từ xa) nếu tôi chưa nói.
Dùng list_roles để tìm đúng vị trí, rồi get_hiring_criteria (kèm location), get_cv_layout và get_cv_checklist.
Chấm từng tiêu chí (đạt / chưa rõ / thiếu), sắp theo số sao, sau đó liệt kê việc cần sửa theo thứ tự ưu tiên.
Không thêm kinh nghiệm hay số liệu tôi chưa cung cấp.`,
  },
  {
    name: "chuan-bi-ung-tuyen-cong-ty",
    title: "Chuẩn bị ứng tuyển công ty",
    description: "Tìm hiểu công ty và điều chỉnh CV cho phù hợp văn hoá, quy trình tuyển.",
    enabled: true,
    content: `Tôi chuẩn bị ứng tuyển vào công ty {{company}}.
Dùng search_companies và get_company_profile để tìm hiểu văn hoá, quy trình tuyển, nơi làm việc, lưu ý và tiêu chí riêng (hỏi tôi muốn làm ở tỉnh/thành nào nếu công ty có nhiều nơi làm việc, rồi truyền location).
Sau đó gợi ý cách điều chỉnh CV và thư ứng tuyển cho phù hợp, chỉ dựa trên thông tin tôi cung cấp về bản thân.`,
  },
];

export const PROMPT_ARG_LABELS: Record<string, string> = {
  jd: "Nội dung JD",
  role: "Vị trí ứng tuyển",
  company: "Tên công ty",
};

/** Biến {{...}} có trong nội dung prompt → tham số của prompt MCP. */
export function promptArgs(content: string): string[] {
  return Array.from(new Set(Array.from(content.matchAll(/\{\{\s*([a-zA-Z_]\w*)\s*\}\}/g), (m) => m[1])));
}
