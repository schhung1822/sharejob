import "server-only";
import type { LevelThresholds } from "@/lib/job-posting";
import { getSetting } from "@/server/settings";

/** Ngưỡng cảnh báo cấp bậc lệch lương / kinh nghiệm từ Admin › Cài đặt › Tin tuyển dụng. */
export async function loadLevelThresholds(): Promise<LevelThresholds> {
  const cfg = await getSetting("jobs");
  return {
    seniorMinSalary: cfg.warnSeniorMinSalary,
    internMaxSalary: cfg.warnInternMaxSalary,
    entryMaxExperience: cfg.warnEntryMaxExperience,
    seniorMinExperience: cfg.warnSeniorMinExperience,
  };
}
