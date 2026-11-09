"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin } from "@/server/auth/session";
import { can, type Permission } from "@/server/auth/rbac";
import { audit } from "@/server/audit";
import { setSetting } from "@/server/settings";

/**
 * Nhóm sửa được ở Admin › Cài đặt (settings.manage). Nhóm mcp / verification / knowledge có màn hình
 * và quyền riêng (mcp.manage - src/server/mcp/admin.ts), KHÔNG cho sửa qua action này.
 * Nhóm gắn với quyền chuyên biệt thì cần thêm quyền đó.
 */
const EDITABLE_GROUPS = ["site", "company", "messaging", "retention", "ai", "data", "features"] as const;
const EXTRA_PERMISSION: Partial<Record<(typeof EDITABLE_GROUPS)[number], Permission>> = {
  messaging: "messaging.config",
  ai: "ai.config",
};

const httpUrl = z
  .string()
  .trim()
  .refine((v) => /^https?:\/\/[^\s/?#]+/i.test(v), "Địa chỉ website bắt đầu bằng https:// hoặc http://");

export async function saveSettings(input: { group: string; values: Record<string, unknown> }) {
  return runAction(async () => {
    const admin = await assertAdmin("settings.manage");
    const group = z.enum(EDITABLE_GROUPS).parse(input?.group);
    const extra = EXTRA_PERMISSION[group];
    if (extra && !can(admin.admin.role, extra)) throw new ActionError("Bạn không có quyền thực hiện thao tác này.");
    const values = z.record(z.string(), z.unknown()).parse(input?.values);
    // site.url được ghép vào link trong email (mời quản trị, huỷ đăng ký...): chỉ nhận http(s)
    if (group === "site") {
      const url = httpUrl.safeParse(values.url);
      if (!url.success) throw new ActionError("Địa chỉ website chưa hợp lệ.", { url: url.error.issues[0].message });
    }
    await setSetting(group, values, admin.id);
    await audit({
      actorId: admin.id,
      action: "settings.update",
      targetType: "setting",
      targetId: group,
      meta: { keys: Object.keys(values).slice(0, 50) },
    });
    revalidatePath("/", "layout");
  }, "Đã lưu cài đặt.");
}
