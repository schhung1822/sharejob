import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { audit } from "@/server/audit";
import {
  acquisition,
  candidateSources,
  daily,
  eventCounts,
  pages,
  ACQ_DIMENSIONS,
  SOURCE_DIMENSIONS,
  type AcqDimension,
  type SourceDimension,
} from "@/server/tracking/stats";
import { channelLabel, eventLabel } from "@/server/tracking/events";
import { resolveRange } from "../_lib/range";

export const dynamic = "force-dynamic";

function csv(rows: Array<Array<string | number>>): string {
  const esc = (v: string | number) => {
    const s = String(v);
    // chống CSV injection
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return `﻿${rows.map((r) => r.map(esc).join(",")).join("\r\n")}\r\n`;
}

/** Xuất CSV số liệu tổng hợp (không chứa dữ liệu cá nhân). */
export async function GET(req: NextRequest) {
  const viewer = await getViewer();
  if (!viewer?.admin || !can(viewer.admin.role, "dashboard.view")) {
    return NextResponse.json({ error: "Bạn không có quyền xuất số liệu." }, { status: 403 });
  }
  const sp = Object.fromEntries(req.nextUrl.searchParams.entries());
  const r = resolveRange(sp);
  const type = sp.type ?? "daily";
  let rows: Array<Array<string | number>> = [];

  if (type === "daily") {
    const d = await daily(r.current);
    rows = [["Ngày", "Người dùng", "Phiên", "Lượt xem trang", "Đăng ký", "CV tạo"]];
    for (const p of d) rows.push([p.day, p.users, p.sessions, p.pageviews, p.signups, p.cvs]);
  } else if (type === "acquisition") {
    const dim = (sp.acq && Object.hasOwn(ACQ_DIMENSIONS, sp.acq) ? sp.acq : "channel") as AcqDimension;
    const d = await acquisition(r.current, dim, 500);
    rows = [[ACQ_DIMENSIONS[dim].label, "Phiên", "Người dùng", "Phiên tương tác", "Đăng ký", "CV tạo"]];
    for (const x of d)
      rows.push([dim === "channel" ? channelLabel(x.key) : x.key, x.sessions, x.users, x.engaged, x.signups, x.cvs]);
  } else if (type === "pages") {
    const d = await pages(r.current, 1000);
    rows = [["Đường dẫn", "Tiêu đề", "Lượt xem", "Người dùng", "Tổng thời gian tương tác (giây)"]];
    for (const x of d) rows.push([x.path, x.title ?? "", x.views, x.users, Math.round(Number(x.eng) / 1000)]);
  } else if (type === "events") {
    const d = await eventCounts(r.current);
    rows = [["Sự kiện", "Mã", "Số lần", "Người dùng"]];
    for (const x of d) rows.push([eventLabel(x.name), x.name, x.count, x.users]);
  } else if (type === "sources") {
    const dim = (sp.dim && Object.hasOwn(SOURCE_DIMENSIONS, sp.dim) ? sp.dim : "channel") as SourceDimension;
    const d = await candidateSources(r.current, dim);
    rows = [[SOURCE_DIMENSIONS[dim].label, "Đăng ký", "Hoàn thiện hồ sơ", "Có CV", "Tổng CV", "Đồng ý nhận tin"]];
    for (const x of d)
      rows.push([dim === "channel" ? channelLabel(x.key) : x.key, x.signups, x.profiles, x.withCv, x.cvs, x.marketing]);
  } else {
    return NextResponse.json({ error: "Loại báo cáo không hợp lệ." }, { status: 400 });
  }

  await audit({
    actorId: viewer.id,
    action: "analytics.export",
    targetType: "report",
    targetId: type,
    meta: { range: r.query },
  });
  const name = `phan-tich-${type}-${r.current.days[0]}_${r.current.days[r.current.days.length - 1]}.csv`;
  return new NextResponse(csv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
    },
  });
}
