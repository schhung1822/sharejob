import "server-only";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { findCompany, findIndustry, findRole } from "@/server/knowledge/query";
import { SENIORITIES, SENIORITY_LABELS, type Seniority } from "@/server/knowledge/schema";
import { formatDate } from "@/lib/format";
import { getSetting } from "@/server/settings";
import {
  clip,
  companyDisclaimer,
  errorResult,
  provenanceLine,
  provenanceMeta,
  provenanceOf,
  siteUrl,
  type ProvenanceItem,
} from "../format";

/** Ngữ cảnh chung cho mọi tool. KHÔNG chứa dữ liệu ứng viên (tool chỉ đọc tri thức đã xuất bản). */
export type ToolContext = {
  /** Địa chỉ gốc của site (domain deploy). */
  baseUrl: string;
  /** mcp.linkBackToSite */
  linkBack: boolean;
  siteName: string;
};

export type ToolMeta = { title: string; description: string };

export type ToolDef = {
  register(server: McpServer, name: string, meta: ToolMeta, ctx: ToolContext): void;
};

/** Khai báo tool với zod shape; tham số được SDK kiểm tra rồi parse lại ở đây để có kiểu chính xác. */
export function defineTool<S extends z.ZodRawShape>(def: {
  inputSchema: S;
  run: (args: z.output<z.ZodObject<S>>, ctx: ToolContext) => Promise<CallToolResult>;
}): ToolDef {
  const schema = z.object(def.inputSchema);
  const shape: z.ZodRawShape = def.inputSchema;
  return {
    register(server, name, meta, ctx) {
      server.registerTool(
        name,
        {
          title: meta.title,
          description: meta.description,
          inputSchema: shape,
          annotations: { title: meta.title, readOnlyHint: true, openWorldHint: false, idempotentHint: true },
        },
        async (args: unknown) => {
          const parsed = schema.safeParse(args ?? {});
          if (!parsed.success) {
            const first = parsed.error.issues[0];
            return errorResult(
              `Tham số chưa hợp lệ${first?.path.length ? ` (${first.path.join(".")})` : ""}: ${first?.message ?? "kiểm tra lại"}.`,
            );
          }
          try {
            return await def.run(parsed.data, ctx);
          } catch {
            console.error("[mcp]", `tool_failed:${name}`);
            return errorResult("Máy chủ tri thức đang gặp sự cố. Thử lại sau ít phút.");
          }
        },
      );
    },
  };
}

/* ---------------- tham số dùng chung ---------------- */

export const seniorityParam = z
  .enum(SENIORITIES)
  .optional()
  .describe("Cấp bậc: intern (thực tập), fresher, junior, middle, senior, lead (trưởng nhóm), manager (quản lý)");

export const limitParam = (def: number, max: number) =>
  z.number().int().min(1).max(max).optional().default(def).describe(`Số mục tối đa (mặc định ${def}, tối đa ${max})`);

export const refParam = (desc: string) => z.string().trim().min(1).max(160).describe(desc);

export function seniorityLabel(s: Seniority | null | undefined): string {
  return s ? SENIORITY_LABELS[s] : "Mọi cấp";
}

/* ---------------- phân giải tên → thực thể ---------------- */

type Resolved<T> = { ok: true; item: T } | { ok: false; result: CallToolResult };

const RESOLVERS = {
  role: { find: findRole, noun: "vị trí", hint: "Gọi list_roles để xem vị trí có sẵn." },
  industry: { find: findIndustry, noun: "ngành", hint: "Gọi list_industries để xem ngành có sẵn." },
  company: { find: findCompany, noun: "công ty", hint: "Gọi search_companies để tìm đúng tên công ty." },
} as const;

type ResolverItem<K extends keyof typeof RESOLVERS> = NonNullable<
  Awaited<ReturnType<(typeof RESOLVERS)[K]["find"]>>["item"]
>;

