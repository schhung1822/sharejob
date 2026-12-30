import type { NextRequest } from "next/server";
import { hasDatabase } from "@/lib/runtime";
import { readAvatar } from "@/server/account/avatar";
import { getAuthState } from "@/server/auth/session";

export const dynamic = "force-dynamic";

function notFound(): Response {
  return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
}

/**
 * Ảnh đại diện người dùng tự tải lên. KHÔNG nhận mã người dùng: chỉ trả ảnh của chính người đang đăng nhập, người khác
 * (kể cả quản trị viên) không có đường nào để xem. Bộ nhớ đệm chỉ ở trình duyệt của người đó (`private`).
 */
export async function GET(req: NextRequest): Promise<Response> {
  if (!hasDatabase()) return notFound();
  const st = await getAuthState();
  if (st.state !== "user") return notFound();
  const avatar = await readAvatar(st.userId);
  if (!avatar) return notFound();
  // ?v= khớp ảnh hiện tại mới cho giữ lâu; địa chỉ cũ (trang mở từ trước khi đổi ảnh) không giữ
  const fresh = req.nextUrl.searchParams.get("v") === String(avatar.at.getTime());
  return new Response(new Uint8Array(avatar.data), {
    headers: {
      "content-type": "image/webp",
      "content-length": String(avatar.data.length),
      "cache-control": fresh ? "private, max-age=604800, immutable" : "private, no-cache",
      // Máy dùng chung: người đăng nhập sau (cookie khác) không được nhận ảnh còn trong bộ nhớ đệm của người trước
      vary: "Cookie",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'",
      "cross-origin-resource-policy": "same-origin",
    },
  });
}
