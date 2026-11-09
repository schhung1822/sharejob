"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import type { KnowledgeStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { runAction } from "@/lib/action";
import { assertAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { KNOWLEDGE_ENTITY_TYPES, SENIORITIES, type KnowledgeEntityType } from "./schema";
import { isCompanyContent } from "./lint";
import {
  deleteKnowledgeEntity,
  duplicateKnowledgeEntity,
  saveKnowledgeEntity,
  setKnowledgeStatus,
  publishGate,
  takedownKnowledgeEntity,
} from "./write";

/**
 * Server action Admin › Kho tri thức (quyền `knowledge.manage`).
 * Logic ghi nằm ở `write.ts` (dùng chung với màn duyệt bản nháp nhập liệu AI).
 */

const ENTITY_MESSAGES: Record<KnowledgeEntityType, string> = {
  role: "vị trí",
  company: "công ty",
  criteria: "bộ tiêu chí",
  guideline: "bố cục CV",
};

/** Đầu vào chung của 4 action lưu: dữ liệu form + `id` (sửa) + `publish` + `attest`. */
export type KnowledgeSaveInput = Record<string, unknown> & {
  id?: string;
  /** true → Đã xuất bản · false → Bản nháp · bỏ trống → giữ trạng thái (tạo mới = Bản nháp). */
  publish?: boolean;
  /** Ô xác nhận `COMPANY_ATTESTATION_TEXT` - bắt buộc khi xuất bản công ty / tiêu chí có gắn công ty. */
  attest?: boolean;
};

const metaSchema = z.object({
  id: z.string().min(1).max(40).optional(),
  publish: z.boolean().optional(),
  attest: z.boolean().optional(),
});

function done() {
  revalidatePath("/admin/tri-thuc", "layout");
}

async function save(type: KnowledgeEntityType, input: KnowledgeSaveInput) {
  const admin = await assertAdmin("knowledge.manage");
  const raw: Record<string, unknown> = input && typeof input === "object" ? input : {};
  const { id: rawId, publish: rawPublish, attest: rawAttest, ...data } = raw;
  const meta = metaSchema.parse({ id: rawId || undefined, publish: rawPublish, attest: rawAttest });
  const status: KnowledgeStatus | undefined =
    meta.publish === true ? "PUBLISHED" : meta.publish === false ? "DRAFT" : undefined;
  const gate = publishGate(admin.admin.role, meta.attest);
  const { id, warnings } = await saveKnowledgeEntity(type, data, { actorId: admin.id, id: meta.id, status, gate });
  const companyContent = isCompanyContent(type, data);
  await audit({
    actorId: admin.id,
    action: `knowledge.${type}.${meta.id ? "update" : "create"}`,
    targetType: `knowledge_${type}`,
    targetId: id,
    meta:
      status || companyContent
        ? { status: status ?? null, ...(companyContent ? { attest: gate.attested } : {}) }
        : undefined,
  });
  if (status === "PUBLISHED")
    await audit({
      actorId: admin.id,
      action: `knowledge.${type}.publish`,
      targetType: `knowledge_${type}`,
      targetId: id,
    });
  done();
  /** Cảnh báo không chặn lưu (VD công ty có ngành chính khác ngành của bộ tiêu chí). */
  return { id, warnings: warnings ?? [] };
}

const saveMessage = (type: KnowledgeEntityType, input: KnowledgeSaveInput) =>
  input?.publish ? `Đã lưu và xuất bản ${ENTITY_MESSAGES[type]}.` : `Đã lưu ${ENTITY_MESSAGES[type]}.`;

export async function saveRoleAction(input: KnowledgeSaveInput) {
  return runAction(() => save("role", input), saveMessage("role", input));
}

export async function saveCompanyAction(input: KnowledgeSaveInput) {
  return runAction(() => save("company", input), saveMessage("company", input));
}

export async function saveCriteriaAction(input: KnowledgeSaveInput) {
  return runAction(() => save("criteria", input), saveMessage("criteria", input));
}

export async function saveGuidelineAction(input: KnowledgeSaveInput) {
  return runAction(() => save("guideline", input), saveMessage("guideline", input));
}

const STATUS_AUDIT: Record<KnowledgeStatus, string> = {
  PUBLISHED: "publish",
  DRAFT: "unpublish",
  ARCHIVED: "archive",
};
const STATUS_MESSAGE: Record<KnowledgeStatus, string> = {
  PUBLISHED: "Đã xuất bản.",
  DRAFT: "Đã chuyển về bản nháp.",
  ARCHIVED: "Đã lưu trữ.",
};

const statusSchema = z.object({
  type: z.enum(KNOWLEDGE_ENTITY_TYPES),
  id: z.string().min(1).max(40),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]),
  attest: z.boolean().optional(),
});

