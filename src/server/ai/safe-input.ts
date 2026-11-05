import "server-only";
import { redact } from "@/lib/redact";
import type { AiTask } from "./schemas";

/**
 * Đầu vào an toàn cho AI. Chỉ tạo được qua buildAiSafeInput() - hàm này chạy redact()
 * trên toàn bộ văn bản và từ chối nếu còn dấu hiệu thông tin liên hệ.
 * KHÔNG truyền dữ liệu hồ sơ ứng viên vào đây (xem CLAUDE.md §0, docs/ai-pipeline.md).
 */
declare const brand: unique symbol;
export type AiSafeInput = {
  readonly task: AiTask;
  readonly system: string;
  readonly user: string;
  readonly [brand]: true;
};

const LEFTOVER = [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i, /(?<!\d)(?:\+?84|0)\d{9,10}(?!\d)/];

export function buildAiSafeInput(input: { task: AiTask; system: string; user: string }): AiSafeInput {
  const system = redact(input.system).text;
  const user = redact(input.user).text;
  for (const re of LEFTOVER) {
    if (re.test(system) || re.test(user)) throw new Error("AiSafeInput: còn thông tin liên hệ sau khi che");
  }
  return Object.freeze({ task: input.task, system, user }) as AiSafeInput;
}
