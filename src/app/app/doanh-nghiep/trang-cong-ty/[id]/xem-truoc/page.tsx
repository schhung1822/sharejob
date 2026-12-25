import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { CompanyProfileView } from "@/components/company/company-profile-view";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/server/auth/session";
import { buildCompanyProfile } from "@/server/company/public";
import { getOwnCompanyPage } from "@/server/company/repo";
import { getCompanyPage } from "@/server/jobboard";

export const metadata = { title: "Xem trước trang công ty" };
export const dynamic = "force-dynamic";

/** Bản nháp đã lưu, dựng đúng như khách sẽ thấy. Chỉ chủ trang mở được. */
export default async function PreviewCompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireUser();
  const { id } = await params;
  const page = await getOwnCompanyPage(viewer.id, id);
  if (!page) notFound();
  const [company, jobs] = await Promise.all([
    buildCompanyProfile({ id: page.employerId, name: page.name, slug: page.slug }, page.content),
    getCompanyPage(page.slug),
  ]);
  return (
    <>
      <PageHeader
        title="Xem trước"
        description="Bản nháp bạn vừa lưu, đúng như khách sẽ thấy. Chỉ bạn xem được trang này."
        action={
          <Button asChild variant="outline" size="lg">
            <Link href={`/app/doanh-nghiep/trang-cong-ty/${page.employerId}`}>
              <Icon icon={ArrowLeft01Icon} /> Về trang soạn
            </Link>
          </Button>
        }
      />
      <CompanyProfileView
        company={{ ...company, logo: company.logo ?? jobs?.company.logo ?? null }}
        jobs={jobs?.jobs ?? []}
        total={jobs?.total ?? 0}
        shareUrl={null}
        headingLevel={2}
      />
    </>
  );
}
