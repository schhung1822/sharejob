import { Briefcase01Icon, Link01Icon } from "@hugeicons/core-free-icons";
import { ToneBadge } from "@/app/admin/_components/ui";
import { EmptyState, PageHeader, PrimaryLink } from "@/components/page";
import { formatDate, formatNumber } from "@/lib/format";
import { listLinks } from "@/server/collaborator/data";
import { loadCollaboratorGate } from "@/server/collaborator/gate";
import { LinkActions } from "../_components/client";
import { requireCollaborator } from "../_components/parts";

export const metadata = { title: "Link và hiệu quả" };
export const dynamic = "force-dynamic";

export default async function CollaboratorLinksPage() {
  const { viewer, collaborator } = await requireCollaborator();
  const [links, gate] = await Promise.all([listLinks(viewer.id), loadCollaboratorGate()]);
  const recording = gate.open && collaborator.status === "ACTIVE";
  return (
    <>
      <PageHeader
        title="Link và hiệu quả"
        description="Kênh nào ra người đi làm: lượt bấm, hồ sơ, được chọn, phỏng vấn, đi làm."
        action={
          <PrimaryLink href="/app/cong-tac-vien/viec-lam" icon={Briefcase01Icon}>
            Tạo link mới
          </PrimaryLink>
        }
      />
      {recording ? null : (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          {collaborator.status === "ACTIVE"
            ? "Chương trình đang tạm đóng nên link chưa ghi nhận giới thiệu."
            : "Tài khoản cộng tác viên chưa hoạt động nên link chưa ghi nhận giới thiệu."}
        </p>
      )}
      {!links.length ? (
        <section className="rounded-2xl border bg-card">
          <EmptyState icon={Link01Icon} title="Bạn chưa tạo link nào" description="Chọn một việc rồi tạo link." />
        </section>
      ) : (
        <ul className="flex flex-col gap-3">
          {links.map((l) => (
            <li key={l.id} className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                  <h2 className="text-base font-semibold break-words">{l.label}</h2>
                  <p className="text-sm text-muted-foreground wrap-anywhere">
                    {l.postingTitle} · {l.company} · Tạo {formatDate(l.createdAt)}
                  </p>
                  <p className="font-mono text-xs break-all text-muted-foreground select-all">{l.url}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {recording && l.active ? null : <ToneBadge tone="warning">Ngừng ghi nhận</ToneBadge>}
                  <LinkActions id={l.id} url={l.url} label={l.label} canCopy={recording && l.active} posts={l.posts} />
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
                {(
                  [
                    ["Lượt bấm", l.clicks],
                    ["Hồ sơ", l.applied],
                    ["Hồ sơ đạt", l.shortlisted],
                    ["Phỏng vấn", l.interviewed],
                    ["Đi làm", l.hired],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="rounded-xl border px-3 py-2">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="font-mono text-lg font-semibold tabular">{formatNumber(value)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