export async function setStatusAction(input: z.input<typeof statusSchema>) {
  return runAction(
    async () => {
      const admin = await assertAdmin("knowledge.manage");
      const d = statusSchema.parse(input);
      const gate = publishGate(admin.admin.role, d.attest);
      await setKnowledgeStatus(d.type, d.id, d.status, admin.id, gate);
      await audit({
        actorId: admin.id,
        action: `knowledge.${d.type}.${STATUS_AUDIT[d.status]}`,
        targetType: `knowledge_${d.type}`,
        targetId: d.id,
        meta:
          d.status === "PUBLISHED" && (d.type === "company" || d.type === "criteria")
            ? { attest: gate.attested }
            : undefined,
      });
      done();
    },
    STATUS_MESSAGE[input?.status as KnowledgeStatus] ?? "Đã cập nhật.",
  );
}

const refSchema = z.object({ type: z.enum(KNOWLEDGE_ENTITY_TYPES), id: z.string().min(1).max(40) });

export async function deleteEntityAction(input: z.input<typeof refSchema>) {
  return runAction(async () => {
    const admin = await assertAdmin("knowledge.manage");
    const d = refSchema.parse(input);
    // Đếm phần bị xoá theo (cascade) để ghi vào nhật ký.
    let cascade: Record<string, number> | undefined;
    if (d.type === "role") {
      const [criteria, guidelines] = await Promise.all([
        db.hiringCriteria.count({ where: { roleId: d.id } }),
        db.cvGuideline.count({ where: { roleId: d.id } }),
      ]);
      cascade = { criteria, guidelines };
    } else if (d.type === "company") {
      cascade = { criteria: await db.hiringCriteria.count({ where: { companyId: d.id } }) };
    }
    await deleteKnowledgeEntity(d.type, d.id);
    await audit({
      actorId: admin.id,
      action: `knowledge.${d.type}.delete`,
      targetType: `knowledge_${d.type}`,
      targetId: d.id,
      meta: cascade,
    });
    done();
  }, "Đã xoá.");
}

const duplicateSchema = z.object({
  type: z.enum(["criteria", "guideline"]),
  id: z.string().min(1).max(40),
  /** Cấp bậc của bản sao; null/"" = mọi cấp. */
  seniority: z.enum(SENIORITIES).nullish().or(z.literal("")),
  /** Tuỳ chọn: chuyển bản sao sang vị trí khác. */
  roleId: z.string().max(40).nullish().or(z.literal("")),
  /** Chỉ tiêu chí: nơi làm việc của bản sao. Bỏ trống = giữ như bản gốc; null/"" = Toàn quốc. */
  provinceId: z.string().max(40).nullish().or(z.literal("")),
});

export async function duplicateEntityAction(input: z.input<typeof duplicateSchema>) {
  return runAction(async () => {
    const admin = await assertAdmin("knowledge.manage");
    const d = duplicateSchema.parse(input);
    const province = d.type === "criteria" && d.provinceId !== undefined ? { provinceId: d.provinceId || null } : {};
    const { id } = await duplicateKnowledgeEntity(
      d.type,
      d.id,
      { seniority: d.seniority || null, roleId: d.roleId || null, ...province },
      admin.id,
    );
    await audit({
      actorId: admin.id,
      action: `knowledge.${d.type}.duplicate`,
      targetType: `knowledge_${d.type}`,
      targetId: id,
      meta: { fromId: d.id, seniority: d.seniority || null, ...province },
    });
    done();
    return { id };
  }, "Đã tạo bản sao ở dạng bản nháp.");
}

const takedownSchema = z.object({
  type: z.enum(["company", "criteria"]),
  id: z.string().min(1).max(40),
  /** Lý do hoặc mã khiếu nại (bắt buộc). */
  reason: z.string().trim().min(3, "Nhập lý do hoặc mã khiếu nại").max(300, "Tối đa 300 ký tự"),
});

/** "Tạm ẩn (khiếu nại)": gỡ ngay công ty / tiêu chí có gắn công ty khỏi MCP, ghi lý do vào nhật ký. */
export async function takedownAction(input: z.input<typeof takedownSchema>) {
  return runAction(async () => {
    const admin = await assertAdmin("knowledge.manage");
    const d = takedownSchema.parse(input);
    const { archivedCriteria } = await takedownKnowledgeEntity(d.type, d.id, admin.id);
    await audit({
      actorId: admin.id,
      action: `knowledge.${d.type}.takedown`,
      targetType: `knowledge_${d.type}`,
      targetId: d.id,
      meta: { reason: d.reason, archivedCriteria },
    });
    done();
    return { archivedCriteria };
  }, "Đã tạm ẩn khỏi MCP.");
}
