import Link from "next/link";
import { Download01Icon } from "@hugeicons/core-free-icons";
import { db } from "@/lib/db";
import { requireUser } from "@/server/auth/session";
import { getSetting } from "@/server/settings";
import { PageHeader, Panel } from "@/components/page";
import { ROLE_INFO } from "@/lib/account-role";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import { DSR_LABELS, DSR_STATUS_LABELS, effectiveDue } from "@/server/privacy/dsr";
import { PHONE_VERIFY_PATH } from "@/lib/phone-verify";
import { SURVEY_PATH } from "@/lib/survey";
import { loadUserPartnerConsent } from "@/server/partners/consent";
import { POOL_PATH } from "@/lib/talent-pool";
import { LeavePoolButton } from "@/components/talent-pool/pool-form";
import { loadOwnTalentPool } from "@/server/talentpool/data";
import {
  PrivacyActions,
  RequestForm,
  DeleteAccount,
  DeleteSurveys,
  InterestTracking,
  PartnerConsent,
} from "./privacy-client";

export const metadata = { title: "Quyền dữ liệu của tôi" };
export const dynamic = "force-dynamic";

/** Số lần đồng ý chia sẻ CV khi ứng tuyển hiện trong lịch sử đồng ý (phần còn lại gộp thành một dòng). */
const APPLICATION_CONSENTS_SHOWN = 3;

const CONSENT_LABELS: Record<string, string> = {
  TERMS: "Điều khoản dịch vụ",
  PRIVACY: "Chính sách bảo mật",
  AGE_16: "Xác nhận đủ 16 tuổi",
  AGE_18: "Xác nhận đủ 18 tuổi (cộng tác viên)",
  SURVEY_RESPONSE: "Lưu câu trả lời khảo sát",
  MARKETING_EMAIL: "Nhận email giới thiệu",
  MARKETING_ZNS: "Nhận tin Zalo (ZNS)",
  PHONE_VERIFICATION: "Xác minh số điện thoại",
  JOB_POSTING_PUBLIC: "Hiển thị công khai tin tuyển dụng",
  COMPANY_PAGE_PUBLIC: "Hiển thị công khai trang giới thiệu công ty",
  APPLICATION_SHARE: "Chia sẻ CV khi ứng tuyển",
  APPLICATION_RECEIVER: "Cam kết xử lý hồ sơ ứng viên",
  EMPLOYER_COMMITMENT: "Cam kết khi xác minh doanh nghiệp",
  HOUSEHOLD_ID: "Lưu số CCCD chủ hộ kinh doanh (để xác minh)",
  COLLABORATOR_ID: "Lưu họ tên và số CCCD cộng tác viên",
  COLLABORATOR_PAYEE: "Lưu tài khoản ngân hàng nhận hoa hồng",
  COLLABORATOR_JOB_ALERT: "Nhận email báo việc mới (cộng tác viên)",
  TALENT_POOL: "Tham gia kho ứng viên",
  MARKETING_PERSONALIZED: "Gợi ý tin theo nhu cầu tìm việc",
  PARTNER_STATS: "Được tính vào số liệu gửi đối tác",
};

function Badge({ tone, children }: { tone: "ok" | "muted" | "warn"; children: React.ReactNode }) {
  const cls =
    tone === "ok"
      ? "bg-success/15 text-success-foreground"
      : tone === "warn"
        ? "bg-warning/20 text-warning-foreground"
        : "bg-muted text-muted-foreground";
  return (
    <span className={`inline-flex h-6 items-center rounded-4xl px-2.5 text-xs font-semibold ${cls}`}>{children}</span>
  );
}

