import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page";
import { ClearResume } from "@/components/clear-resume";
import { EMPTY_POSTING_FORM } from "@/lib/job-posting";
import { requireUser } from "@/server/auth/session";
import { loadIdentityGate } from "@/server/identity/gate";
import { getJobCatalog } from "@/server/jobboard";
import { getSetting } from "@/server/settings";
import { PostingForm } from "../posting-form";

export const metadata = { title: "Đăng tin tuyển dụng" };

export default async function NewPostingPage() {
  await requireUser();
  const [catalog, cfg, household] = await Promise.all([
    getJobCatalog(),
    getSetting("jobs"),
    loadIdentityGate("household"),
  ]);
  if (!cfg.postingEnabled) redirect("/app/tin-tuyen-dung");
  return (
    <>
      <ClearResume />
      <PageHeader
        title="Đăng tin tuyển dụng"
        description="Miễn phí. Cần mã số thuế và tên pháp lý của doanh nghiệp để xác minh."
      />
      {cfg.requireVerifiedEmployer ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Tin được duyệt sau khi doanh nghiệp của bạn được xác minh. Bạn gửi hồ sơ xác minh trước hoặc sau khi đăng tin
          đều được.{" "}
          <Link href="/app/doanh-nghiep/xac-minh" className="font-medium text-primary underline underline-offset-4">
            Xác minh doanh nghiệp
          </Link>
        </p>
      ) : null}
      <PostingForm
        initial={EMPTY_POSTING_FORM}
        fields={catalog.fields}
        provinces={catalog.provinces}
        postingDays={cfg.postingDays}
        householdOpen={household.open}
      />
    </>
  );
}
