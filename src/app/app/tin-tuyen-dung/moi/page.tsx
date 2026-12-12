import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page";
import { ClearResume } from "@/components/clear-resume";
import { EMPTY_POSTING_FORM } from "@/lib/job-posting";
import { requireUser } from "@/server/auth/session";
import { getJobCatalog } from "@/server/jobboard";
import { getSetting } from "@/server/settings";
import { PostingForm } from "../posting-form";

export const metadata = { title: "Đăng tin tuyển dụng" };

export default async function NewPostingPage() {
  await requireUser();
  const [catalog, cfg] = await Promise.all([getJobCatalog(), getSetting("jobs")]);
  if (!cfg.postingEnabled) redirect("/app/tin-tuyen-dung");
  return (
    <>
      <ClearResume />
      <PageHeader title="Đăng tin tuyển dụng" description="Miễn phí. Điền xong khoảng 3 phút." />
      <PostingForm
        initial={EMPTY_POSTING_FORM}
        fields={catalog.fields}
        provinces={catalog.provinces}
        postingDays={cfg.postingDays}
        applicationsEnabled={cfg.applicationsEnabled}
      />
    </>
  );
}
