import type { Metadata } from "next";
import { NotFoundView } from "@/components/not-found-view";

export const metadata: Metadata = { title: "Không tìm thấy trang" };

/** 404 của khu công khai - thường gặp nhất là tin tuyển dụng đã hết hạn hoặc đã gỡ. */
export default function PublicNotFound() {
  return <NotFoundView />;
}
