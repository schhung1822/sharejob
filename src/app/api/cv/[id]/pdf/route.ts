import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getViewer } from "@/server/auth/session";
import { renderCvDocument } from "@/server/cv/pipeline";
import { htmlToPdf, PdfBusyError } from "@/server/cv/pdf";
import { normalizeVi } from "@/lib/crypto";
import { can } from "@/server/auth/rbac";
import { audit } from "@/server/audit";
import { trackServerEvent } from "@/server/tracking/server-events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tải PDF CV - chủ sở hữu, hoặc admin có quyền cv.view + candidates.viewPii (ghi audit). ?xem=1 để mở trong trình duyệt. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Bạn cần đăng nhập." }, { status: 401 });
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return NextResponse.json({ error: "Không tìm thấy CV." }, { status: 404 });
  const cv = await db.cvDocument.findUnique({ where: { id } });
  if (!cv) return NextResponse.json({ error: "Không tìm thấy CV." }, { status: 404 });
  const isOwner = cv.userId === viewer.id;
  const role = viewer.admin?.role;
  const adminAccess = !isOwner && can(role, "cv.view") && can(role, "candidates.viewPii");
  if (!isOwner && !adminAccess) return NextResponse.json({ error: "Không tìm thấy CV." }, { status: 404 });
  if (cv.status !== "READY") return NextResponse.json({ error: "CV chưa sẵn sàng." }, { status: 409 });
  try {
    const html = await renderCvDocument(cv, { embedFonts: true });
    if (!html) return NextResponse.json({ error: "Không hiển thị được CV." }, { status: 500 });
    const pdf = await htmlToPdf(html);
    if (isOwner) await trackServerEvent("cv_downloaded", { userId: viewer.id, path: `/app/cv/${cv.id}` });
    else
      await audit({
        actorId: viewer.id,
        action: "cv.view_pdf",
        targetType: "cv",
        targetId: cv.id,
        meta: { ownerId: cv.userId },
      });
    const inline = new URL(req.url).searchParams.get("xem") === "1";
    const name = `CV-${
      normalizeVi(cv.title)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60) || "ai-cv"
    }.pdf`;
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    if (e instanceof PdfBusyError)
      return NextResponse.json(
        { error: "Hệ thống đang tạo nhiều PDF. Bạn thử lại sau ít giây nhé." },
        { status: 503, headers: { "retry-after": "10" } },
      );
    console.error("[pdf]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Không tạo được PDF. Bạn thử lại sau ít phút nhé." }, { status: 500 });
  }
}
