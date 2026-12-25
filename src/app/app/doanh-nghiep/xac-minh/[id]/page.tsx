import Link from "next/link";
import { notFound } from "next/navigation";
import { ClearResume } from "@/components/clear-resume";
import { PageHeader } from "@/components/page";
import { employerCommitmentText } from "@/lib/employer-verify";
import { requireUser } from "@/server/auth/session";
import { loadEmployerDocs } from "@/server/employer/docs";
import { loadHouseholdFormGate } from "@/server/identity/gate";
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
  const [employer, docs, catalog, household] = await Promise.all([
    getOwnEmployerForm(viewer.id, id),
    loadEmployerDocs(),
    getJobCatalog(),
    loadHouseholdFormGate(),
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
      <p className="px-1 text-sm text-muted-foreground">
        Muốn giới thiệu công ty, văn hoá và phúc lợi với ứng viên?{" "}
        <Link
          href={`/app/doanh-nghiep/trang-cong-ty/${employer.id}`}
          className="font-medium text-primary underline underline-offset-4"
        >
          Soạn trang công ty
        </Link>
      </p>
      {docs.ok ? (
        <EmployerForm
          initial={employer.values}
          id={employer.id}
          status={employer.status}
          postings={employer.postings}
          fields={catalog.fields}
          provinces={catalog.provinces.filter((p) => !p.isRemote)}
          commitHash={hashContent(employerCommitmentText())}
          household={household}
          idStored={employer.idStored}
          idChecked={employer.idChecked}
          idHeld={employer.idHeld}
        />
      ) : (
        <EmployerClosedNotice />
      )}
    </>
  );
}
