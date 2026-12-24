import Link from "next/link";
import { Briefcase01Icon, UserMultipleIcon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { TRACK_PHASES } from "@/lib/headhunt";
import { listCandidates } from "@/server/collaborator/headhunt-data";
import { CandidateList, phaseLabel } from "../_components/headhunt-parts";
import { requireCollaborator } from "../_components/parts";

export const metadata = { title: "Ứng viên của tôi" };
export const dynamic = "force-dynamic";

const BASE = "/app/cong-tac-vien/ung-vien";

/** Mọi ứng viên kênh Tuyển hộ, lọc theo giai đoạn. */
export default async function HeadhuntCandidatesPage({
  searchParams,
}: {
  searchParams: Promise<{ "giai-doan"?: string | string[] }>;
}) {
  const [{ viewer, collaborator }, sp] = await Promise.all([requireCollaborator(), searchParams]);
  const rows = await listCandidates(viewer.id);
  const phase = TRACK_PHASES.find((p) => p.id === sp["giai-doan"])?.id ?? null;
  const shown = phase ? rows.filter((r) => r.phase === phase) : rows;
  const chips = [
    { id: null, label: "Tất cả", count: rows.length },
    ...TRACK_PHASES.map((p) => ({ ...p, count: rows.filter((r) => r.phase === p.id).length })),
  ];
  return (
    <>
      <PageHeader
        title="Ứng viên của tôi"
        description="Người bạn mời vào việc tuyển hộ và đã đồng ý cho bạn theo dõi. Bạn không xem được CV hay liên hệ của họ."
        action={
          <PrimaryLink href="/app/cong-tac-vien/tuyen-ho" icon={Briefcase01Icon}>
            Chọn việc để mời
          </PrimaryLink>
        }
      />
      <nav aria-label="Lọc theo giai đoạn" className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <Link
            key={c.id ?? "all"}
            href={c.id ? `${BASE}?giai-doan=${c.id}` : BASE}
            prefetch={false}
            aria-current={phase === c.id ? "page" : undefined}
            className={`inline-flex min-h-10 items-center rounded-4xl px-4 py-2 text-sm font-semibold ${phase === c.id ? "bg-foreground text-background" : "border bg-card"}`}
          >
            {c.label} · {formatNumber(c.count)}
          </Link>
        ))}
      </nav>
      {shown.length ? (
        <CandidateList rows={shown} />
      ) : (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={UserMultipleIcon}
            title={
              collaborator.status !== "ACTIVE"
                ? "Tạm thời chưa xem được"
                : phase
                  ? `Không có ai ở giai đoạn ${phaseLabel(phase)}`
                  : "Chưa có ai"
            }
            description={
              collaborator.status !== "ACTIVE"
                ? "Danh sách chỉ hiện khi tài khoản cộng tác viên của bạn đang hoạt động."
                : "Người được mời nộp hồ sơ và đồng ý cho bạn theo dõi sẽ hiện ở đây."
            }
            action={
              phase && rows.length ? (
                <Button asChild variant="outline" size="lg">
                  <Link href={BASE}>Xem tất cả</Link>
                </Button>
              ) : undefined
            }
          />
        </section>
      )}
    </>
  );
}
