"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin } from "@/server/auth/session";
import { can, type Permission } from "@/server/auth/rbac";
import { audit } from "@/server/audit";
import { setSetting } from "@/server/settings";
import { isTileTemplate } from "@/server/jobboard/tiles";

/**
 * Nhóm sửa được ở Admin › Cài đặt (settings.manage). Nhóm mcp / verification / knowledge có màn hình
 * và quyền riêng (mcp.manage - src/server/mcp/admin.ts), KHÔNG cho sửa qua action này.
 * Nhóm gắn với quyền chuyên biệt thì cần thêm quyền đó.
 */
const EDITABLE_GROUPS = [
  "site",
  "company",
  "messaging",
  "retention",
  "ai",
  "data",
  "features",
  "map",
  "jobs",
  "partner",
  "cvReview",
  "survey",
  "accountVerification",
  "identity",
] as const;
const EXTRA_PERMISSION: Partial<Record<(typeof EDITABLE_GROUPS)[number], Permission>> = {
  messaging: "messaging.config",
  ai: "ai.config",
  // Công tắc và thời hạn lưu số CCCD: chỉ Chủ sở hữu (người duy nhất xem được số) đổi được
  identity: "identity.view",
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
    // Ảnh nền bản đồ: chỉ nhận mẫu https có đủ {z} {x} {y} (máy chủ sẽ gọi địa chỉ này khi bật tải qua máy chủ)
    if (group === "map") {
      for (const key of ["tileUrl", "tileUrlDark"] as const) {
        if (key === "tileUrlDark" && (values[key] === "" || values[key] === undefined)) continue; // trống = dùng ảnh nền sáng
        if (!isTileTemplate(values[key]))
          throw new ActionError("Địa chỉ ảnh nền bản đồ chưa hợp lệ.", {
            [key]: "Bắt đầu bằng https:// và có đủ {z}, {x}, {y}.",
          });
      }
      if (typeof values.attribution !== "string" || !values.attribution.trim())
        throw new ActionError("Dòng ghi nguồn không được để trống.", {
          attribution: "Giấy phép dữ liệu bản đồ yêu cầu ghi nguồn.",
        });
      if (
        typeof values.defaultProvince === "string" &&
        values.defaultProvince &&
        !/^[a-z0-9-]{1,60}$/.test(values.defaultProvince)
      )
        throw new ActionError("Tỉnh/thành mở sẵn chưa hợp lệ.", { defaultProvince: "Nhập slug, vd ha-noi." });
    }
    // Phí hiển thị công khai: mức thấp nhất không được lớn hơn mức cao nhất
    if (group === "partner") {
      for (const [min, max] of [
        ["proFeeMonthsMin", "proFeeMonthsMax"],
        ["activationFeeMinMillion", "activationFeeMaxMillion"],
        ["earlyFeeMinMillion", "earlyFeeMaxMillion"],
        ["workerFeeMinMillion", "workerFeeMaxMillion"],
        ["technicianFeeMonthsMin", "technicianFeeMonthsMax"],
      ] as const) {
        if (Number(values[min]) > Number(values[max]))
          throw new ActionError("Mức thấp nhất đang lớn hơn mức cao nhất.", {
            [max]: "Phải từ mức thấp nhất trở lên.",
          });
      }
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
