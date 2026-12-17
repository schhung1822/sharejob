import "server-only";
import { hasDatabase } from "@/lib/runtime";
import { getViewer } from "@/server/auth/session";
import { listSavedIds } from "./repo";

export type SavedJobsState = { enabled: boolean; signedIn: boolean; ids: string[] };

/**
 * Trạng thái nút Lưu việc cho trang công khai.
 * - Chưa có cơ sở dữ liệu: không hiện nút (không có dòng nào để lưu).
 * - Khách (hoặc chưa hoàn tất đăng ký): hiện nút, bấm thì dẫn tới đăng nhập.
 * - Đã đăng nhập: chỉ ứng viên hoặc tài khoản chưa chọn vai trò mới thấy nút (doanh nghiệp, cộng tác viên không lưu việc).
 */
export async function loadSavedJobsState(authState: { state: string }): Promise<SavedJobsState> {
  if (!hasDatabase()) return { enabled: false, signedIn: false, ids: [] };
  if (authState.state !== "user") return { enabled: true, signedIn: false, ids: [] };
  const viewer = await getViewer();
  if (!viewer) return { enabled: true, signedIn: false, ids: [] };
  if (viewer.roles.length > 0 && !viewer.roles.includes("CANDIDATE"))
    return { enabled: false, signedIn: true, ids: [] };
  return { enabled: true, signedIn: true, ids: await listSavedIds(viewer.id) };
}
