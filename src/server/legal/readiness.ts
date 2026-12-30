import "server-only";
import type { LegalType } from "@prisma/client";
import { COLLABORATOR_MIN_DOC_VERSION } from "@/lib/account-role";
import { REFERRAL_MIN_COOKIE_VERSION, REFERRAL_MIN_DOC_VERSION } from "@/lib/collaborator";
import {
  JOB_ALERT_MIN_MARKETING_VERSION,
  JOB_ALERT_MIN_PRIVACY_VERSION,
  JOB_ALERT_MIN_TERMS_VERSION,
} from "@/lib/job-alert";
import { COMPANY_PAGE_MIN_PRIVACY_VERSION, COMPANY_PAGE_MIN_TERMS_VERSION } from "@/lib/company-page";
import { EMPLOYER_MIN_DOC_VERSION } from "@/lib/employer-verify";
import { HEADHUNT_MIN_COOKIE_VERSION, HEADHUNT_MIN_PRIVACY_VERSION, HEADHUNT_MIN_TERMS_VERSION } from "@/lib/headhunt";
import { BADGE_MIN_PRIVACY_VERSION, BADGE_MIN_TERMS_VERSION, HIRING_MIN_DOC_VERSION } from "@/lib/hiring";
import { IDENTITY_MIN_DOC_VERSION } from "@/lib/identity-id";
import { APPLICATION_MIN_DOC_VERSION, UPLOAD_MIN_DOC_VERSION, compareSemver } from "@/lib/job-application";
import { BRIEF_MIN_DOC_VERSIONS } from "@/lib/job-brief";
import { DRAFT_LINK_MIN_DOC_VERSION, DRAFT_MIN_DOC_VERSION } from "@/lib/job-draft";
import { PARTNER_REPORT_MIN_PRIVACY_VERSION } from "@/lib/partners";
import { PAYOUT_MIN_PRIVACY_VERSION, PAYOUT_MIN_TERMS_VERSION } from "@/lib/payout";
import { PHONE_VERIFY_MIN_DOC_VERSION } from "@/lib/phone-verify";
import { RECRUIT_MIN_DOC_VERSION } from "@/lib/recruiting";
import { ORDER_MIN_PRIVACY_VERSION } from "@/lib/service-order";
import { SURVEY_MIN_DOC_VERSION } from "@/lib/survey";
import { AVATAR_MIN_PRIVACY_VERSION, AVATAR_MIN_TERMS_VERSION } from "@/lib/avatar";
import { TALENT_POOL_MIN_PRIVACY_VERSION, TALENT_POOL_MIN_TERMS_VERSION } from "@/lib/talent-pool";
import { CV_IMPORT_MIN_PRIVACY_VERSION, CV_IMPORT_MIN_TERMS_VERSION } from "@/lib/cv-import";
import { OVERDUE_MIN_DOC_VERSION } from "@/server/jobapply/overdue";
import { getPublishedDoc } from "@/server/legal";
import { getSetting, type Settings } from "@/server/settings";
import { getTrackingConfig } from "@/server/tracking/config";
import { JOB_EVENTS_MIN_COOKIE_VERSION, JOB_EVENTS_MIN_PRIVACY_VERSION } from "@/server/tracking/events";
import { activeTrackingIds } from "@/lib/tracking-ids";

/**
 * Nhiều tính năng tự đóng khi văn bản pháp lý đang công bố còn cũ hơn bản nói về tính năng đó (xem các `*_MIN_*_VERSION`).
 * Máy chủ cài mới công bố mọi văn bản ở bản 1.0.0 nên phần lớn bị đóng mà không có lời báo nào; file này gom lại để trang
 * Tổng quan nói rõ cái gì đang đóng và cần công bố bản nào. CHỈ ĐỌC: không tự công bố, không nới cổng nào.
 *
 * Thêm một mốc phiên bản mới ở đâu thì thêm vào `featureRequirements` (`tests/unit/legal-readiness.test.ts` canh).
 */

type Needs = Partial<Record<LegalType, string>>;

export type FeatureRequirement = {
  label: string;
  /** false = quản trị viên đang tắt tính năng này nên không nhắc */
  on: boolean;
  needs: Needs;
};

export type ReadinessSwitches = {
  jobs: Pick<
    Settings<"jobs">,
    | "cvUploadEnabled"
    | "companyPageEnabled"
    | "aiDraftEnabled"
    | "aiDraftLinkEnabled"
    | "staffEscalateHours"
    | "responseBadgeEnabled"
  >;
  cvReview: Pick<Settings<"cvReview">, "enabled" | "fileUploadEnabled">;
  accountVerification: Pick<Settings<"accountVerification">, "phoneEnabled">;
  identity: Pick<Settings<"identity">, "householdEnabled" | "collaboratorEnabled">;
  collaborator: Pick<Settings<"collaborator">, "enabled" | "jobAlertEnabled" | "jobAlertEmailEnabled">;
  headhunt: Pick<Settings<"headhunt">, "enabled">;
  payout: Pick<Settings<"payout">, "enabled">;
  recruiting: Pick<Settings<"recruiting">, "requestEnabled" | "onBehalfEnabled" | "orderEnabled">;
  partners: Pick<Settings<"partners">, "reportEnabled">;
  talentPool: Pick<Settings<"talentPool">, "enabled">;
  cvImport: Pick<Settings<"cvImport">, "enabled" | "classifyEnabled">;
  /** Có ít nhất một công cụ đo lường bên thứ ba đang được gắn */
  tracking: boolean;
};

