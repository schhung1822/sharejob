import "server-only";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { findCompany, findIndustry, findRole } from "@/server/knowledge/query";
import { SENIORITIES, SENIORITY_LABELS, type Seniority } from "@/server/knowledge/schema";
import { clip, errorResult, siteUrl } from "../format";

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
