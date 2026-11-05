import { z } from "zod";

/** Lỗi hiển thị được cho người dùng (tiếng Việt). Mọi lỗi khác bị thay bằng thông báo chung. */
export class ActionError extends Error {
  fieldErrors?: Record<string, string>;
  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = "ActionError";
    this.fieldErrors = fieldErrors;
  }
}

export type ActionResult<T = undefined> =
  { ok: true; data: T; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function zodFieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Bọc server action: bắt lỗi, trả ActionResult, không lộ stack trace. */
export async function runAction<T>(fn: () => Promise<T>, successMessage?: string): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data, message: successMessage };
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) {
      throw e; // redirect()/notFound() của Next
    }
    if (e instanceof ActionError) return { ok: false, error: e.message, fieldErrors: e.fieldErrors };
    if (e instanceof z.ZodError) {
      return {
        ok: false,
        error: "Thông tin chưa hợp lệ. Bạn kiểm tra lại các trường được đánh dấu.",
        fieldErrors: zodFieldErrors(e),
      };
    }
    console.error("[action]", e instanceof Error ? e.message : e);
    return { ok: false, error: "Có lỗi xảy ra. Bạn thử lại sau ít phút nhé." };
  }
}

export function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success)
    throw new ActionError("Thông tin chưa hợp lệ. Bạn kiểm tra lại các trường được đánh dấu.", zodFieldErrors(r.error));
  return r.data;
}
