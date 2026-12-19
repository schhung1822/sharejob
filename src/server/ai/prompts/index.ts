import "server-only";
import { db } from "@/lib/db";
import { DEFAULT_PROMPTS } from "./defaults";

export async function getActivePrompt(key: string): Promise<{ system: string; content: string; version: number }> {
  const row = await db.prompt.findFirst({ where: { key, isActive: true }, orderBy: { version: "desc" } });
  if (row) return { system: row.system, content: row.content, version: row.version };
  const def = DEFAULT_PROMPTS[key];
  if (!def) throw new Error(`Không có prompt cho tác vụ ${key}`);
  return { system: def.system, content: def.content, version: 0 };
}

/** Thay {{biến}} trong prompt. Giá trị đã là văn bản an toàn (không PII). */
export function fillPrompt(template: string, vars: Record<string, string>): string {
  return template.replace(
    /\{\{(jd|fields|templates|analysis|template|variables|source|taxonomy|hint|job)\}\}/g,
    (_m, k: string) => vars[k] ?? "",
  );
}
