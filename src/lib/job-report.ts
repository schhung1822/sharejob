/**
 * Báo cáo tin tuyển dụng vi phạm: lý do chọn sẵn và nội dung email gửi tới hộp thư hỗ trợ của sharejob.vn.
 * Người xem bấm gửi ngay trên trang, máy chủ gửi email qua kênh email đã cấu hình trong Admin (`reportJobAction`).
 * Không lưu báo cáo vào cơ sở dữ liệu và không thu thông tin người báo cáo (không tên, email, số điện thoại);
 * máy chủ chỉ giữ bộ đếm theo địa chỉ IP đã băm để chống gửi hàng loạt. Lỗi gửi thì người dùng vẫn có đường lui là
 * `reportMailto` (mở email soạn sẵn từ hộp thư của chính họ).
 * Ô chi tiết là ô tự do nên chặn số giấy tờ tuỳ thân.
 */
import { containsIdNumber } from "@/lib/sensitive-id";

export const JOB_REPORT_REASONS = [
  { value: "fee", label: "Thu phí hoặc yêu cầu đặt cọc", hint: "Phí giữ chỗ, đặt cọc đồng phục, phí nhận việc" },
  {
    value: "false-info",
    label: "Thông tin tuyển dụng sai lệch",
    hint: "Lương, địa điểm hoặc công việc không đúng thực tế",
  },
  {
    value: "impersonation",
    label: "Giả mạo doanh nghiệp hoặc thương hiệu",
    hint: "Mạo danh công ty, không được uỷ quyền",
  },
  {
    value: "scam",
    label: "Có dấu hiệu lừa đảo hoặc bất hợp pháp",
    hint: "Huy động vốn, đa cấp trái phép, việc vi phạm pháp luật",
  },
  {
    value: "discrimination",
    label: "Phân biệt đối xử trong yêu cầu",
    hint: "Giới hạn giới tính, độ tuổi hoặc ngoại hình không liên quan",
  },
  { value: "not-hiring", label: "Không phải tin tuyển dụng", hint: "Quảng cáo, spam, không có nhu cầu tuyển thật" },
  { value: "other", label: "Lý do khác", hint: "" },
] as const;

export type JobReportReason = (typeof JOB_REPORT_REASONS)[number]["value"];

export const JOB_REPORT_DETAIL_MAX = 800;

/** Hạn mức chống gửi hàng loạt (không có màn Admin: đây là chốt chặn lạm dụng, không phải chính sách nghiệp vụ). */
export const JOB_REPORT_LIMITS = {
  /** Một địa chỉ IP trong một ngày (giờ Việt Nam) */
  perIpPerDay: 8,
  /** Một tin trong một ngày: nhiều người cùng báo một tin là bình thường nhưng không cần quá nhiều email */
  perJobPerDay: 30,
  /** Toàn hệ thống trong một ngày, để hộp thư hỗ trợ không bị ngập */
  perDay: 300,
} as const;
export type JobReportInput = {
  slug: string;
  title: string;
  /** Đường dẫn đầy đủ của tin (trình duyệt biết địa chỉ trang đang xem) */
  url: string;
  reason: JobReportReason;
  details: string;
};

export function reasonLabel(reason: JobReportReason): string {
  return JOB_REPORT_REASONS.find((r) => r.value === reason)?.label ?? "Lý do khác";
}

/** Bỏ ký tự điều khiển (trừ xuống dòng, tab) trước khi đưa vào email: nội dung do người dùng nhập là dữ liệu không tin cậy. */
export function cleanReportDetails(details: string): string {
  return details
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "");
}

/** Lỗi của ô chi tiết (tiếng Việt) hoặc null. */
export function checkReportDetails(details: string): string | null {
  if (details.length > JOB_REPORT_DETAIL_MAX) return `Phần mô tả tối đa ${JOB_REPORT_DETAIL_MAX} ký tự.`;
  if (containsIdNumber(details)) return "Không nhập số CCCD/CMND hay hộ chiếu vào báo cáo.";
  return null;
}

