import Link from "next/link";
import { SmartPhone01Icon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader, Panel, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { roleFromSlug } from "@/lib/account-role";
import { accountPhoneConsentText, phoneVerifyAppliesTo } from "@/lib/phone-verify";
import { nextStepAfterNewRole } from "@/server/account/next-step";
import { requireUser } from "@/server/auth/session";
import { hashContent } from "@/server/legal";
import { getProfile } from "@/server/profile/repo";
import { getSetting } from "@/server/settings";
import { loadPhoneAccountGate } from "@/server/verification/account";
import { getVerificationStatus } from "@/server/verification/status";
import { PhoneVerifyForm } from "./phone-verify-form";

export const metadata = { title: "Xác minh số điện thoại" };
export const dynamic = "force-dynamic";

const ACCOUNT = "/app/tai-khoan";

/**
 * Xác minh số điện thoại của tài khoản (đợt 4). Trang chung cho mọi vai trò (không nằm trong khu nào, xem `roleForPath`) nên
 * mọi kiểm tra quyền ở đây là của chính người xem: chỉ đọc và sửa số của TÀI KHOẢN mình, qua các action tự kiểm tra đăng nhập.
 * Gỡ số luôn dùng được kể cả khi tính năng đóng (quyền rút đồng ý).
 */
export default async function PhoneVerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ "vai-tro"?: string; "lan-dau"?: string }>;
}) {
  const viewer = await requireUser();
  const sp = await searchParams;
  const role = roleFromSlug(sp["vai-tro"]);
  const firstTime = sp["lan-dau"] === "1" && role !== null && viewer.roles.includes(role) && phoneVerifyAppliesTo(role);

  const [gate, status, company, verification, mcp, profile] = await Promise.all([
    loadPhoneAccountGate(),
    getVerificationStatus(viewer.id),
    getSetting("company"),
    getSetting("verification"),
    getSetting("mcp"),
    getProfile(viewer.id),
  ]);
  const eligible = Boolean(viewer.admin) || viewer.roles.some(phoneVerifyAppliesTo);
  // Đang ở bước đầu tiên sau khi chọn vai trò: "Để sau" / làm xong thì đi tiếp (khảo sát rồi trang đầu của khu)
  const nextHref = firstTime && role ? await nextStepAfterNewRole(viewer, role, { skipPhone: true }) : null;
  const leaveHref = nextHref ?? ACCOUNT;

  const needForMcp = mcp.enabled && mcp.requirePhoneVerified;
  const description = needForMcp
    ? "Mã gửi qua Zalo. Số này không hiện trên CV; Kết nối AI cần số đã xác minh để cấp khoá."
    : "Mã gửi qua Zalo. Số này chỉ dùng để xác minh tài khoản, không hiện trên CV.";

  if (!status.phoneVerified && (!gate.open || !eligible)) {
    return (
      <>
        <PageHeader title="Xác minh số điện thoại" description={description} />
        <Panel>
          <EmptyState
            icon={SmartPhone01Icon}
            title={gate.open ? "Dành cho ứng viên và cộng tác viên" : "Xác minh số điện thoại chưa mở"}
            description={
              gate.open
                ? "Tài khoản của bạn chưa có vai trò ứng viên hay cộng tác viên nên chưa cần bước này."
                : "Bạn không cần làm gì lúc này. Khi mở, bước này sẽ hiện ở trang Tài khoản."
            }
            action={
              <Button asChild size="lg" variant="outline">
                <Link href={leaveHref}>{nextHref ? "Tiếp tục" : "Về trang tài khoản"}</Link>
              </Button>
            }
          />
        </Panel>
      </>
    );
  }

  const consentText = accountPhoneConsentText(company.name);
  return (
    <>
      <PageHeader
        title="Xác minh số điện thoại"
        description={description}
        action={
          status.phoneVerified ? (
            <PrimaryLink href={leaveHref}>{nextHref ? "Tiếp tục" : "Về trang tài khoản"}</PrimaryLink>
          ) : undefined
        }
      />
      <Panel
        title="Số điện thoại của bạn"
        description={
          status.phoneVerified
            ? gate.open
              ? "Số này đã xác minh cho tài khoản của bạn."
              : "Số này đã xác minh cho tài khoản của bạn. Xác minh số điện thoại đang đóng nên bạn chỉ gỡ được số này."
            : "Bước này không bắt buộc. Bạn có thể bỏ qua và xác minh sau ở trang Tài khoản."
        }
      >
        <div className="flex flex-col gap-4">
          <PhoneVerifyForm
            nextHref={nextHref}
            verified={status.phoneVerified}
            masked={status.phoneMasked}
            pending={status.phonePending}
            suggestedPhone={profile?.phone || null}
            otpLength={verification.otpLength}
            companyName={company.name}
            requirePhone={needForMcp}
            consentText={consentText}
            consentHash={hashContent(consentText)}
            canChange={gate.open}
          />
          {!status.phoneVerified ? (
            <div>
              <Button asChild variant="ghost" size="lg" className="-ml-4">
                <Link href={leaveHref}>{nextHref ? "Để sau" : "Về trang tài khoản"}</Link>
              </Button>
            </div>
          ) : null}
        </div>
      </Panel>
    </>
  );
}
