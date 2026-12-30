import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PartnerPageView } from "@/components/partners/partner-page-view";
import type { PartnerTotals } from "@/components/partners/kit";
import { PARTNERS, partnerHost } from "@/lib/handbook";
import { parseJobFilters, type JobSummary } from "@/lib/jobboard";
import { PARTNER_PAGES, type PartnerPage } from "@/lib/partner-pages";
import { partnerHref } from "@/lib/partners";
import { loadCollaboratorGate } from "@/server/collaborator/gate";
import { getHomeJobs, getJobTotals, jobsAreSample, searchJobs } from "@/server/jobboard";
import { isImportedJob } from "@/server/jobboard/imported";
import { appBaseUrl } from "@/server/mcp/url";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;
const MAX_JOBS = 6;

function load(slug: string) {
  const partner = PARTNERS.find((p) => p.slug === slug);
  return partner ? { partner, page: PARTNER_PAGES[partner.slug]! } : null;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const found = load((await params).slug);
  if (!found) return { title: "Không tìm thấy trang" };
  const title = `${found.page.shortName} và sharejob.vn`;
  const description = found.page.lead;
  const url = `${await appBaseUrl()}${partnerHref(found.partner.slug)}`;
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url } };
}

/** Việc làm thật đang tuyển và các số đếm từ đó; dữ liệu minh hoạ không đưa lên trang đối tác. */
async function loadJobs(kind: NonNullable<PartnerPage["jobs"]>["kind"] | null): Promise<{
  jobs: JobSummary[];
  totals: PartnerTotals | null;
}> {
  if (await jobsAreSample()) return { jobs: [], totals: null };
  const newestFirst = (a: JobSummary, b: JobSummary) => b.postedAt.localeCompare(a.postedAt);
  const [{ featured, latest }, counts] = await Promise.all([getHomeJobs(500), getJobTotals()]);
  const all = [...featured, ...latest];
  const imported = all.filter((j) => isImportedJob(j.slug));
  const totals = counts.jobs > 0 ? { ...counts, imported: imported.length } : null;
  if (!kind) return { jobs: [], totals };
  if (kind === "student") {
    const results = await Promise.all(
      (["fresher", "intern"] as const).map((level) => searchJobs(parseJobFilters({ "cap-bac": level }))),
    );
    return {
      jobs: results
        .flatMap((r) => r.items)
        .sort(newestFirst)
        .slice(0, MAX_JOBS),
      totals,
    };
  }
  return { jobs: (kind === "imported" ? imported : all).sort(newestFirst).slice(0, MAX_JOBS), totals };
}

export default async function PartnerPageRoute({ params }: { params: Params }) {
  const found = load((await params).slug);
  if (!found) notFound();
  const [{ jobs, totals }, collaborator] = await Promise.all([
    loadJobs(found.page.jobs?.kind ?? null),
    loadCollaboratorGate(),
  ]);
  return (
    <PartnerPageView
      partner={found.partner}
      page={found.page}
      host={partnerHost(found.partner)}
      jobs={jobs}
      totals={totals}
      collaboratorOpen={collaborator.open}
    />
  );
}