export function reportSubject(slug: string): string {
  return `Báo cáo tin tuyển dụng: ${slug}`;
}

/** Nội dung email (văn bản thường), dùng cho cả mailto và nút sao chép. */
export function reportBody(input: JobReportInput): string {
  const details = input.details.trim();
  return [
    `Tin bị báo cáo: ${input.title}`,
    `Đường dẫn: ${input.url}`,
    `Lý do: ${reasonLabel(input.reason)}`,
    ...(details ? ["", "Mô tả thêm:", details] : []),
  ].join("\n");
}

const ONE_LINE = (text: string) => text.replace(/\s+/g, " ").trim();

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Tiêu đề email gửi từ máy chủ: một dòng (tiêu đề tin do người dùng nhập nên bỏ xuống dòng), có lý do để lọc hộp thư. */
export function reportEmailSubject(title: string, reason: JobReportReason): string {
  return `[Báo cáo tin] ${ONE_LINE(title).slice(0, 120)} - ${reasonLabel(reason)}`;
}

export type JobReportEmailInput = {
  slug: string;
  title: string;
  company: string;
  url: string;
  /** Trang duyệt tin của quản trị viên */
  adminUrl: string;
  reason: JobReportReason;
  details: string;
};

/** Nội dung email (văn bản thường) gửi từ máy chủ tới hộp thư hỗ trợ. Không có thông tin người báo cáo. */
export function reportEmailText(input: JobReportEmailInput): string {
  const details = input.details.trim();
  return [
    `Tin bị báo cáo: ${ONE_LINE(input.title)}`,
    `Công ty: ${ONE_LINE(input.company)}`,
    `Đường dẫn: ${input.url}`,
    `Lý do: ${reasonLabel(input.reason)}`,
    ...(details ? ["", "Mô tả thêm (do người dùng nhập, chưa kiểm chứng - đừng bấm liên kết trong đó):", details] : []),
    "",
    `Xử lý (gỡ tin, từ chối): ${input.adminUrl}`,
    "Báo cáo này không có thông tin người gửi. Không trả lời email này.",
  ].join("\n");
}

/** Bản HTML của cùng nội dung; mọi chuỗi do người dùng nhập đều được thoát ký tự. */
export function reportEmailHtml(input: JobReportEmailInput): string {
  const details = input.details.trim();
  const row = (label: string, value: string) =>
    `<tr><td style="padding:4px 12px 4px 0;color:#555;vertical-align:top;white-space:nowrap">${label}</td><td style="padding:4px 0">${value}</td></tr>`;
  return [
    '<div style="font-family:Inter,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:14px;color:#1f1a19">',
    `<h2 style="margin:0 0 12px;font-size:16px">Có báo cáo tin tuyển dụng</h2>`,
    '<table style="border-collapse:collapse">',
    row("Tin", escapeHtml(ONE_LINE(input.title))),
    row("Công ty", escapeHtml(ONE_LINE(input.company))),
    row("Lý do", escapeHtml(reasonLabel(input.reason))),
    row("Xem tin", `<a href="${escapeHtml(input.url)}">${escapeHtml(input.url)}</a>`),
    row("Xử lý", `<a href="${escapeHtml(input.adminUrl)}">Mở trang duyệt tin</a>`),
    "</table>",
    details
      ? `<p style="margin:16px 0 4px;color:#555">Mô tả thêm (do người dùng nhập, chưa kiểm chứng - đừng bấm liên kết trong đó)</p><p style="margin:0;white-space:pre-wrap;border-left:3px solid #ddd;padding-left:12px">${escapeHtml(details)}</p>`
      : "",
    '<p style="margin:16px 0 0;color:#777;font-size:12px">Báo cáo này không có thông tin người gửi. Không trả lời email này.</p>',
    "</div>",
  ].join("");
}

/** Đường dẫn mailto tới hộp thư hỗ trợ, đã mã hoá. */
export function reportMailto(email: string, input: JobReportInput): string {
  return `mailto:${email}?subject=${encodeURIComponent(reportSubject(input.slug))}&body=${encodeURIComponent(reportBody(input))}`;
}
