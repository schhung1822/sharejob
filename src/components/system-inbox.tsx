import type { Audience } from "@prisma/client";
import { SystemInboxButton } from "@/components/system-inbox-button";
import { noticePreview } from "@/lib/notice";
import { supportContacts } from "@/lib/support-links";
import { activeAnnouncements } from "@/server/content/announcements";
import { getSetting } from "@/server/settings";

/** Đủ cho một hộp thư; thanh chạy trên đầu khu thành viên chỉ lấy 5 thông báo mới nhất. */
const INBOX_LIMIT = 30;

/**
 * Trung tâm thông báo: thông báo đang hiệu lực của đúng đối tượng (soạn ở Admin › Nội dung) và nút liên hệ hỗ trợ.
 * Danh sách chỉ hiện tiêu đề + tóm tắt; nội dung đầy đủ đi kèm để mở ngay khi người xem bấm vào (không gọi thêm máy chủ).
 */
export async function SystemInbox({ audience, className }: { audience: Audience; className?: string }) {
  // Đọc lỗi thì hộp thư trống, không làm hỏng cả trang
  const [rows, site, company] = await Promise.all([
    activeAnnouncements(audience, INBOX_LIMIT).catch(() => []),
    getSetting("site"),
    getSetting("company"),
  ]);
  const notices = rows.map((n) => ({ ...n, preview: noticePreview(n.content) }));
  return <SystemInboxButton notices={notices} contacts={supportContacts(site, company)} className={className} />;
}
