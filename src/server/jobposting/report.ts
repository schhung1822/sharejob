"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { clientIp } from "@/lib/client-ip";
import { hmac } from "@/lib/crypto";
import {
  JOB_REPORT_DETAIL_MAX,
  JOB_REPORT_LIMITS,
  JOB_REPORT_REASONS,
  checkReportDetails,
  cleanReportDetails,
  reportEmailHtml,
  reportEmailSubject,
  reportEmailText,
  type JobReportReason,
} from "@/lib/job-report";
import { hasDatabase } from "@/lib/runtime";
import { jobsAreSample, getJobBySlug } from "@/server/jobboard";
import { appBaseUrl } from "@/server/mcp/url";
import { sendEmail } from "@/server/messaging/email";
import { hitRateLimit, refundRateLimit } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";

/**
 * Báo cáo tin tuyển dụng vi phạm: ai cũng gửi được (không cần đăng nhập), máy chủ gửi email tới hộp thư hỗ trợ
 * (Admin › Cài đặt › `supportEmail`) qua kênh email đã cấu hình. KHÔNG lưu báo cáo, KHÔNG thu thông tin người gửi;
 * chỉ có bộ đếm theo IP đã băm (tự xoá sau tối đa 2 ngày) và bộ đếm theo tin / toàn hệ thống để chống gửi hàng loạt.
 * Tiêu đề và công ty lấy từ tin trong cơ sở dữ liệu, không tin trình duyệt.
 */

const REASONS = JOB_REPORT_REASONS.map((r) => r.value) as [JobReportReason, ...JobReportReason[]];

const schema = z.object({
  slug: z.string().trim().min(1).max(200),
  reason: z.enum(REASONS, { message: "Bạn chọn một lý do nhé." }),
  details: z.string().max(JOB_REPORT_DETAIL_MAX).default(""),
});

const FAILED = "Chưa gửi được báo cáo. Bạn thử lại sau, hoặc gửi bằng email của bạn.";

export async function reportJobAction(input: unknown) {
  return runAction(async () => {
    const value = schema.parse(input);
    const detailError = checkReportDetails(value.details);
    if (detailError) throw new ActionError(detailError, { details: detailError });

    // Cần cơ sở dữ liệu cho kênh email: chế độ xem giao diện (không DB) không gửi được, người dùng dùng đường lui mailto.
    if (!hasDatabase()) throw new ActionError(FAILED);
    const to = (await getSetting("site")).supportEmail.trim();
    if (!to) throw new ActionError(FAILED);

    // Tin minh hoạ không phải tin thật: không có ai để báo cáo.
    const job = (await jobsAreSample()) ? null : await getJobBySlug(value.slug);
    if (!job) throw new ActionError("Không tìm thấy tin này. Có thể tin đã được gỡ.");

    const ip = clientIp(await headers());
    // Không đọc được IP (thường do sai cấu hình proxy): mọi người dùng chung một bộ đếm "unknown", cần báo để sửa cấu hình.
    if (!ip)
      console.warn(
        "[job-report] không đọc được địa chỉ IP, kiểm tra cấu hình proxy (TRUST_CF_HEADERS, X-Forwarded-For)",
      );
    const ipKey = `job-report:ip:${ip ? hmac(`ip:${ip}`).slice(0, 32) : "unknown"}`;
    const jobKey = `job-report:job:${job.slug}`;
    const allKey = "job-report:all";
    const tooMany = new ActionError("Bạn đã gửi nhiều báo cáo hôm nay. Bạn quay lại vào ngày mai nhé.");
    const limits = [
      { key: ipKey, limit: JOB_REPORT_LIMITS.perIpPerDay },
      { key: jobKey, limit: JOB_REPORT_LIMITS.perJobPerDay },
      { key: allKey, limit: JOB_REPORT_LIMITS.perDay },
    ];
    const taken: string[] = [];
    for (const l of limits) {
      const r = await hitRateLimit(l.key, "day", l.limit, { refundOnReject: true });
      if (!r.ok) {
        for (const k of taken) await refundRateLimit(k, "day");
        throw l.key === ipKey ? tooMany : new ActionError("Tin này đang nhận nhiều báo cáo. Bạn thử lại sau nhé.");
      }
      taken.push(l.key);
    }

    try {
      const base = await appBaseUrl();
      const mail = {
        slug: job.slug,
        title: job.title,
        company: job.company.name,
        url: `${base}/viec-lam/${job.slug}`,
        adminUrl: `${base}/admin/tin-tuyen-dung`,
        reason: value.reason,
        details: cleanReportDetails(value.details),
      };
      await sendEmail({
        to,
        subject: reportEmailSubject(mail.title, mail.reason),
        text: reportEmailText(mail),
        html: reportEmailHtml(mail),
      });
    } catch (e) {
      // Gửi lỗi thì trả lại lượt để người dùng thử lại; chỉ log mã lỗi, không log nội dung báo cáo.
      for (const k of taken) await refundRateLimit(k, "day");
      console.error("[job-report] gửi email lỗi:", e instanceof Error ? e.name : "unknown");
      throw new ActionError(FAILED);
    }
  }, "Đã gửi báo cáo. Cảm ơn bạn, chúng tôi sẽ xem xét sớm.");
}
