import "server-only";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { redactText } from "@/lib/redact";
import { getSetting } from "@/server/settings";
import { recordJobInterest, type InterestInput } from "@/server/candidates/interest";
import {
  DEFAULT_MCP_PROMPTS,
  LOCATION_INSTRUCTION,
  MCP_TOOL_NAMES,
  MCP_TOOLS,
  PROMPT_ARG_LABELS,
  promptArgs,
} from "./catalog";
import { TOOL_DEFS, type ToolContext } from "./tools";

/**
 * Dựng McpServer cho 1 request (endpoint /mcp chạy stateless).
 * `keyId`/`userId` chỉ để định danh request - tool KHÔNG đọc dữ liệu hồ sơ của người dùng. `userId` chỉ dùng để
 * ghi nhận nhu cầu tìm việc (thực thể danh mục đã tra cứu) ở chế độ nền, không đưa vào kết quả tool.
 */
export type McpRequestContext = {
  keyId: string;
  userId: string;
  baseUrl: string;
  /** Chạy việc nền sau khi trả response (route truyền after()). Không có → chạy ngay, bỏ qua lỗi. */
  defer?: (task: () => Promise<void>) => void;
};

/** Instructions gửi cho AI: bản admin soạn + câu nhắc hỏi khu vực (khi bật askLocation và chưa nhắc tới location). */
export function buildInstructions(cfg: { instructions: string; askLocation?: boolean }): string {
  const base = cfg.instructions.trim();
  if (!cfg.askLocation || /location/i.test(base)) return base;
  return [base, LOCATION_INSTRUCTION].filter(Boolean).join("\n\n");
}

/** Thay {{bien}} bằng giá trị (thiếu thì để trống). */
export function fillPrompt(content: string, args: Record<string, unknown>): string {
  return content
    .replace(/\{\{\s*([a-zA-Z_]\w*)\s*\}\}/g, (_, name: string) => {
      const v = args[name];
      return typeof v === "string" ? v.trim() : "";
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Giới hạn ký tự cho tham số prompt (ngoài `jd`, dùng ai.maxJdChars). */
export const PROMPT_ARG_MAX = 300;

/**
 * Làm sạch giá trị tham số prompt do client gửi: che thông tin liên hệ (redactText) + cắt độ dài.
 * `jd` tối đa `maxJdChars`, các tham số khác tối đa PROMPT_ARG_MAX.
 */
export function sanitizePromptArgs(values: Record<string, unknown>, maxJdChars: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, v] of Object.entries(values)) {
    if (typeof v !== "string") continue;
    const max = name === "jd" ? maxJdChars : PROMPT_ARG_MAX;
    out[name] = redactText(v.trim().slice(0, max)).slice(0, max);
  }
  return out;
}

export async function buildMcpServer(ctx: McpRequestContext): Promise<McpServer> {
  const [cfg, site, ai] = await Promise.all([getSetting("mcp"), getSetting("site"), getSetting("ai")]);
  const defer = ctx.defer ?? ((task: () => Promise<void>) => void task().catch(() => undefined));
  const toolCtx: ToolContext = {
    baseUrl: ctx.baseUrl,
    linkBack: cfg.linkBackToSite,
    siteName: site.name,
    askLocation: cfg.askLocation,
    recordInterest: cfg.trackJobInterest
      ? (input: InterestInput) =>
          defer(async () => {
            await recordJobInterest(ctx.userId, input);
          })
      : undefined,
  };

  const toolNames = MCP_TOOL_NAMES.filter((n) => cfg.tools[n]?.enabled !== false);
  const prompts = (cfg.prompts.length ? cfg.prompts : DEFAULT_MCP_PROMPTS).filter((p) => p.enabled);

  const server = new McpServer(
    { name: cfg.serverName, version: "1.0.0" },
    {
      instructions: buildInstructions(cfg) || undefined,
      capabilities: {
        ...(toolNames.length ? { tools: {} } : {}),
        ...(prompts.length ? { prompts: {} } : {}),
      },
    },
  );

  for (const name of toolNames) {
    const custom = cfg.tools[name]?.description?.trim();
    TOOL_DEFS[name].register(
      server,
      name,
      { title: MCP_TOOLS[name].title, description: custom || MCP_TOOLS[name].description },
      toolCtx,
    );
  }

  const seen = new Set<string>();
  for (const p of prompts) {
    if (seen.has(p.name)) continue;
    seen.add(p.name);
    const args = promptArgs(p.content);
    const argsSchema: z.ZodRawShape = Object.fromEntries(
      args.map((a) => [
        a,
        z
          .string()
          .optional()
          .describe(PROMPT_ARG_LABELS[a] ?? a),
      ]),
    );
    const render = (values: Record<string, unknown>) => ({
      description: p.description || undefined,
      messages: [
        {
          role: "user" as const,
          content: { type: "text" as const, text: fillPrompt(p.content, sanitizePromptArgs(values, ai.maxJdChars)) },
        },
      ],
    });
    if (args.length) {
      server.registerPrompt(p.name, { title: p.title, description: p.description, argsSchema }, (values) =>
        render(values),
      );
    } else {
      server.registerPrompt(p.name, { title: p.title, description: p.description }, () => render({}));
    }
  }

  return server;
}
