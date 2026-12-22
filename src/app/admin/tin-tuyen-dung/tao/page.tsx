import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page";
import { PLAN_IDS } from "@/lib/collaborator";
import { db } from "@/lib/db";
import { buildFeeSchedule } from "@/lib/fee-schedule";
import { EMPTY_POSTING_FORM } from "@/lib/job-posting";
import { jobLogoUrl } from "@/lib/job-logo";
import { RECRUIT_MIN_DOC_VERSION } from "@/lib/recruiting";
import { can } from "@/server/auth/rbac";
import { requireAdmin } from "@/server/auth/session";
import { readContact } from "@/server/employer/repo";
import { loadHiringGate } from "@/server/jobapply/hiring";
import { getJobCatalog } from "@/server/jobboard";
import { loadLevelThresholds } from "@/server/jobposting/level-checks";
import { postingToForm } from "@/server/jobposting/map";
import { loadRecruitingGate } from "@/server/recruiting/gate";
import { getSetting } from "@/server/settings";
import { canDraftFromLink, canDraftJobContent } from "@/server/jobposting/draft-availability";
import { OnBehalfForm, type BehalfState } from "./on-behalf-form";

export const metadata = { title: "Tạo tin tuyển hộ" };
export const dynamic = "force-dynamic";

const EMPTY_BEHALF: BehalfState = {
  mode: "account",
  accountEmail: "",
  contactName: "",
  contactTitle: "",
  contactEmail: "",
  contactPhone: "",
  contactConsent: false,
  consentRef: "",
  identityChecked: false,
  method: "PHONE_CALL",
  agreedBy: "",
  plan: "pro",
  feeMillion: "",
};

/** Quản trị viên đăng tin theo đề nghị của doanh nghiệp; `?sua=<id>` sửa tin của doanh nghiệp chưa có tài khoản. */
export default async function OnBehalfPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const admin = await requireAdmin("jobs.moderate");
  if (!can(admin.admin.role, "referrals.manage")) redirect("/admin/khong-co-quyen");
  const canReceive = can(admin.admin.role, "applications.handle");
  const editId = (await searchParams).sua;
  if (editId && !canReceive) redirect("/admin/khong-co-quyen");

  const gate = await loadRecruitingGate();
  const header = (
    <PageHeader
      title={editId ? "Sửa và đăng lại tin tuyển hộ" : "Tạo tin tuyển hộ"}
      description="Đăng tin theo đề nghị của doanh nghiệp. Chỉ tạo khi họ đã yêu cầu."
    />
  );
  if (!gate.onBehalfOpen)
    return (
      <>
        {header}
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          {gate.docsReady
            ? "Chức năng đang tắt. Bật ở Cài đặt, mục Tuyển hộ."
            : `Cần công bố Điều khoản và Chính sách bảo mật từ bản ${RECRUIT_MIN_DOC_VERSION} ở mục Chính sách.`}
        </p>
      </>
    );

  const posting = editId
    ? await db.jobPosting.findFirst({
        where: { id: editId, employer: { managed: true } },
        include: {
          employer: {
            select: {
              slug: true,
              name: true,
              taxCode: true,
              legalName: true,
              verifiedAt: true,
              businessType: true,
              managed: true,
              verifyMethod: true,
              contactEnc: true,
            },
          },
          referralJob: { select: { plan: true, feeVnd: true, agreedBy: true } },
        },
      })
    : null;
  if (editId && !posting) notFound();

  const [catalog, cfg, partner, hiring, thresholds] = await Promise.all([
    getJobCatalog(),
    getSetting("jobs"),
    getSetting("partner"),
    loadHiringGate(),
    loadLevelThresholds(),
  ]);

  const contact = posting ? readContact(posting.employer.contactEnc) : null;
  const behalf: BehalfState = posting
    ? {
        ...EMPTY_BEHALF,
        mode: "external",
        contactName: contact?.name ?? "",
        contactTitle: contact?.title ?? "",
        contactEmail: contact?.email ?? "",
        contactPhone: contact?.phone ?? "",
        consentRef: contact?.consent?.ref ?? "",
        method: posting.employer.verifyMethod === "EMAIL_DOMAIN" ? "EMAIL_DOMAIN" : "PHONE_CALL",
        agreedBy: posting.referralJob?.agreedBy ?? "",
        plan: posting.referralJob?.plan ?? "pro",
        feeMillion: posting.referralJob ? String(posting.referralJob.feeVnd / 1_000_000) : "",
      }
    : { ...EMPTY_BEHALF, mode: "account" };

  return (
    <>
      {header}
      <OnBehalfForm
        initial={posting ? postingToForm(posting) : EMPTY_POSTING_FORM}
        initialBehalf={behalf}
        postingId={posting?.id}
        currentLogo={posting?.logoAt ? jobLogoUrl(posting.slug, posting.logoAt) : null}
        fields={catalog.fields}
        provinces={catalog.provinces}
        postingDays={cfg.postingDays}
        screeningMax={hiring.screeningMax}
        thresholds={thresholds}
        aiDraft={await canDraftJobContent()}
        aiDraftLink={await canDraftFromLink()}
        descriptionMin={cfg.descriptionMinChars}
        canReceive={canReceive}
        plans={buildFeeSchedule(partner)
          .filter((p) => (PLAN_IDS as readonly string[]).includes(p.id))
          .map((p) => ({ id: p.id, name: p.name }))}
        partner={partner}
      />
    </>
  );
}
