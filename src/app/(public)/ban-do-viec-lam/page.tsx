import type { Metadata } from "next";
import { JobMapExplorer } from "@/components/jobs/job-map-explorer";
import { parseJobFilters, toJobMapFilters } from "@/lib/jobboard";
import { getJobCatalog, getJobMap, getMapTiles, jobsAreSample } from "@/server/jobboard";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Bản đồ việc làm",
    description:
      "Xem việc làm đang tuyển ngay trên bản đồ từng tỉnh/thành, lọc theo ngành, mức lương, kinh nghiệm, cấp bậc và hình thức làm việc.",
    // Tin minh hoạ không được đưa vào công cụ tìm kiếm
    robots: (await jobsAreSample()) ? { index: false, follow: false } : undefined,
  };
}

/** Bản đồ việc làm mở rộng: bản đồ lớn + đầy đủ bộ lọc tìm kiếm, bộ lọc nằm trên URL. */
export default async function JobMapPage({ searchParams }: { searchParams: SearchParams }) {
  const parsed = toJobMapFilters(parseJobFilters(await searchParams));
  const { province: _province, ...filters } = parsed;
  const [catalog, map, tiles, sample] = await Promise.all([
    getJobCatalog(),
    getJobMap(parsed),
    getMapTiles(),
    jobsAreSample(),
  ]);
  return (
    <JobMapExplorer
      filters={filters}
      area={map.area}
      stats={map.stats}
      total={map.total}
      areaJobs={map.areaJobs}
      fields={catalog.fields}
      tiles={{ light: tiles.light, dark: tiles.dark, attribution: tiles.attribution }}
      askBeforeLoad={tiles.askBeforeLoad}
      sample={sample}
    />
  );
}
