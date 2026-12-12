import type { Metadata } from "next";
import { NotFoundView } from "@/components/not-found-view";

export const metadata: Metadata = { title: "Không tìm thấy trang" };

/** 404 chung cho đường dẫn không thuộc khu nào (không có thanh đầu trang của khu công khai). */
export default function NotFound() {
  return (
    <main className="min-h-svh">
      <NotFoundView standalone />
    </main>
  );
}
