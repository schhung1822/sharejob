import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/server/auth/session";
import { PageHeader } from "@/components/page";
import { cn } from "@/lib/utils";
import { formatRelative } from "@/lib/format";
import { ADMIN_NAV, ROLE_NAV } from "@/config/nav";
import { ACCOUNT_ROLES, ROLE_INFO } from "@/lib/account-role";
import { noticeLevelOf, noticePhase, type NoticeAudience } from "@/lib/notice";
import { AnnouncementsTab, HelpTab } from "./content-client";

export const metadata = { title: "Thông báo & hướng dẫn" };
export const dynamic = "force-dynamic";

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin("content.manage");
  const { tab: raw } = await searchParams;
  const tab = raw === "huong-dan" ? "huong-dan" : "thong-bao";
  const routeKeys = [
    ...ACCOUNT_ROLES.map((r) => ({ id: `${r.toLowerCase()}.default`, name: `${ROLE_INFO[r].label} · mặc định` })),
    { id: "admin.default", name: "Quản trị · mặc định" },
    // Trang chung (tài khoản, thông báo...) có trong menu cả ba khu - chỉ liệt kê một lần
    ...ACCOUNT_ROLES.flatMap((role) =>
      ROLE_NAV[role]
        .flatMap((g) => g.items)
        .filter((i) => i.helpKey?.startsWith(`${role.toLowerCase()}.`))
        .map((i) => ({ id: i.helpKey!, name: `${ROLE_INFO[role].label} · ${i.title}` })),
    ),
    ...ADMIN_NAV.flatMap((g) => g.items)
      .filter((i) => i.helpKey)
      .map((i) => ({ id: i.helpKey!, name: `Quản trị · ${i.title}` })),
  ];

  return (
    <>
      <PageHeader
        title="Thông báo & hướng dẫn"
        description="Thông báo trong trung tâm thông báo (nút chuông) và nội dung panel Hướng dẫn theo từng trang."
      />
      <nav aria-label="Loại nội dung" className="flex w-fit gap-1 rounded-4xl bg-muted p-1">
        {[
          { id: "thong-bao", label: "Thông báo hệ thống" },
          { id: "huong-dan", label: "Hướng dẫn theo trang" },
        ].map((t) => (
          <Link
            prefetch={false}
            key={t.id}
            href={`/admin/noi-dung?tab=${t.id}`}
            className={cn(
              "rounded-4xl px-4 py-1.5 text-sm font-medium text-muted-foreground",
              tab === t.id && "bg-background text-foreground shadow-sm",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === "thong-bao" ? (
        <AnnouncementsTab
          rows={(await db.announcement.findMany({ orderBy: { createdAt: "desc" } })).map((a) => ({
            id: a.id,
            title: a.title,
            content: a.content,
            level: noticeLevelOf(a.level),
            audience: (a.audience === "CANDIDATE" || a.audience === "ADMIN"
              ? a.audience
              : "ALL") satisfies NoticeAudience,
            isActive: a.isActive,
            startsAt: a.startsAt?.toISOString() ?? null,
            endsAt: a.endsAt?.toISOString() ?? null,
            createdAt: a.createdAt.toISOString(),
            phase: noticePhase(a),
          }))}
        />
      ) : (
        <HelpTab
          rows={(await db.helpArticle.findMany({ orderBy: { routeKey: "asc" } })).map((h) => ({
            id: h.id,
            routeKey: h.routeKey,
            title: h.title,
            content: h.content,
            updatedAt: formatRelative(h.updatedAt),
          }))}
          routeKeys={routeKeys}
        />
      )}
    </>
  );
}
