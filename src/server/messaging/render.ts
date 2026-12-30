import Handlebars from "handlebars";

/**
 * Render mẫu tin. Hàm thuần (không DB) để test được.
 * - Biến dạng {{name}}, {{link}}... (Handlebars, tự escape HTML trong thân email).
 * - Email marketing: tự thêm tiền tố tiêu đề, chân thư pháp lý + link huỷ, header List-Unsubscribe one-click (RFC 8058).
 */

export const TEMPLATE_VARIABLES: Array<{ key: string; label: string; sample: string }> = [
  { key: "name", label: "Họ tên người nhận", sample: "Nguyễn Minh Anh" },
  { key: "firstName", label: "Tên gọi (từ cuối của họ tên)", sample: "Anh" },
  { key: "fieldLabel", label: "Lĩnh vực chính của ứng viên", sample: "Digital Marketing" },
  { key: "siteName", label: "Tên website", sample: "sharejob.vn" },
  { key: "siteUrl", label: "Địa chỉ website", sample: "https://sharejob.vn" },
  { key: "link", label: "Đường dẫn hành động", sample: "https://sharejob.vn/app" },
  { key: "cvTitle", label: "Tên CV", sample: "CV - Chuyên viên Digital Marketing" },
  { key: "jobTitle", label: "Tên vị trí của tin tuyển dụng", sample: "Nhân viên kinh doanh B2B" },
  { key: "deadline", label: "Ngày hết hạn hiển thị của tin tuyển dụng", sample: "11/01/2027" },
  { key: "reason", label: "Lý do từ chối hoặc gỡ tin tuyển dụng", sample: "Tin chưa ghi rõ mức lương." },
  {
    key: "statusText",
    label: "Tình trạng tin bị từ chối hoặc gỡ, hoặc trạng thái hồ sơ ứng tuyển",
    sample: "chưa được duyệt",
  },
  { key: "company", label: "Tên công ty đăng tin tuyển dụng", sample: "Công ty TNHH Ví Dụ" },
  { key: "interviewAt", label: "Giờ hẹn phỏng vấn (giờ Việt Nam)", sample: "09:00 · 20/12/2026" },
  { key: "requestType", label: "Loại yêu cầu dữ liệu", sample: "Xoá dữ liệu" },
  { key: "dueDate", label: "Hạn xử lý", sample: "25/11/2026" },
  { key: "docTitle", label: "Tên văn bản chính sách", sample: "Điều khoản dịch vụ" },
  { key: "role", label: "Vai trò quản trị", sample: "Quản trị" },
  { key: "unsubscribeUrl", label: "Link huỷ đăng ký (tin marketing)", sample: "https://sharejob.vn/huy-dang-ky" },
  { key: "otp", label: "Mã xác minh (OTP)", sample: "482913" },
  { key: "otpMinutes", label: "Số phút hiệu lực của mã", sample: "5" },
];

export const SAMPLE_VARS: Record<string, string> = Object.fromEntries(TEMPLATE_VARIABLES.map((v) => [v.key, v.sample]));

export type RenderContext = {
  site: { name: string; url: string };
  company: { name: string; address: string; email: string; phone?: string };
  marketingPrefix: string;
};

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
};

const hb = Handlebars.create();

export function renderString(template: string, vars: Record<string, string>, opts: { html: boolean }): string {
  // HTML: escape sẵn GIÁ TRỊ biến rồi render không escape → cả {{{bien}}} / {{&bien}} trong mẫu cũng không chèn
  // được HTML từ dữ liệu người dùng (họ tên, ghi chú...) vào thân email.
  const values = opts.html
    ? Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, hb.escapeExpression(String(v ?? ""))]))
    : vars;
  try {
    return hb.compile(template, { noEscape: true, strict: false, knownHelpersOnly: true })(values);
  } catch (e) {
    throw new Error(`Mẫu tin có lỗi cú pháp: ${e instanceof Error ? e.message.split("\n")[0] : String(e)}`);
  }
}

/** Kiểm tra cú pháp mẫu (dùng khi admin lưu). Trả về thông báo lỗi hoặc null. */
export function validateTemplate(template: string): string | null {
  try {
    hb.precompile(template, { knownHelpersOnly: true });
    return null;
  } catch (e) {
    return e instanceof Error ? e.message.split("\n")[0] : String(e);
  }
}