export async function resolveRef<K extends keyof typeof RESOLVERS>(
  kind: K,
  ref: string,
): Promise<Resolved<ResolverItem<K>>> {
  const r = RESOLVERS[kind];
  const { item, suggestions } = (await r.find(ref)) as {
    item: ResolverItem<K> | null;
    suggestions: Array<{ name: string; slug: string }>;
  };
  if (item) return { ok: true, item };
  const near = suggestions.length
    ? `\nCó thể bạn muốn: ${suggestions.map((s) => `${s.name} (\`${s.slug}\`)`).join(", ")}.`
    : "";
  return {
    ok: false,
    result: errorResult(`Không tìm thấy ${r.noun} "${clip(ref, 80)}" trong kho tri thức.${near}`, r.hint),
  };
}

/** Dòng link về site (khi bật mcp.linkBackToSite). */
export function createCvLink(ctx: ToolContext): string {
  if (!ctx.linkBack) return "";
  return `\n\n---\nTạo CV phù hợp JD trên ${ctx.siteName}: ${siteUrl(ctx.baseUrl, "/app/tao-cv")}`;
}

/* ---------------- nguồn gốc nội dung & chú thích công ty ---------------- */

/** Cài đặt dùng cho nhãn nguồn gốc / chú thích tham khảo. */
export async function disclosureSettings() {
  const [knowledge, company] = await Promise.all([getSetting("knowledge"), getSetting("company")]);
  return { autoPublish: knowledge.autoPublish, showSources: knowledge.showSources, reportEmail: company.email };
}

export type ProvenanceEntry = {
  /** Tên mục hiển thị khi cần liệt kê (vd "Bộ tiêu chí X"). */
  label: string;
  item: ProvenanceItem;
  /** Mục không bao giờ tự xuất bản (hồ sơ công ty) → luôn coi là đã duyệt. */
  alwaysReviewed?: boolean;
};

/**
 * Nhãn nguồn gốc AI cho các mục tri thức (NĐ 142/2026 Điều 18) + `_meta` tương ứng.
 * Không mục nào từ nhập liệu AI → text rỗng, meta "editorial".
 */
export function provenanceFooter(
  entries: ProvenanceEntry[],
  autoPublish: boolean,
): { text: string; meta: Record<string, unknown> | undefined } {
  const rows = entries.map((e) => {
    const provenance = provenanceOf(e.item, autoPublish, e.alwaysReviewed);
    return {
      label: e.label,
      provenance,
      updatedAt: e.item.updatedAt,
      line: provenanceLine(provenance, e.item.updatedAt),
    };
  });
  const meta = provenanceMeta(rows) ?? undefined;
  const ai = rows.filter((r) => r.line);
  const lines = Array.from(new Set(ai.map((r) => r.line)));
  const text =
    lines.length === 0
      ? ""
      : lines.length === 1
        ? lines[0]
        : `Nguồn gốc nội dung:\n${ai.map((r) => `- ${r.label}: ${r.line}`).join("\n")}`;
  return { text, meta };
}

/** Đánh dấu ngắn trong danh sách cho mục soạn từ nhập liệu AI. */
export function provenanceMark(item: ProvenanceItem, autoPublish: boolean, alwaysReviewed = false): string {
  const p = provenanceOf(item, autoPublish, alwaysReviewed);
  if (p === "ai_generated_unreviewed") return " · _AI tự động, chưa duyệt_";
  if (p === "ai_assisted_human_reviewed") return ` · _AI hỗ trợ, duyệt ${formatDate(item.updatedAt)}_`;
  return "";
}

/** Chú thích tham khảo cho nội dung về công ty (ngày = mốc cập nhật mới nhất của các mục liên quan). */
export function companyFooter(
  ctx: ToolContext,
  company: { name: string },
  items: ProvenanceItem[],
  reportEmail: string,
): string {
  const times = items.map((i) => (i.updatedAt ? new Date(i.updatedAt).getTime() : NaN)).filter(Number.isFinite);
  return companyDisclaimer({
    siteName: ctx.siteName,
    companyName: company.name,
    aiAssisted: items.some((i) => Boolean(i.sourceId)),
    updatedAt: times.length ? new Date(Math.max(...times)) : null,
    reportEmail,
  });
}

/** Ghép các phần chân trang (bỏ phần rỗng). */
export function joinFooter(...parts: Array<string | null | undefined>): string {
  return parts.filter((p): p is string => Boolean(p?.trim())).join("\n\n");
}
