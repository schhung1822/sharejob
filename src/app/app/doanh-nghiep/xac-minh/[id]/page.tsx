import { notFound } from "next/navigation";
import { ClearResume } from "@/components/clear-resume";
import { PageHeader } from "@/components/page";
import { employerCommitmentText } from "@/lib/employer-verify";
import { requireUser } from "@/server/auth/session";
import { loadEmployerDocs } from "@/server/employer/docs";
import { getOwnEmployerForm } from "@/server/employer/repo";
import { getJobCatalog } from "@/server/jobboard";
import { hashContent } from "@/server/legal";
import { EmployerForm } from "../employer-form";
import { EmployerClosedNotice, EmployerStatusBanner } from "../status-banner";

export const metadata = { title: "Hồ sơ doanh nghiệp" };
export const dynamic = "force-dynamic";

export default async function EmployerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireUser();
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/.test(id)) notFound();
  const [employer, docs, catalog] = await Promise.all([
    getOwnEmployerForm(viewer.id, id),
    loadEmployerDocs(),
    getJobCatalog(),
  ]);
  if (!employer) notFound();
  return (
    <>
      <ClearResume />
      <PageHeader
        title={employer.values.companyName}
        description="Cập nhật hồ sơ rồi gửi xác minh, hồ sơ này không hiển thị công khai."
      />
      <EmployerStatusBanner status={employer.status} note={employer.verifyNote} />
      {docs.ok ? (
        <EmployerForm
          initial={employer.values}
          id={employer.id}
          status={employer.status}
          postings={employer.postings}
          fields={catalog.fields}
          provinces={catalog.provinces.filter((p) => !p.isRemote)}
          commitHash={hashContent(employerCommitmentText())}
        />
      ) : (
        <EmployerClosedNotice />
      )}
    </>
  );
}
