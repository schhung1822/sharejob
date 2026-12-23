import "server-only";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { hasDatabase } from "@/lib/runtime";
import { getPublishedDoc } from "@/server/legal";
import {
  CONSENT_SCOPE,
  JOB_EVENTS_MIN_COOKIE_VERSION,
  JOB_EVENTS_MIN_PRIVACY_VERSION,
  isGatedEvent,
  type TrackEventName,
} from "./events";

export type JobEventsGate = { open: boolean; cookieVersion: string | null; privacyVersion: string | null };

async function publishedVersion(type: "COOKIE" | "PRIVACY"): Promise<string | null> {
  try {
    return (await getPublishedDoc(type))?.version ?? null;
  } catch {
    return null;
  }
}

/**
 * Cổng văn bản cho các sự kiện của trang việc làm (nộp hồ sơ, gửi tin): chỉ gửi cho Google, Meta, TikTok khi
 * CẢ Chính sách cookie và Chính sách bảo mật đang công bố đã nêu chúng. Không đọc được văn bản thì coi như đóng.
 */
export async function loadJobEventsGate(): Promise<JobEventsGate> {
  const [cookieVersion, privacyVersion] = await Promise.all([publishedVersion("COOKIE"), publishedVersion("PRIVACY")]);
  return {
    open:
      isDocVersionAtLeast(cookieVersion, JOB_EVENTS_MIN_COOKIE_VERSION) &&
      isDocVersionAtLeast(privacyVersion, JOB_EVENTS_MIN_PRIVACY_VERSION),
    cookieVersion,
    privacyVersion,
  };
}

/**
 * Sự kiện này có được gửi cho bên thứ ba không (pixel trên trình duyệt lẫn API phía máy chủ)?
 * `consentScope` = phạm vi của lựa chọn cookie của người xem (`parseConsentScope`): lựa chọn lưu trước khi hộp
 * cookie nêu các sự kiện này thì không bao phủ chúng.
 */
export async function canShareEvent(name: TrackEventName, consentScope: number): Promise<boolean> {
  if (!isGatedEvent(name)) return true;
  if (consentScope < CONSENT_SCOPE) return false;
  return (await loadJobEventsGate()).open;
}

/**
 * Phạm vi mà hộp cookie ghi cho lựa chọn mới: chỉ lên `CONSENT_SCOPE` khi văn bản đang công bố đã nêu các sự
 * kiện của trang việc làm (lúc đó hộp cookie mới nói tới chúng). Chưa có cơ sở dữ liệu thì là 1.
 */
export async function loadConsentScope(): Promise<number> {
  if (!hasDatabase()) return 1;
  return (await loadJobEventsGate()).open ? CONSENT_SCOPE : 1;
}
