import Link from "next/link";
import { notFound } from "next/navigation";
import { ClearResume } from "@/components/clear-resume";
import { PageHeader } from "@/components/page";
import { companyPageConsentText, toCompanyForm } from "@/lib/company-page";
import { companyHref } from "@/lib/jobboard";
import { requireUser } from "@/server/auth/session";
import { loadCompanyPageGate } from "@/server/company/gate";
import { getOwnCompanyPage } from "@/server/company/repo";
import { getJobCatalog } from "@/server/jobboard";
import { hashContent } from "@/server/legal";
import { CompanyPageStatusLine } from "../status-note";
import { CompanyPageForm } from "./company-form";

export const metadata = { title: "Soạn trang công ty" };
export const dynamic = "force-dynamic";

export default async function EditCompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireUser();
  const { id } = await params;
  const [page, gate, catalog] = await Promise.all([
    getOwnCompanyPage(viewer.id, id),
    loadCompanyPageGate(),
    getJobCatalog(),
  ]);
  if (!page) notFound();
  return (
    <>
      <ClearResume />
      <PageHeader
        title={page.name}
        description="Phần nào để trống thì không hiện trên trang. Lưu nháp bất cứ lúc nào, gửi duyệt khi đã ưng."
      />
      <section aria-label="Tình trạng trang" className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5">
        <CompanyPageStatusLine
          status={page.status}
          live={page.live && page.verified}
          verified={page.verified}
          note={page.reviewNote}
        />
        {page.verified ? null : (
          <p className="text-sm text-muted-foreground">
            Trang chỉ hiển thị khi doanh nghiệp đã được xác minh.{" "}
            <Link
              href={`/app/doanh-nghiep/xac-minh/${page.employerId}`}
              className="font-medium text-primary underline underline-offset-4"
            >
              Xác minh doanh nghiệp
            </Link>
          </p>
        )}
        {gate.enabled && !gate.canSubmit ? (
          <p role="note" className="text-sm text-muted-foreground">
            Gửi duyệt chưa mở vì Điều khoản và Chính sách bảo mật đang được cập nhật. Bạn soạn chữ, lưu nháp và xem
            trước bình thường; ảnh thêm được khi mở.
          </p>
        ) : null}
        {gate.enabled ? null : (
          <p role="note" className="text-sm text-muted-foreground">
            Trang giới thiệu công ty đang tạm đóng nên chưa lưu được thay đổi.
          </p>
        )}
      </section>
      <CompanyPageForm
        // Vào lại sau khi lưu ở nơi khác thì nạp nội dung mới
        key={page.employerId}
        employerId={page.employerId}
        companyName={page.name}
        initial={toCompanyForm(page.content)}
        status={page.status}
        live={page.live}
        publicHref={page.live && page.verified ? companyHref(page) : null}
        gate={{
          enabled: gate.enabled,
          canSubmit: gate.canSubmit,
          aboutMin: gate.aboutMin,
          maxPhotos: gate.maxPhotos,
        }}
        consentHash={hashContent(companyPageConsentText())}
        fields={catalog.fields}
        provinces={catalog.provinces}
      />
    </>
  );
}
