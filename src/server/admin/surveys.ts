"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ACCOUNT_ROLES } from "@/lib/account-role";
import { ActionError, runAction } from "@/lib/action";
import { db } from "@/lib/db";
import { findIdNumberPath } from "@/lib/sensitive-id";
import {
  SURVEY_LIMITS,
  findForbiddenTopic,
  questionKeyFrom,
  surveyQuestionInputSchema,
  withOptionValues,
  type SurveyQuestionInput,
} from "@/lib/survey";
import { assertAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { purgeQuestionAnswers } from "@/server/survey/repo";

/**
 * Server action Admin › Khảo sát (quyền `surveys.manage`). Mọi hàm: kiểm tra quyền trước, kiểm tra dữ liệu bằng Zod,
 * ghi nhật ký kiểm toán (chỉ mã và khoá câu hỏi, không có nội dung câu trả lời), làm mới trang Admin.
 */

const roleSchema = z.enum(ACCOUNT_ROLES, { error: "Vai trò không hợp lệ." });
const idSchema = z.string().min(1).max(40);

const ID_NUMBER_IN_QUESTION =
  "Nội dung có dãy số giống số giấy tờ tuỳ thân (CCCD/CMND, hộ chiếu). Bạn xoá số này trước khi lưu.";

function refresh() {
  revalidatePath("/admin/khao-sat");
}

/** Không thu số giấy tờ ở bất kỳ ô văn bản tự do nào (CLAUDE.md mục 7): câu hỏi và đáp án cũng vậy. */
function assertNoIdNumber(data: { label: string; hint?: string; options: Array<{ label: string }> }) {
  if (findIdNumberPath({ label: data.label, hint: data.hint, options: data.options.map((o) => o.label) }) !== null)
    throw new ActionError(ID_NUMBER_IN_QUESTION, { label: ID_NUMBER_IN_QUESTION });
}

/**
 * Chính sách và màn Admin cam kết không hỏi giới tính, hôn nhân, quê quán, sức khoẻ, tôn giáo, tiền án, tài khoản ngân hàng,
 * độ tuổi, ngoại hình, giấy tờ: chặn ngay ở đây, không chỉ nhắc trong hộp soạn câu hỏi.
 */
function assertAllowedTopic(data: { label: string; hint?: string }) {
  const topic = findForbiddenTopic([data.label, data.hint]);
  if (topic) {
    const message = `Khảo sát không hỏi về ${topic} (Chính sách bảo mật không cho phép). Bạn đổi nội dung câu hỏi.`;
    throw new ActionError(message, { label: message });
  }
}

const URL_ONLY_FOR = "COLLABORATOR" as const;

export async function saveSurveyQuestion(
  input: SurveyQuestionInput & { id?: string; role?: string; resetAnswers?: boolean },
) {
  return runAction(async () => {
    const admin = await assertAdmin("surveys.manage");
    const data = surveyQuestionInputSchema.parse(input);
    assertNoIdNumber(data);
    assertAllowedTopic(data);
    const resetAnswers = z.boolean().optional().parse(input.resetAnswers) ?? false;
    const id = input.id ? idSchema.parse(input.id) : undefined;
    const customOptions = data.kind !== "URL" && data.source === "CUSTOM";
    const options = customOptions ? withOptionValues(data.options) : [];
    const common = {
      label: data.label,
      hint: data.hint ?? null,
      kind: data.kind,
      required: data.required,
      maxSelect: data.kind === "MULTI" ? (data.maxSelect ?? SURVEY_LIMITS.selectMax) : null,
      source: data.kind === "URL" ? ("CUSTOM" as const) : data.source,
      options,
      enabled: data.enabled,
    };

    if (id) {
      const existing = await db.surveyQuestion.findUnique({ where: { id } });
      if (!existing) throw new ActionError("Câu hỏi không còn tồn tại. Có thể đã bị xoá ở nơi khác.");
      if (existing.kind !== data.kind || existing.source !== common.source)
        throw new ActionError(
          "Không đổi kiểu câu hỏi hay nguồn đáp án của câu đã có. Bạn tạo câu mới rồi xoá câu này.",
          { kind: "Không đổi được kiểu câu hỏi của câu đã có." },
        );
      if (data.kind === "URL" && existing.role !== URL_ONLY_FOR)
        throw new ActionError("Ô nhập đường dẫn chỉ dùng cho khảo sát cộng tác viên.", {
          kind: "Chỉ dùng cho cộng tác viên.",
        });
      // Đường dẫn là dữ liệu riêng tư nhất của khảo sát: tắt câu hỏi thì xoá luôn đường dẫn đã lưu
      const dropLinks = existing.kind === "URL" && existing.enabled && !data.enabled;
      await db.$transaction(
        async (tx) => {
          await tx.surveyQuestion.update({ where: { id }, data: common });
          if (resetAnswers || dropLinks) await purgeQuestionAnswers(existing.role, existing.key, tx);
        },
        { timeout: 20_000 },
      );
      // Nhãn là nội dung do quản trị viên soạn (không có dữ liệu cá nhân): ghi để dựng lại người dùng đã thấy gì
      await audit({
        actorId: admin.id,
        action: "survey.question.update",
        targetType: "surveyQuestion",
        targetId: id,
        meta: {
          role: existing.role,
          key: existing.key,
          enabled: data.enabled,
          resetAnswers: resetAnswers || dropLinks,
          ...(existing.label !== data.label ? { labelFrom: existing.label, labelTo: data.label } : {}),
        },
      });
    } else {
      const role = roleSchema.parse(input.role);
      if (data.kind === "URL" && role !== URL_ONLY_FOR)
        throw new ActionError("Ô nhập đường dẫn chỉ dùng cho khảo sát cộng tác viên.", {
          kind: "Chỉ dùng cho cộng tác viên.",
        });
      const rows = await db.surveyQuestion.findMany({ where: { role }, select: { key: true, sortOrder: true } });
      if (rows.length >= SURVEY_LIMITS.questionsPerRole)
        throw new ActionError(`Mỗi vai trò tối đa ${SURVEY_LIMITS.questionsPerRole} câu hỏi.`);
      const key = questionKeyFrom(data.label, new Set(rows.map((r) => r.key)));
      const sortOrder = rows.reduce((m, r) => Math.max(m, r.sortOrder), 0) + 10;
      const created = await db.surveyQuestion.create({ data: { ...common, role, key, sortOrder } });
      await audit({
        actorId: admin.id,
        action: "survey.question.create",
        targetType: "surveyQuestion",
        targetId: created.id,
        meta: { role, key },
      });
    }
    refresh();
    return {};
  }, "Đã lưu câu hỏi.");
}

/** Đổi thứ tự: hoán đổi vị trí với câu liền kề cùng vai trò. */
export async function moveSurveyQuestion(input: { id: string; direction: "up" | "down" }) {
  return runAction(async () => {
    const admin = await assertAdmin("surveys.manage");
    const { id, direction } = z.object({ id: idSchema, direction: z.enum(["up", "down"]) }).parse(input);
    const q = await db.surveyQuestion.findUnique({ where: { id }, select: { role: true } });
    if (!q) throw new ActionError("Câu hỏi không còn tồn tại.");
    const rows = await db.surveyQuestion.findMany({
      where: { role: q.role },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true },
    });
    const i = rows.findIndex((r) => r.id === id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= rows.length) return {};
    const order = rows.map((r) => r.id);
    [order[i], order[j]] = [order[j]!, order[i]!];
    // Đánh số lại cả dãy để thứ tự luôn rõ ràng kể cả khi trước đó có hai câu trùng số
    await db.$transaction(
      order.map((rid, n) => db.surveyQuestion.update({ where: { id: rid }, data: { sortOrder: (n + 1) * 10 } })),
    );
    await audit({
      actorId: admin.id,
      action: "survey.question.move",
      targetType: "surveyQuestion",
      targetId: id,
      meta: { direction },
    });
    refresh();
    return {};
  }, "Đã đổi thứ tự.");
}

/** Xoá câu hỏi và các câu trả lời của câu đó (không giữ dữ liệu khi không còn mục đích). Muốn giữ số liệu thì tắt câu hỏi. */
export async function deleteSurveyQuestion(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("surveys.manage");
    const id = idSchema.parse(input.id);
    const q = await db.surveyQuestion.findUnique({ where: { id }, select: { role: true, key: true } });
    if (!q) throw new ActionError("Câu hỏi không còn tồn tại.");
    // Cùng một giao dịch: lỗi ở bước nào cũng không để lại câu trả lời mồ côi (không còn câu hỏi nào để thấy hay dọn)
    await db.$transaction(
      async (tx) => {
        await tx.surveyQuestion.delete({ where: { id } });
        await purgeQuestionAnswers(q.role, q.key, tx);
      },
      { timeout: 20_000 },
    );
    await audit({
      actorId: admin.id,
      action: "survey.question.delete",
      targetType: "surveyQuestion",
      targetId: id,
      meta: { role: q.role, key: q.key },
    });
    refresh();
    return {};
  }, "Đã xoá câu hỏi và câu trả lời của câu đó.");
}