export function htmlToText(html: string): string {
  return html
    .replace(/<head[\s\S]*?<\/head>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<a [^>]*>\s*(<img[^>]*>)?\s*<\/a>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, "\n")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function layout(body: string, footer: string, ctx: RenderContext): string {
  const site = ctx.site.url.replace(/\/+$/, "");
  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(ctx.site.name)}</title></head>
<body style="margin:0;padding:0;background:#f6f2f0;font-family:Inter,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f1a19;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f2f0;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;border:1px solid #ece5e2;">
<tr><td style="padding:24px 28px 8px;"><a href="${esc(site)}"><img src="${esc(site)}/brand/sharejob-logo.png" width="150" alt="${esc(ctx.site.name)}" style="display:block;border:0;height:auto;"></a></td></tr>
<tr><td style="padding:8px 28px 28px;font-size:15px;line-height:1.65;">${body}</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
<tr><td style="padding:16px 28px;font-size:12px;line-height:1.6;color:#6f6461;">${footer}</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

export function renderEmail(input: {
  subject: string;
  bodyHtml: string;
  purpose: "TRANSACTIONAL" | "MARKETING";
  vars: Record<string, string>;
  ctx: RenderContext;
  unsubscribe?: { page: string; oneClick: string } | null;
  manageUrl?: string;
  /**
   * Email theo một đăng ký riêng (không phải tin giới thiệu chung): chân thư nêu đúng lý do nhận và tên nút tắt của mục
   * đó. Chữ do mã cung cấp (không lấy từ mẫu quản trị viên sửa được) nên lý do nhận và cách tắt luôn có trong thư.
   */
  optIn?: { reason: string; offLabel: string; manageLabel: string; allOffUrl?: string };
}): RenderedEmail {
  const vars = {
    siteName: input.ctx.site.name,
    siteUrl: input.ctx.site.url,
    ...input.vars,
    ...(input.unsubscribe ? { unsubscribeUrl: input.unsubscribe.page } : {}),
  };
  let subject = renderString(input.subject, vars, { html: false })
    .replace(/[\r\n]+/g, " ")
    .trim();
  const body = renderString(input.bodyHtml, vars, { html: true });
  const company = `${esc(input.ctx.company.name)} · ${esc(input.ctx.company.address)} · ${esc(input.ctx.company.email)}`;
  const headers: Record<string, string> = {};
  let footer: string;

  if (input.purpose === "MARKETING") {
    if (!input.unsubscribe) throw new Error("Tin marketing bắt buộc có link huỷ đăng ký");
    // Email tự chọn luôn mang nhãn kể cả khi quản trị viên để trống ô nhãn (thư chiến dịch giữ cách cũ)
    const prefix = input.ctx.marketingPrefix.trim() || (input.optIn ? "[QC]" : "");
    if (prefix && !subject.startsWith(prefix)) subject = `${prefix} ${subject}`;
    const manage = input.manageUrl ?? `${input.ctx.site.url.replace(/\/+$/, "")}/app/thong-bao`;
    const link = (href: string, label: string) => `<a href="${esc(href)}" style="color:#b4232f;">${esc(label)}</a>`;
    if (input.optIn) {
      // Thông tin người gửi (tên, địa chỉ, điện thoại, email, trang web) đứng TRƯỚC phần từ chối; có cả đường từ chối
      // riêng mục này lẫn từ chối mọi email giới thiệu
      const sender = [
        input.ctx.company.name,
        input.ctx.company.address,
        ...(input.ctx.company.phone ? [input.ctx.company.phone] : []),
        input.ctx.company.email,
        input.ctx.site.url,
      ]
        .map(esc)
        .join(" · ");
      const allOff = input.optIn.allOffUrl
        ? ` · ${link(input.optIn.allOffUrl, `Từ chối mọi email giới thiệu từ ${input.ctx.site.name}`)}`
        : "";
      footer = `${sender}<br>${esc(input.optIn.reason)} ${link(input.unsubscribe.page, input.optIn.offLabel)} · ${link(
        manage,
        input.optIn.manageLabel,
      )}${allOff}`;
    } else {
      footer = `Bạn nhận email này vì đã đồng ý nhận tin từ ${esc(input.ctx.site.name)}. ${link(
        input.unsubscribe.page,
        "Huỷ đăng ký",
      )} · ${link(manage, "Quản lý thông báo")}<br>${company}`;
    }
    headers["List-Unsubscribe"] = `<${input.unsubscribe.oneClick}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  } else {
    footer = `Đây là email giao dịch tự động từ ${esc(input.ctx.site.name)}, gửi vì liên quan tới tài khoản của bạn.<br>${company}`;
  }
  const html = layout(body, footer, input.ctx);
  return { subject, html, text: htmlToText(html), headers };
}

/** Tách tên gọi (từ cuối) từ họ tên tiếng Việt. */
export function firstNameOf(fullName: string | null | undefined): string {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : "";
}

/** Dựng template_data ZNS từ mapping { tham số Zalo: khoá biến hệ thống | "=giá trị cố định" }. */
export function buildZnsData(
  mapping: Record<string, string>,
  vars: Record<string, string>,
  params: Array<{ name: string; maxLength?: number }> = [],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [param, source] of Object.entries(mapping)) {
    if (!source) continue;
    let value = source.startsWith("=") ? source.slice(1) : (vars[source] ?? "");
    const max = params.find((p) => p.name === param)?.maxLength;
    if (max && value.length > max) value = value.slice(0, max);
    out[param] = value;
  }
  return out;
}
