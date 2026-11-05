"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { runAction } from "@/lib/action";
import { assertAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { setSetting, settingSchemas, type SettingKey } from "@/server/settings";

export async function saveSettings(input: { group: string; values: Record<string, unknown> }) {
  return runAction(async () => {
    const admin = await assertAdmin("settings.manage");
    const group = z.enum(Object.keys(settingSchemas) as [SettingKey, ...SettingKey[]]).parse(input.group);
    await setSetting(group, input.values, admin.id);
    await audit({
      actorId: admin.id,
      action: "settings.update",
      targetType: "setting",
      targetId: group,
      meta: { keys: Object.keys(input.values) },
    });
    revalidatePath("/", "layout");
  }, "Đã lưu cài đặt.");
}