export default async function PrivacyPage() {
  const viewer = await requireUser();
  const [
    user,
    cvCount,
    jdCount,
    otherConsents,
    applicationConsents,
    applicationConsentCount,
    requests,
    company,
    interestCount,
    mcp,
    surveys,
    partner,
    talentPool,
  ] = await Promise.all([
    db.user.findUnique({
      where: { id: viewer.id },
      include: { profile: { select: { isComplete: true, updatedAt: true, completeness: true } } },
    }),
    db.cvDocument.count({ where: { userId: viewer.id } }),
    db.jobDescription.count({ where: { userId: viewer.id } }),
    // Mỗi hồ sơ ứng tuyển ghi một lần đồng ý (và một lần rút): chỉ lấy vài lần gần nhất để lịch sử không bị ngập
    db.consentRecord.findMany({
      where: { userId: viewer.id, type: { not: "APPLICATION_SHARE" } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    db.consentRecord.findMany({
      where: { userId: viewer.id, type: "APPLICATION_SHARE" },
      orderBy: { createdAt: "desc" },
      take: APPLICATION_CONSENTS_SHOWN,
    }),
    db.consentRecord.count({ where: { userId: viewer.id, type: "APPLICATION_SHARE" } }),
    db.dataSubjectRequest.findMany({ where: { userId: viewer.id }, orderBy: { receivedAt: "desc" }, take: 20 }),
    getSetting("company"),
    db.jobInterest.count({ where: { userId: viewer.id } }),
    getSetting("mcp"),
    db.surveyResponse.findMany({
      where: { userId: viewer.id, status: "COMPLETED" },
      select: { role: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
    loadUserPartnerConsent(viewer.id),
    loadOwnTalentPool(viewer.id),
  ]);
  if (!user) return null;
  const consents = [...otherConsents, ...applicationConsents].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );
  const showInterest = mcp.trackJobInterest || interestCount > 0 || Boolean(user.jobInterestOptOutAt);

  return (
    <>
      <PageHeader
        title="Quyền dữ liệu của tôi"
        description="Xem, tải về, sửa, rút đồng ý hoặc xoá dữ liệu của bạn - theo Luật Bảo vệ dữ liệu cá nhân 2025."
        action={
          <Button asChild variant="brand" size="lg">
            <a href="/api/privacy/export" download>
              <Icon icon={Download01Icon} /> Tải dữ liệu (JSON)
            </a>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel
          title="Dữ liệu chúng tôi đang lưu"
          description="Thông tin cá nhân được mã hoá khi lưu trữ. AI không nhận dữ liệu này."
        >
          <ul className="flex flex-col divide-y text-sm">
            <li className="flex items-center justify-between gap-3 py-2.5">
              <span>Tài khoản (email, tên, ảnh đại diện - đổi ảnh ở trang Tài khoản)</span>
              <span className="text-muted-foreground">từ {formatDate(user.createdAt)}</span>
            </li>
            <li className="flex items-center justify-between gap-3 py-2.5">
              <span>Hồ sơ CV (liên hệ, học vấn, kinh nghiệm, kỹ năng)</span>
              {user.profile?.isComplete ? (
                <Link href="/app/ho-so" className="font-medium text-primary">
                  Xem / sửa
                </Link>
              ) : (
                <Badge tone="muted">Chưa có</Badge>
              )}
            </li>
            <li className="flex items-center justify-between gap-3 py-2.5">
              <span>Mô tả công việc (JD) bạn đã gửi</span>
              <span className="font-mono tabular">{jdCount}</span>
            </li>
            <li className="flex items-center justify-between gap-3 py-2.5">
              <span>CV đã tạo</span>
              <Link href="/app/cv" className="font-mono text-primary tabular">
                {cvCount}
              </Link>
            </li>
            {user.phoneVerifiedAt && user.verifiedPhoneHash ? (
              <li id="so-dien-thoai" className="flex scroll-mt-24 flex-wrap items-center justify-between gap-3 py-2.5">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span>Số điện thoại đã xác minh</span>
                  <span className="text-xs text-muted-foreground">xác minh {formatRelative(user.phoneVerifiedAt)}</span>
                </span>
                <Link
                  href={PHONE_VERIFY_PATH}
                  prefetch={false}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Xem / gỡ số
                </Link>
              </li>
            ) : null}
            {surveys.map((s) => (
              <li
                key={s.role}
                id={`khao-sat-${ROLE_INFO[s.role].slug}`}
                className="flex scroll-mt-24 flex-wrap items-center justify-between gap-3 py-2.5"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span>Câu trả lời khảo sát ({ROLE_INFO[s.role].label.toLowerCase()})</span>
                  <span className="text-xs text-muted-foreground">cập nhật {formatRelative(s.updatedAt)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <Link
                    href={SURVEY_PATH[s.role]}
                    prefetch={false}
                    aria-label={`Sửa câu trả lời khảo sát ${ROLE_INFO[s.role].label.toLowerCase()}`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Sửa
                  </Link>
                  <DeleteSurveys role={s.role} label={ROLE_INFO[s.role].label.toLowerCase()} />
                </span>
              </li>
            ))}
            {showInterest ? (
              <li id="nhu-cau" className="flex scroll-mt-24 flex-wrap items-center justify-between gap-3 py-2.5">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span>Nhu cầu tìm việc (từ Kết nối AI)</span>
                  <span className="text-xs text-muted-foreground">
                    {user.jobInterestOptOutAt
                      ? `Đã ngừng ghi nhận · ${formatDate(user.jobInterestOptOutAt)}`
                      : `${formatNumber(interestCount)} mục${user.jobSeekingAt ? ` · tra cứu gần nhất ${formatRelative(user.jobSeekingAt)}` : ""}`}
                  </span>
                </span>
                <InterestTracking stopped={Boolean(user.jobInterestOptOutAt)} count={interestCount} />
              </li>
            ) : null}
            {talentPool ? (
              <li id="kho-ung-vien" className="flex scroll-mt-24 flex-wrap items-center justify-between gap-3 py-2.5">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span>Kho ứng viên của sharejob.vn</span>
                  <span className="text-xs text-muted-foreground">
                    {talentPool.state === "active"
                      ? `Đang tham gia đến hết ${formatDate(talentPool.expiresAt)} · liên hệ đã được xem ${formatNumber(talentPool.views)} lần`
                      : "Lần đồng ý không còn hiệu lực, hồ sơ không được mở xem"}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <Link
                    href={POOL_PATH}
                    prefetch={false}
                    aria-label="Xem kho ứng viên"
                    className="inline-flex min-h-10 items-center px-1 text-sm font-medium text-primary hover:underline"
                  >
                    Xem
                  </Link>
                  <LeavePoolButton size="default" />
                </span>
              </li>
            ) : null}
            {partner ? (
              <li id="doi-tac" className="flex scroll-mt-24 flex-wrap items-center justify-between gap-3 py-2.5">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span>Số liệu gửi đối tác {partner.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {partner.agreed
                      ? "Bạn đang được tính. Đối tác chỉ thấy số tổng hợp."
                      : "Bạn chưa được tính. Đây là lựa chọn không bắt buộc."}
                  </span>
                </span>
                <PartnerConsent
                  agreed={partner.agreed}
                  offer={partner.offer ? { text: partner.offer.text, hash: partner.offer.hash } : null}
                />
              </li>
            ) : null}
            <li className="flex items-center justify-between gap-3 py-2.5">
              <span>Lịch sử đồng ý, nhật ký bảo mật, nhật ký gửi tin</span>
              <span className="text-muted-foreground">theo thời hạn công bố</span>
            </li>
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">
            Chi tiết mục đích, thời hạn lưu trữ và bên nhận dữ liệu xem tại{" "}
            <Link href="/bao-mat" className="font-medium text-primary">
              Chính sách bảo mật
            </Link>
            . Liên hệ đầu mối bảo vệ dữ liệu: {company.dpoEmail}
          </p>
        </Panel>

        <Panel
          title="Đồng ý nhận tin"
          description="Rút đồng ý có hiệu lực ngay. Tin giao dịch (CV đã sẵn sàng, bảo mật) vẫn được gửi."
        >
          <PrivacyActions marketingEmail={user.marketingEmail} marketingZns={user.marketingZns} />
          <h3 className="mt-6 mb-2 text-sm font-semibold">Lịch sử đồng ý</h3>
          <ul className="flex max-h-64 flex-col divide-y overflow-y-auto rounded-xl border text-sm">
            {consents.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span>
                  {CONSENT_LABELS[c.type] ?? c.type}
                  {c.documentVersion ? (
                    <span className="text-muted-foreground"> · phiên bản {c.documentVersion}</span>
                  ) : null}
                </span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  {formatDateTime(c.createdAt)}
                  <Badge tone={c.granted ? "ok" : "muted"}>{c.granted ? "Đồng ý" : "Không / rút"}</Badge>
                </span>
              </li>
            ))}
          </ul>
          {applicationConsentCount > 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Chia sẻ CV khi ứng tuyển: đã ghi nhận {applicationConsentCount} lần đồng ý hoặc rút
              {applicationConsentCount > APPLICATION_CONSENTS_SHOWN
                ? `, chỉ hiện ${APPLICATION_CONSENTS_SHOWN} lần gần nhất`
                : ""}
              . Xem từng hồ sơ ở mục{" "}
              <Link href="/app/ung-tuyen" className="font-medium text-primary">
                Việc đã ứng tuyển
              </Link>
              .
            </p>
          ) : null}
        </Panel>

        <Panel
          title="Gửi yêu cầu về dữ liệu"
          description="Chúng tôi phản hồi trong 2 ngày làm việc và xử lý trong 10-15 ngày tuỳ loại yêu cầu."
        >
          <RequestForm />
        </Panel>

        <Panel title="Yêu cầu của bạn">
          {requests.length ? (
            <ul className="flex flex-col divide-y text-sm">
              {requests.map((r) => (
                <li key={r.id} className="flex flex-col gap-1 py-2.5">
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">
                      {DSR_LABELS[r.type]}{" "}
                      <span className="font-mono text-xs text-muted-foreground">#{r.id.slice(-8).toUpperCase()}</span>
                    </span>
                    <Badge tone={r.status === "COMPLETED" ? "ok" : r.status === "REJECTED" ? "muted" : "warn"}>
                      {DSR_STATUS_LABELS[r.status]}
                    </Badge>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Gửi {formatDate(r.receivedAt)}
                    {r.completedAt
                      ? ` · xong ${formatDate(r.completedAt)}`
                      : ` · hạn xử lý ${formatDate(effectiveDue(r))}`}
                  </span>
                  {r.resolutionNote ? <span className="text-xs">{r.resolutionNote}</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Bạn chưa gửi yêu cầu nào.</p>
          )}
        </Panel>
      </div>

      <DeleteAccount />
    </>
  );
}
