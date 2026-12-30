import Link from "next/link";
import { ErrorState } from "@/components/page";
import { resumeHref } from "@/lib/resume-path";
import { ALERT_PATH } from "@/server/collaborator/job-alert";
import { verifyAlertOffToken } from "@/server/collaborator/job-alert-off";
import { AlertOffForm } from "./off-form";

export const metadata = { title: "Tắt email báo việc mới", robots: { index: false } };
export const dynamic = "force-dynamic";

/**
 * Trang tắt email báo việc mở từ link trong email, không cần đăng nhập. Trang chỉ kiểm tra chữ ký của link và KHÔNG đọc
 * dữ liệu tài khoản (không cho biết email đang bật hay tắt); mở trang chưa đổi gì, phải bấm nút mới tắt.
 */
export default async function AlertOffPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const valid = verifyAlertOffToken(t) !== null;
  const manage = resumeHref(ALERT_PATH);
  return (
    <div className="flex justify-center px-4 pt-10 md:pt-16">
      <section
        className="glass flex w-full max-w-lg flex-col gap-5 rounded-[2rem] p-6 md:p-8"
        aria-labelledby="alert-off-title"
      >
        <div className="flex flex-col gap-1.5">
          <h1 id="alert-off-title" className="text-2xl font-semibold tracking-tight">
            Tắt email báo việc mới
          </h1>
          <p className="text-sm text-muted-foreground">
            Bạn sẽ không nhận email báo việc mới của khu Cộng tác viên nữa. Tiêu chí theo dõi vẫn được giữ, bạn vẫn xem
            việc khớp trong tài khoản. Các loại tin khác không đổi.
          </p>
        </div>
        {valid ? (
          <AlertOffForm token={t as string} manageHref={manage} />
        ) : (
          <ErrorState
            title="Liên kết không hợp lệ"
            description="Liên kết có thể đã bị cắt. Bạn đăng nhập rồi tắt email ở mục Theo dõi việc nhé."
            action={
              <Link href={manage} className="text-sm font-semibold text-primary">
                Mở Theo dõi việc
              </Link>
            }
          />
        )}
      </section>
    </div>
  );
}
