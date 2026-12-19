import { redirect } from "next/navigation";
import { getViewer } from "@/server/auth/session";
import { LEGAL_META, needsReconsent } from "@/server/legal";
import { ReconsentForm } from "./reconsent-form";
import { ReconsentView } from "./reconsent-view";

export const metadata = { title: "Cập nhật điều khoản" };
export const dynamic = "force-dynamic";

export default async function ReconsentPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/dang-nhap");
  const pending = await needsReconsent(viewer.id);
  if (!pending.length) redirect(viewer.admin ? "/admin" : "/app");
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
    </ReconsentView>
  );
}
