import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page";
import { employerCommitmentText } from "@/lib/employer-verify";
import { requireUser } from "@/server/auth/session";
import { loadEmployerDocs } from "@/server/employer/docs";
import { loadHouseholdFormGate } from "@/server/identity/gate";
import { listOwnEmployerCards, MAX_EMPLOYERS_PER_OWNER } from "@/server/employer/repo";
import { getJobCatalog } from "@/server/jobboard";
import { hashContent } from "@/server/legal";
import { EMPTY_EMPLOYER_VALUES, EmployerForm } from "../employer-form";
import { EmployerClosedNotice } from "../status-banner";

export const metadata = { title: "Thêm doanh nghiệp" };
export const dynamic = "force-dynamic";

export default async function NewEmployerPage() {
  const viewer = await requireUser();
  const [docs, cards, catalog, household] = await Promise.all([
    loadEmployerDocs(),
    listOwnEmployerCards(viewer.id),
    getJobCatalog(),
    loadHouseholdFormGate(),
  ]);
  if (cards.length >= MAX_EMPLOYERS_PER_OWNER) redirect("/app/doanh-nghiep/xac-minh");
  return (
    <>
      <PageHeader
        title="Thêm doanh nghiệp"
        description={
          docs.ok
            ? "Lưu nháp bất cứ lúc nào, gửi xác minh khi đã điền đủ thông tin và tích cả bốn cam kết."
            : "Xác minh doanh nghiệp chưa mở."
        }
      />
      {docs.ok ? (
        <EmployerForm
          initial={EMPTY_EMPLOYER_VALUES}
          status="DRAFT"
          postings={0}
          fields={catalog.fields}
          provinces={catalog.provinces.filter((p) => !p.isRemote)}
          commitHash={hashContent(employerCommitmentText())}
          household={household}
        />
      ) : (
        <EmployerClosedNotice />
      )}
    </>
  );
}
