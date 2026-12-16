import "server-only";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { IDENTITY_MIN_DOC_VERSION, householdIdConsentText, type HouseholdGateView } from "@/lib/identity-id";
import { isFilled } from "@/lib/setting-filled";
import { getPublishedDoc, hashContent } from "@/server/legal";
import { getSetting } from "@/server/settings";
import { phoneDeploymentChecksSkipped } from "@/server/verification/account";

/**
 * Hai bước nhập số CCCD (hộ kinh doanh, cộng tác viên) chỉ MỞ khi đủ cả ba điều kiện:
 *  1. Admin đã bật công tắc tương ứng ở `identity` (mặc định tắt; cộng tác viên chỉ bật khi chương trình có chi trả);
 *  2. Điều khoản dịch vụ VÀ Chính sách bảo mật đã công bố từ `IDENTITY_MIN_DOC_VERSION`: thiếu hoặc cũ hơn thì không nhận
 *     số, tránh ghi nhận đồng ý với văn bản chưa nói gì về việc này;
 *  3. Tên pháp nhân đã điền thật: câu đồng ý nêu tên bên xử lý và mã băm của đúng câu đó được lưu làm bằng chứng, nên
 *     không để chữ giữ chỗ "[Tên pháp nhân]" lọt vào bằng chứng. Môi trường dev bỏ qua điều kiện này (dùng tên bản thử).
 */
export type IdentityKind = "household" | "collaborator";

export type IdentityGate =
  | { open: true; company: string; maxDays: number; maxMonths: number }
  | { open: false; reason: "disabled" | "docs" | "company" };

/** Tên bên xử lý dùng trong câu đồng ý. Dev chưa điền pháp nhân thì dùng tên bản thử để vẫn thử được. */
export async function identityCompanyName(): Promise<string | null> {
  const company = await getSetting("company");
  if (isFilled(company.name)) return company.name.trim();
  return phoneDeploymentChecksSkipped() ? "sharejob.vn (bản thử)" : null;
}

export async function loadIdentityGate(kind: IdentityKind): Promise<IdentityGate> {
  const cfg = await getSetting("identity");
  const enabled = kind === "household" ? cfg.householdEnabled : cfg.collaboratorEnabled;
  if (!enabled) return { open: false, reason: "disabled" };
  const [privacy, terms] = await Promise.all([getPublishedDoc("PRIVACY"), getPublishedDoc("TERMS")]);
  if (
    !privacy ||
    !terms ||
    !isDocVersionAtLeast(privacy.version, IDENTITY_MIN_DOC_VERSION) ||
    !isDocVersionAtLeast(terms.version, IDENTITY_MIN_DOC_VERSION)
  )
    return { open: false, reason: "docs" };
  const company = await identityCompanyName();
  if (!company) return { open: false, reason: "company" };
  return { open: true, company, maxDays: cfg.householdMaxDays, maxMonths: cfg.collaboratorMaxMonths };
}

/** Phiên bản Chính sách bảo mật đang công bố - ghi cùng bản ghi đồng ý. */
export async function publishedPrivacyVersion(): Promise<string | null> {
  return (await getPublishedDoc("PRIVACY"))?.version ?? null;
}

/** Dữ liệu cho form hộ kinh doanh (xem `HouseholdGateView`): chỉ chứa câu đồng ý và mã băm, không có dữ liệu cá nhân. */
export async function loadHouseholdFormGate(): Promise<HouseholdGateView> {
  const gate = await loadIdentityGate("household");
  if (!gate.open) return { open: false };
  const consentText = householdIdConsentText(gate.company, gate.maxDays);
  return { open: true, consentText, consentHash: hashContent(consentText), maxDays: gate.maxDays };
}