const both = (version: string): Needs => ({ TERMS: version, PRIVACY: version });

/** Theo thứ tự ảnh hưởng: việc chính của trang (nộp hồ sơ, duyệt tin) đứng đầu. */
export function featureRequirements(s: ReadinessSwitches): FeatureRequirement[] {
  return [
    { label: "Ứng viên nộp hồ sơ ứng tuyển", on: true, needs: both(APPLICATION_MIN_DOC_VERSION) },
    {
      label: "Xác minh doanh nghiệp (chưa mở thì không duyệt được tin)",
      on: true,
      needs: both(EMPLOYER_MIN_DOC_VERSION),
    },
    {
      label: "Nộp và chấm CV bằng tệp",
      on: s.jobs.cvUploadEnabled || (s.cvReview.enabled && s.cvReview.fileUploadEnabled),
      needs: both(UPLOAD_MIN_DOC_VERSION),
    },
    { label: "Câu hỏi sàng lọc, lý do từ chối, đề nghị làm việc", on: true, needs: both(HIRING_MIN_DOC_VERSION) },
    {
      label: "Nhãn thời gian phản hồi của nhà tuyển dụng",
      on: s.jobs.responseBadgeEnabled,
      needs: { TERMS: BADGE_MIN_TERMS_VERSION, PRIVACY: BADGE_MIN_PRIVACY_VERSION },
    },
    {
      label: "Kho ứng viên",
      on: s.talentPool.enabled,
      needs: { TERMS: TALENT_POOL_MIN_TERMS_VERSION, PRIVACY: TALENT_POOL_MIN_PRIVACY_VERSION },
    },
    {
      label: "Điền hồ sơ từ tệp CV và phân loại hồ sơ",
      on: s.cvImport.enabled || s.cvImport.classifyEnabled,
      needs: { TERMS: CV_IMPORT_MIN_TERMS_VERSION, PRIVACY: CV_IMPORT_MIN_PRIVACY_VERSION },
    },
    { label: "Khảo sát sau đăng ký", on: true, needs: { PRIVACY: SURVEY_MIN_DOC_VERSION } },
    {
      label: "Tải ảnh đại diện riêng cho tài khoản",
      on: true,
      needs: { TERMS: AVATAR_MIN_TERMS_VERSION, PRIVACY: AVATAR_MIN_PRIVACY_VERSION },
    },
    { label: "Đăng ký vai trò cộng tác viên", on: true, needs: both(COLLABORATOR_MIN_DOC_VERSION) },
    {
      label: "Trang giới thiệu công ty (gửi duyệt, tải ảnh)",
      on: s.jobs.companyPageEnabled,
      needs: { TERMS: COMPANY_PAGE_MIN_TERMS_VERSION, PRIVACY: COMPANY_PAGE_MIN_PRIVACY_VERSION },
    },
    { label: "AI viết nháp tin tuyển dụng", on: s.jobs.aiDraftEnabled, needs: { PRIVACY: DRAFT_MIN_DOC_VERSION } },
    {
      label: "AI viết nháp từ đường dẫn",
      on: s.jobs.aiDraftEnabled && s.jobs.aiDraftLinkEnabled,
      needs: { PRIVACY: DRAFT_LINK_MIN_DOC_VERSION },
    },
    {
      label: "AI viết nháp ghi chú tuyển",
      on: s.jobs.aiDraftEnabled,
      needs: Object.fromEntries(BRIEF_MIN_DOC_VERSIONS),
    },
    {
      label: "Email nhắc hồ sơ chờ quá lâu",
      on: s.jobs.staffEscalateHours > 0,
      needs: { PRIVACY: OVERDUE_MIN_DOC_VERSION },
    },
    {
      label: "Đơn đặt tuyển dụng khu công nghiệp",
      on: s.recruiting.orderEnabled,
      needs: { PRIVACY: ORDER_MIN_PRIVACY_VERSION },
    },
    {
      label: "Đăng ký tuyển hộ và đăng tin hộ",
      on: s.recruiting.requestEnabled || s.recruiting.onBehalfEnabled,
      needs: both(RECRUIT_MIN_DOC_VERSION),
    },
    {
      label: "Xác minh số điện thoại",
      on: s.accountVerification.phoneEnabled,
      needs: { PRIVACY: PHONE_VERIFY_MIN_DOC_VERSION },
    },
    {
      label: "Nhập số CCCD (hộ kinh doanh, cộng tác viên)",
      on: s.identity.householdEnabled || s.identity.collaboratorEnabled,
      needs: both(IDENTITY_MIN_DOC_VERSION),
    },
    {
      label: "Chương trình cộng tác viên",
      on: s.collaborator.enabled,
      needs: { ...both(REFERRAL_MIN_DOC_VERSION), COOKIE: REFERRAL_MIN_COOKIE_VERSION },
    },
    {
      label: "Theo dõi việc (cộng tác viên)",
      on: s.collaborator.enabled && s.collaborator.jobAlertEnabled,
      needs: { TERMS: JOB_ALERT_MIN_TERMS_VERSION, PRIVACY: JOB_ALERT_MIN_PRIVACY_VERSION },
    },
    {
      label: "Email báo việc mới (cộng tác viên)",
      on: s.collaborator.enabled && s.collaborator.jobAlertEnabled && s.collaborator.jobAlertEmailEnabled,
      needs: {
        TERMS: JOB_ALERT_MIN_TERMS_VERSION,
        PRIVACY: JOB_ALERT_MIN_PRIVACY_VERSION,
        MARKETING: JOB_ALERT_MIN_MARKETING_VERSION,
      },
    },
    {
      label: "Kênh tuyển hộ cho cộng tác viên",
      on: s.headhunt.enabled,
      needs: {
        TERMS: HEADHUNT_MIN_TERMS_VERSION,
        PRIVACY: HEADHUNT_MIN_PRIVACY_VERSION,
        COOKIE: HEADHUNT_MIN_COOKIE_VERSION,
      },
    },
    {
      label: "Rút tiền hoa hồng",
      on: s.payout.enabled,
      needs: { TERMS: PAYOUT_MIN_TERMS_VERSION, PRIVACY: PAYOUT_MIN_PRIVACY_VERSION },
    },
    {
      label: "Báo cáo cho đối tác tổ chức",
      on: s.partners.reportEnabled,
      needs: { PRIVACY: PARTNER_REPORT_MIN_PRIVACY_VERSION },
    },
    {
      label: "Đo lường lượt nộp hồ sơ và gửi tin",
      on: s.tracking,
      needs: { PRIVACY: JOB_EVENTS_MIN_PRIVACY_VERSION, COOKIE: JOB_EVENTS_MIN_COOKIE_VERSION },
    },
  ];
}

