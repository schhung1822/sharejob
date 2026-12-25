import { requireAdmin } from "@/server/auth/session";
import { db } from "@/lib/db";
import { DEFAULT_PROMPTS } from "@/server/ai/prompts/defaults";
import { PromptsClient } from "./prompts-client";

export const metadata = { title: "Prompt AI" };
export const dynamic = "force-dynamic";

const KEYS = ["jd_analysis", "cv_blueprint", "knowledge_extract", "job_draft", "job_brief"] as const;
const KEY_LABELS: Record<(typeof KEYS)[number], string> = {
  jd_analysis: "Phân tích JD",
  cv_blueprint: "Khung CV",
  knowledge_extract: "Nhập liệu tri thức",
  job_draft: "Viết nháp tin tuyển dụng",
  job_brief: "Ghi chú tuyển hộ",
};

export default async function PromptsPage({ searchParams }: { searchParams: Promise<{ key?: string }> }) {
  await requireAdmin("ai.config");
  const sp = await searchParams;
  const key = (KEYS as readonly string[]).includes(sp.key ?? "") ? (sp.key as (typeof KEYS)[number]) : "jd_analysis";
  const versions = await db.prompt.findMany({ where: { key }, orderBy: { version: "desc" } });
  const def = DEFAULT_PROMPTS[key];
  return (
    <PromptsClient
      promptKey={key}
      keys={KEYS.map((k) => ({ key: k, label: KEY_LABELS[k], note: DEFAULT_PROMPTS[k]?.note ?? k }))}
      versions={versions.map((v) => ({
        id: v.id,
        version: v.version,
        system: v.system,
        content: v.content,
        isActive: v.isActive,
        note: v.note,
        createdAt: v.createdAt.toISOString(),
      }))}
      fallback={{ system: def.system, content: def.content }}
    />
  );
}
