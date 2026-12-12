import { notFound } from "next/navigation";

/**
 * Bắt mọi đường dẫn không khớp trang nào rồi trả 404 ngay. Nhờ nằm trong khu công khai nên trang 404 hiện
 * trong đúng khung chung (thanh đầu trang + chân trang), thay vì trang 404 gốc không có khung.
 */
export default function UnknownPath(): never {
  notFound();
}