export type Published = Partial<Record<LegalType, string | null>>;

export type Readiness = {
  /** Tính năng đang bật nhưng bị đóng vì văn bản */
  features: Array<{ label: string; missing: Array<{ type: LegalType; need: string }> }>;
  /** Mỗi văn bản còn thiếu: đang công bố bản nào và cần từ bản nào để mở hết */
  docs: Array<{ type: LegalType; have: string | null; need: string }>;
};

/** Cùng phép so với các cổng thật: chưa công bố hoặc phiên bản không đọc được thì coi là chưa đủ. */
function satisfies(have: string | null | undefined, need: string): boolean {
  const c = have ? compareSemver(have, need) : null;
  return c !== null && c >= 0;
}

export function closedByDocs(published: Published, requirements: FeatureRequirement[]): Readiness {
  const features: Readiness["features"] = [];
  const needed = new Map<LegalType, string>();
  for (const r of requirements) {
    if (!r.on) continue;
    const missing = (Object.entries(r.needs) as Array<[LegalType, string]>)
      .filter(([type, need]) => !satisfies(published[type], need))
      .map(([type, need]) => ({ type, need }));
    if (!missing.length) continue;
    features.push({ label: r.label, missing });
    for (const m of missing) {
      const current = needed.get(m.type);
      if (!current || !satisfies(current, m.need)) needed.set(m.type, m.need);
    }
  }
  const order: LegalType[] = ["TERMS", "PRIVACY", "COOKIE", "AI_NOTICE", "MARKETING"];
  const docs = order
    .filter((type) => needed.has(type))
    .map((type) => ({ type, have: published[type] ?? null, need: needed.get(type)! }));
  return { features, docs };
}

export async function loadLegalReadiness(): Promise<Readiness> {
  const [
    jobs,
    cvReview,
    accountVerification,
    identity,
    collaborator,
    headhunt,
    payout,
    recruiting,
    partners,
    talentPool,
    cvImport,
    tracking,
  ] = await Promise.all([
    getSetting("jobs"),
    getSetting("cvReview"),
    getSetting("accountVerification"),
    getSetting("identity"),
    getSetting("collaborator"),
    getSetting("headhunt"),
    getSetting("payout"),
    getSetting("recruiting"),
    getSetting("partners"),
    getSetting("talentPool"),
    getSetting("cvImport"),
    getTrackingConfig().then((c) => Object.values(activeTrackingIds(c)).some(Boolean)),
  ]);
  const types: LegalType[] = ["TERMS", "PRIVACY", "COOKIE", "AI_NOTICE", "MARKETING"];
  const docs = await Promise.all(types.map((t) => getPublishedDoc(t)));
  const published: Published = Object.fromEntries(types.map((t, i) => [t, docs[i]?.version ?? null]));
  return closedByDocs(
    published,
    featureRequirements({
      jobs,
      cvReview,
      accountVerification,
      identity,
      collaborator,
      headhunt,
      payout,
      recruiting,
      partners,
      talentPool,
      cvImport,
      tracking,
    }),
  );
}
