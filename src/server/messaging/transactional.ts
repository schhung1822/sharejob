import "server-only";

/**
 * Gửi tin GIAO DỊCH (không cần đồng ý marketing) theo mẫu hệ thống có `key`.
 * Mẫu được quản lý trong Admin › Mẫu tin (MessageTemplate.key).
 * Biến: {{name}}, {{link}}, {{cvTitle}}, {{requestType}}, {{dueDate}}, {{jobTitle}}, {{company}}, {{deadline}}, {{reason}}...
 * Không bao giờ ném lỗi ra ngoài - lỗi gửi được ghi vào MessageLog.
 */
export type TransactionalKey =
  | "cv_ready"
  | "job_approved"
  | "job_rejected"
  | "job_expiring"
  | "employer_verified"
  | "employer_needs_info"
  | "employer_rejected"
  | "company_page_approved"
  | "company_page_rejected"
  | "application_received"
  | "application_status"
  | "application_withdrawn"
  | "application_pending"
  | "application_overdue"
  | "application_not_forwarded"
  | "headhunt_review"
  | "interview_reminder"
  | "recruit_update"
  | "recruit_request"
  | "collaborator_update"
  | "withdrawal_update"
  | "withdrawal_request"
  | "payee_changed"
  | "dsr_received"
  | "dsr_completed"
  | "account_deleted"
  | "policy_update"
  | "admin_invite"
  | "inactive_warning";

export async function sendTransactional(
  userId: string,
  key: TransactionalKey,
  vars: Record<string, string> = {},
  opts: { toEmail?: string } = {},
): Promise<void> {
  try {
    const m = await import("./send");
    await m.queueTransactional(userId, key, vars, opts);
  } catch (e) {
    console.error(`[messaging] không gửi được tin ${key}:`, e instanceof Error ? e.message : e);
  }
}
