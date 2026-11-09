import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentVersion } from "@/server/system/version";

export const dynamic = "force-dynamic";

/** Kiểm tra sức khoẻ - dùng bởi Docker healthcheck và bộ cập nhật. Không trả thông tin nhạy cảm. */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    const v = currentVersion();
    return NextResponse.json(
      { ok: true, version: v.version, sha: v.shortSha },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
