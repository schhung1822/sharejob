import { Suspense } from "react";
import { HomeView } from "@/components/jobs/home-view";
import { HomeSkeleton } from "@/components/jobs/skeletons";
import {
  getFieldStats,
  getHomeJobs,
  getJobCatalog,
  getJobTotals,
  getProvinceStats,
  getTopCompanies,
  jobsAreSample,
} from "@/server/jobboard";
import { listHandbookArticles } from "@/server/handbook";
import { getSetting } from "@/server/settings";

export const dynamic = "force-dynamic";

async function HomeContent() {
  const [stats, catalog, totals, jobs, companies, fieldStats, articles, sample, cvReview, posting] = await Promise.all([
    getProvinceStats(),
    getJobCatalog(),
    getJobTotals(),
    getHomeJobs(6),
    getTopCompanies(6),
    getFieldStats(),
    listHandbookArticles(),
    jobsAreSample(),
    getSetting("cvReview"),
    getSetting("jobs"),
  ]);
  return (
    <HomeView
      stats={stats}
      fields={catalog.fields}
      totals={totals}
      // Tối đa 3 tin nổi bật đứng đầu rồi tới tin mới; `latest` không gồm tin nổi bật nên phải ghép cả hai
      jobs={[...jobs.featured.slice(0, 3), ...jobs.latest, ...jobs.featured.slice(3)].slice(0, 6)}
      companies={companies}
      fieldStats={fieldStats}
      articles={articles.slice(0, 3)}
      sample={sample}
      cvReview={cvReview.enabled}
      postingEnabled={posting.postingEnabled}
      applicationsEnabled={posting.applicationsEnabled}
    />
  );
}

/** Trang chủ là khu của người tìm việc. Doanh nghiệp và cộng tác viên có trang riêng (xem `src/lib/audience.ts`). */
export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}
