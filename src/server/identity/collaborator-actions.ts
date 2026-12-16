"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { encrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import {
  COLLABORATOR_ID_FULLNAME_MESSAGE,
  IDENTITY_CONSENT_STALE_MESSAGE,
  collaboratorIdConsentText,
  idNumberField,
  identityClosedMessage,
  normalizeIdNumber,
} from "@/lib/identity-id";
import { ID_NUMBER_MESSAGE, containsIdNumber } from "@/lib/sensitive-id";
import { assertUser } from "@/server/auth/session";
import { hashContent, recordConsent } from "@/server/legal";
import { loadIdentityGate, publishedPrivacyVersion } from "./gate";
import { idNumberHash } from "./hash";

/**
 * Thao tác của cộng tác viên trên danh tính của chính họ. Mỗi hàm kiểm tra đăng nhập và vai trò trước. Số CCCD chỉ nhập ở
 * đúng ô này (ô văn bản tự do khác vẫn bị chặn bởi `sensitive-id.ts`); lưu mã hoá, kèm đồng ý riêng có mã băm câu đồng ý.
 */

const saveSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, COLLABORATOR_ID_FULLNAME_MESSAGE)
    .max(80, COLLABORATOR_ID_FULLNAME_MESSAGE)
    // Họ tên không có chữ số: chặn người nhập số giấy tờ vào ô họ tên
    .refine((v) => !/\d/.test(v) && !containsIdNumber(v), COLLABORATOR_ID_FULLNAME_MESSAGE),
  idNumber: idNumberField.refine((v) => v !== "", "Nhập số CCCD của bạn."),
  consent: z.literal(true, "Bạn cần đồng ý thì mới lưu được."),
  consentHash: z.string().min(1).max(100),
});

async function assertCollaborator() {
  const viewer = await assertUser();
  if (!viewer.roles.includes("COLLABORATOR")) throw new ActionError("Bạn chưa có vai trò Cộng tác viên.");
  return viewer;
}

function refresh() {
  revalidatePath("/app/cong-tac-vien/danh-tinh");
  revalidatePath("/app/tai-khoan");
  revalidatePath("/app/quyen-du-lieu");
}

/** Lưu (hoặc thay) họ tên và số CCCD của chính mình. Mỗi lần lưu là một lần đồng ý mới và đưa trạng thái về "chờ đối chiếu". */
export async function saveCollaboratorIdentityAction(input: {
  fullName: string;
  idNumber: string;
  consent: boolean;
  consentHash: string;
}) {
  return runAction(async () => {
    const viewer = await assertCollaborator();
    const v = saveSchema.parse(input);
    const gate = await loadIdentityGate("collaborator");
    if (!gate.open) throw new ActionError(identityClosedMessage(gate.reason));
    const hash = hashContent(collaboratorIdConsentText(gate.company, gate.maxMonths));
    if (v.consentHash !== hash) throw new ActionError(IDENTITY_CONSENT_STALE_MESSAGE);
    const digits = normalizeIdNumber(v.idNumber);
    if (!digits) throw new ActionError(ID_NUMBER_MESSAGE, { idNumber: ID_NUMBER_MESSAGE });
    const version = await publishedPrivacyVersion();
    if (!version) throw new ActionError(identityClosedMessage("docs"));
    const now = new Date();
    const data = {
      fullNameEnc: encrypt(v.fullName),
      idNumberEnc: encrypt(digits),
      idHash: idNumberHash(digits),
      status: "SUBMITTED" as const,
      submittedAt: now,
      checkedAt: null,
      checkedById: null,
    };
    await db.$transaction(async (tx) => {
      await tx.collaboratorIdentity.upsert({
        where: { userId: viewer.id },
        create: { userId: viewer.id, ...data },
        update: data,
      });
      await recordConsent(viewer.id, "COLLABORATOR_ID", true, { version, contentHash: hash }, tx, "collaborator");
    });
    refresh();
  }, "Đã lưu. Quản trị viên sẽ đối chiếu khi chương trình bắt đầu chi trả.");
}

/** Xoá danh tính của mình (rút đồng ý). Làm được kể cả khi bước nhập số đã đóng. */
export async function deleteCollaboratorIdentityAction() {
  return runAction(async () => {
    const viewer = await assertCollaborator();
    const res = await db.collaboratorIdentity.deleteMany({ where: { userId: viewer.id } });
    if (res.count) await recordConsent(viewer.id, "COLLABORATOR_ID", false, null, db, "collaborator");
    refresh();
  }, "Đã xoá họ tên và số CCCD của bạn.");
}
