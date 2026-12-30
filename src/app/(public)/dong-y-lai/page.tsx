import { redirect } from "next/navigation";
import { getViewer } from "@/server/auth/session";
import { LEGAL_META, needsReconsent } from "@/server/legal";
import { LeavePoolButton } from "@/components/talent-pool/pool-form";
import { db } from "@/lib/db";
import { ReconsentForm } from "./reconsent-form";
import { ReconsentView } from "./reconsent-view";

export const metadata = { title: "Cập nhật điều khoản" };
export const dynamic = "force-dynamic";

export default async function ReconsentPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/dang-nhap");
  const pending = await needsReconsent(viewer.id);
  if (!pending.length) redirect(viewer.admin ? "/admin" : "/app");
  // Rút đồng ý phải làm được cả khi chưa đồng ý văn bản mới (khu thành viên đang bị chặn ở trang này)
  const inPool = (await db.talentPoolEntry.count({ where: { userId: viewer.id } })) > 0;
  return (
    <ReconsentView
      docs={pending.map((p) => ({
        key: p.type,
        title: p.title,
        version: p.version,
        summary: p.summary,
        path: LEGAL_META[p.type].path,
      }))}
    >
      <ReconsentForm />
      {inPool ? (
        <div className="flex flex-col gap-2 border-t pt-4 text-sm text-muted-foreground">
          <p>
            Bạn đang ở trong kho ứng viên của sharejob.vn. Nếu không muốn tiếp tục, bạn rời kho ngay tại đây mà không
            cần đồng ý phiên bản mới.
          </p>
          <LeavePoolButton size="default" className="self-start" />
        </div>
      ) : null}
    </ReconsentView>
  );
}
