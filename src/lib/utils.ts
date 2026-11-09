import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Lỗi điều hướng nội bộ của Next (redirect(), notFound(), forbidden()...): digest bắt đầu bằng "NEXT_".
 * Phải ném tiếp - cả ở server (runAction) lẫn client (gọi server action có redirect → promise bị reject
 * bằng lỗi này để router điều hướng); nuốt nó thì trang không chuyển và hiện toast lỗi giả.
 */
export function isNextNavigationError(e: unknown): boolean {
  return Boolean(
    e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_"),
  );
}

/** Bỏ dấu tiếng Việt (kể cả đ/Đ) và chuyển chữ thường. Không cắt khoảng trắng. */
export function foldVi(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

/** Slug không dấu: "Kỹ sư phần mềm" → "ky-su-phan-mem". Cắt `maxLen` ký tự, không để "-" ở đầu/cuối. */
export function slugify(s: string, maxLen = 60): string {
  return foldVi(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen)
    .replace(/-+$/g, "");
}

/**
 * Tóm tắt lỗi để ghi log: tên/mã lỗi + dòng ĐẦU TIÊN có nội dung (cắt ngắn). Message lỗi Prisma liệt kê
 * nguyên tham số truy vấn (có thể chứa PII) ở các dòng sau - không in toàn bộ.
 */
export function errorSummary(e: unknown, max = 200): string {
  if (!(e instanceof Error)) return typeof e;
  const code = "code" in e && typeof e.code === "string" ? ` ${e.code}` : "";
  const line = e.message
    .split("\n")
    .map((l) => l.trim())
    .find(Boolean);
  return `${e.name}${code}${line ? `: ${line.slice(0, max)}` : ""}`;
}
