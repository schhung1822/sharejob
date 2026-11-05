import Link from "next/link";
import { LockIcon } from "@hugeicons/core-free-icons";
import { EmptyState } from "@/components/page";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Không có quyền" };

export default function NoPermissionPage() {
  return (
    <div className="rounded-2xl border bg-card">
      <EmptyState
        icon={LockIcon}
        title="Bạn không có quyền xem trang này"
        description="Liên hệ chủ sở hữu hệ thống nếu bạn cần được cấp quyền."
        action={
          <Button asChild variant="brand" size="lg">
            <Link href="/admin">Về trang tổng quan</Link>
          </Button>
        }
      />
    </div>
  );
}
