import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/server/auth/session";
import { LEGAL_META, needsReconsent } from "@/server/legal";
import { ReconsentForm } from "./reconsent-form";

export const metadata = { title: "Cập nhật điều khoản" };
export const dynamic = "force-dynamic";

export default async function ReconsentPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/dang-nhap");
  const pending = await needsReconsent(viewer.id);
  if (!pending.length) redirect(viewer.admin ? "/admin" : "/app");
  return (
    <div className="flex justify-center px-4 pt-10 md:pt-16">
      <section className="glass flex w-full max-w-lg flex-col gap-5 rounded-[2rem] p-6 md:p-8">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">Chúng tôi đã cập nhật chính sách</h1>
          <p className="text-sm text-muted-foreground">Bạn cần đồng ý phiên bản mới để tiếp tục sử dụng dịch vụ.</p>
        </div>
        <ul className="flex flex-col gap-3">
          {pending.map((p) => (
            <li key={p.type} className="rounded-2xl border bg-card p-4 text-sm">
              <p className="font-semibold">
                {p.title} · phiên bản {p.version}
              </p>
              {p.summary ? <p className="mt-1 text-muted-foreground">Tóm tắt thay đổi: {p.summary}</p> : null}
              <Link
                href={LEGAL_META[p.type].path}
                target="_blank"
                className="mt-2 inline-block font-semibold text-primary"
              >
                Xem toàn văn
              </Link>
            </li>
          ))}
        </ul>
        <ReconsentForm />
      </section>
    </div>
  );
}
