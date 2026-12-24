import { NextResponse } from "next/server";
import { ActionError } from "@/lib/action";
import { decrypt, normalizeVi } from "@/lib/crypto";
import {
  EMPLOYER_UNVERIFIED_MESSAGE,
  RECONSENT_MESSAGE,
  VIEW_DISABLED_MESSAGE,
  VIEW_LIMIT_MESSAGE,
  applicationCode,
  applicationViewerRole,
} from "@/lib/job-application";
import { can } from "@/server/auth/rbac";
import { getViewer } from "@/server/auth/session";
import { countAccessToday, recordAccess } from "@/server/jobapply/employer";
import { needsReconsent } from "@/server/legal";
import { getApplicationWithFile } from "@/server/jobapply/repo";
import { getSetting } from "@/server/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_FOUND = { error: "Không tìm thấy hồ sơ." };
const WITHDRAWN = { error: "Hồ sơ này đã được rút nên bản CV đã gửi đã bị xoá." };

/**
 * Bản PDF của CV đã gửi kèm hồ sơ ứng tuyển - đúng bản chụp lúc nộp, không đổi khi ứng viên sửa hay xoá CV gốc.
 * Quyền xem: `applicationViewerRole` (src/lib/job-application.ts) - ứng viên đã nộp, hoặc chủ tài khoản đăng tin khi doanh
 * nghiệp đã được xác minh và công tắc xem hồ sơ đang bật; tin sharejob.vn nhận thay (doanh nghiệp chưa có tài khoản) thì
 * quản trị viên có quyền `applications.handle`; người khác không xem được. Ứng viên xem
 * lại được cả khi công tắc nhận hồ sơ đang tắt.
 * Mỗi lần doanh nghiệp mở xem (?xem=1) hoặc tải đều bị giới hạn theo ngày và ghi vào nhật ký (ứng viên thấy lần mở đầu và số lần tải);
 * lần mở đầu tiên chuyển hồ sơ sang "Nhà tuyển dụng đã xem". Không có đường xuất hàng loạt.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Bạn cần đăng nhập." }, { status: 401 });
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return NextResponse.json(NOT_FOUND, { status: 404 });
  const app = await getApplicationWithFile(id);
  if (!app) return NextResponse.json(NOT_FOUND, { status: 404 });
  const cfg = await getSetting("jobs");
  const employer = app.posting.employer;
  const role = applicationViewerRole(
    viewer.id,
    { applicantId: app.applicantId, status: app.status, heldAt: app.heldAt },
    {
      posterId: employer.ownerId,
      posterActive: employer.owner.status === "ACTIVE",
      employerVerified: employer.verifiedAt !== null,
      viewEnabled: cfg.applicationViewEnabled,
      applicantActive: app.applicant.status === "ACTIVE",
      platformManaged: employer.managed,
      viewerHandles: can(viewer.admin?.role, "applications.handle"),
    },
  );
  // Người xem thay doanh nghiệp (chủ tin, hoặc quản trị viên nhận thay): bị hạn mức và ghi nhật ký như nhau
  const onBehalf = role === "employer" || role === "platform";
  if (!role) {
    // Chỉ chủ tin mới được biết lý do cụ thể; người khác luôn thấy "không tìm thấy" như hồ sơ không tồn tại
    if (employer.ownerId === viewer.id && !app.heldAt) {
      if (app.status === "WITHDRAWN") return NextResponse.json(WITHDRAWN, { status: 410 });
      if (employer.verifiedAt === null)
        return NextResponse.json({ error: EMPLOYER_UNVERIFIED_MESSAGE }, { status: 403 });
      if (!cfg.applicationViewEnabled) return NextResponse.json({ error: VIEW_DISABLED_MESSAGE }, { status: 403 });
    }
    return NextResponse.json(NOT_FOUND, { status: 404 });
  }
  if (!app.file) return NextResponse.json(WITHDRAWN, { status: 410 });
  // Doanh nghiệp phải đồng ý bản Điều khoản / Chính sách bảo mật mới nhất (cam kết xử lý dữ liệu nằm trong đó) mới xem được
  if (role === "employer" && (await needsReconsent(viewer.id)).length > 0)
    return NextResponse.json({ error: RECONSENT_MESSAGE }, { status: 403 });
  const inline = new URL(req.url).searchParams.get("xem") === "1";

  if (onBehalf && (await countAccessToday(viewer.id)) >= cfg.applicationViewMaxPerDay)
    return NextResponse.json({ error: VIEW_LIMIT_MESSAGE(cfg.applicationViewMaxPerDay) }, { status: 429 });

  let pdf: Buffer;
  try {
    pdf = Buffer.from(decrypt(app.file.dataEnc), "base64");
  } catch {
    console.error("[jobapply] file_decrypt_failed");
    return NextResponse.json({ error: "Không đọc được bản CV đã gửi. Bạn thử lại sau nhé." }, { status: 500 });
  }
  if (onBehalf) {
    // Ghi nhật ký TRƯỚC khi trả file: không ghi được thì không cho xem
    try {
      await recordAccess(app.id, viewer.id, inline ? "VIEW" : "DOWNLOAD");
    } catch (e) {
      if (e instanceof ActionError) return NextResponse.json(WITHDRAWN, { status: 410 });
      console.error("[jobapply] access_log_failed");
      return NextResponse.json({ error: "Chưa mở được hồ sơ. Bạn thử lại sau ít phút nhé." }, { status: 500 });
    }
  }
  // Bản sharejob.vn gửi cho doanh nghiệp mang mã hồ sơ để khớp với email báo rút
  const code = role === "platform" ? `${applicationCode(app.id)}-` : "";
  const name = `Ho-so-ung-tuyen-${code}${
    normalizeVi(app.cvTitle)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "cv"
  }.pdf`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
