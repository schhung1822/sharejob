import { Suspense } from "react";
import { HomeView } from "@/components/jobs/home-view";
import { HomeSkeleton } from "@/components/jobs/skeletons";
import {
  JOBS_ARE_SAMPLE,
  getDefaultMapArea,
  getFieldStats,
  getHomeJobs,
  getJobCatalog,
  getJobTotals,
  getMapJobs,
  getMapTiles,
  getMarketToday,
  getProvinceStats,
  getTopCompanies,
} from "@/server/jobboard";
import { listHandbookArticles } from "@/server/handbook";

export const dynamic = "force-dynamic";

async function HomeContent() {
  const [stats, catalog, totals, jobs, fieldStats, companies, map, market, articles] = await Promise.all([
    getProvinceStats(),
    getJobCatalog(),
    getJobTotals(),
    getHomeJobs(45),
    getFieldStats(),
    getTopCompanies(18),
    getMapTiles(),
    getMarketToday(),
    listHandbookArticles(),
  ]);
  const initialMap = await getMapJobs(await getDefaultMapArea(stats));
  return (
    <HomeView
      stats={stats}
      fields={catalog.fields}
      totals={totals}
      jobs={{ featured: jobs.featured, latest: jobs.latest.slice(0, 9) }}
      fieldStats={fieldStats}
      companies={companies}
      market={market}
      articles={articles.slice(0, 3)}
      initialMap={initialMap}
      tiles={{ light: map.light, dark: map.dark, attribution: map.attribution }}
      askBeforeLoad={map.askBeforeLoad}
      sample={JOBS_ARE_SAMPLE}
    />
  );
}

/**
 * Trang chủ: tìm việc + bản đồ việc làm (đường phố theo khu vực, hoặc cả nước), thị trường hôm nay,
 * việc nổi bật, ngành, công ty, cẩm nang và các con số.
 */
export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}
