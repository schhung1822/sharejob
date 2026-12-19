import "server-only";
import { hiringDocsReady, parseRejectReasons } from "@/lib/hiring";
import { getSetting } from "@/server/settings";
import { loadApplicationDocs } from "./docs";

export type HiringGate = {
  /** Điều khoản và Chính sách bảo mật đã công bố đủ mới cho câu hỏi sàng lọc, lý do từ chối, đề nghị làm việc */
  docsReady: boolean;
  /** Rỗng khi chưa mở */
  rejectReasons: string[];
  /** 0 = không dùng câu hỏi sàng lọc */
  screeningMax: number;
};

export async function loadHiringGate(): Promise<HiringGate> {
  const [docs, cfg] = await Promise.all([loadApplicationDocs(), getSetting("jobs")]);
  const docsReady = docs.ok && hiringDocsReady(docs);
  return {
    docsReady,
    rejectReasons: docsReady ? parseRejectReasons(cfg.rejectReasons ?? "") : [],
    screeningMax: docsReady ? (cfg.screeningMaxQuestions ?? 0) : 0,
  };
}
