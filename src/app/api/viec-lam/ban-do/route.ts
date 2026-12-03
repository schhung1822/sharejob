import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getMapJobs } from "@/server/jobboard";

export const dynamic = "force-dynamic";

const query = z.object({ tinh: z.string().regex(/^[a-z0-9-]{1,60}$/) });

/** Chấm việc làm của một tỉnh/thành cho bản đồ đường phố ở trang chủ. Dữ liệu công khai, chỉ đọc. */
export async function GET(req: NextRequest) {
  const parsed = query.safeParse({ tinh: req.nextUrl.searchParams.get("tinh") });
  if (!parsed.success) return NextResponse.json({ error: "Tỉnh/thành chưa hợp lệ." }, { status: 400 });
  try {
    return NextResponse.json(await getMapJobs(parsed.data.tinh), {
      headers: { "cache-control": "public, max-age=60" },
    });
  } catch {
    return NextResponse.json(
      { error: "Chưa tải được việc làm trên bản đồ. Bạn thử lại nhé." },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
}
