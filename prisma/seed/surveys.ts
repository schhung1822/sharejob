/**
 * Nạp bộ câu hỏi khảo sát mặc định (bảng SurveyQuestion).
 *
 * - Chỉ nạp khi bảng còn trống hoàn toàn: quản trị viên đã sửa, tắt hay xoá câu hỏi thì lần seed sau không
 *   ghi đè, không thêm lại. Nội dung mặc định nằm trong src/server/survey/defaults.ts.
 * - Chạy lại an toàn; kiểm tra và ghi trong cùng một giao dịch.
 */
import type { PrismaClient } from "@prisma/client";
import { ACCOUNT_ROLES } from "../../src/lib/account-role";
import { withOptionValues } from "../../src/lib/survey";
import { DEFAULT_SURVEYS } from "../../src/server/survey/defaults";

export async function seedSurveys(db: PrismaClient): Promise<{ seeded: boolean }> {
  const seeded = await db.$transaction(
    async (tx) => {
      if ((await tx.surveyQuestion.count()) > 0) return false;
      for (const role of ACCOUNT_ROLES) {
        let order = 0;
        for (const q of DEFAULT_SURVEYS[role]) {
          order += 10;
          await tx.surveyQuestion.create({
            data: {
              role,
              key: q.key,
              label: q.label,
              hint: q.hint ?? null,
              kind: q.kind,
              required: q.required ?? false,
              maxSelect: q.kind === "MULTI" ? (q.maxSelect ?? null) : null,
              source: q.source ?? "CUSTOM",
              options:
                q.source && q.source !== "CUSTOM"
                  ? []
                  : withOptionValues((q.options ?? []).map((label) => ({ label }))),
              sortOrder: order,
            },
          });
        }
      }
      return true;
    },
    { timeout: 30_000 },
  );
  return { seeded };
}
