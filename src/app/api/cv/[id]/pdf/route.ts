import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getViewer } from "@/server/auth/session";
import { renderCvDocument } from "@/server/cv/pipeline";
import { htmlToPdf } from "@/server/cv/pdf";
import { normalizeVi } from "@/lib/crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tải PDF CV - chỉ chủ sở hữu. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Bạn cần đăng nhập." }, { status: 401 });
  const cv = await db.cvDocument.findUnique({ where: { id } });
  if (!cv || cv.userId !== viewer.id) return NextResponse.json({ error: "Không tìm thấy CV." }, { status: 404 });
  if (cv.status !== "READY") return NextResponse.json({ error: "CV chưa sẵn sàng." }, { status: 409 });
  try {
    const html = await renderCvDocument(cv, { embedFonts: true });
    if (!html) return NextResponse.json({ error: "Không hiển thị được CV." }, { status: 500 });
    const pdf = await htmlToPdf(html);
    const name = `CV-${
      normalizeVi(cv.title)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60) || "ai-cv"
    }.pdf`;
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${name}"`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    console.error("[pdf]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Không tạo được PDF. Bạn thử lại sau ít phút nhé." }, { status: 500 });
  }
}
