"use server";

import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { checkForUpdate, githubConfig, GithubError } from "./version";
import { currentStep, startUpdater, updaterConfigured, updaterStatus } from "./updater";

/** Kiểm tra phiên bản mới trên GitHub (dùng GITHUB_USERNAME / GITHUB_TOKEN trong .env). */
export async function checkUpdateAction() {
  return runAction(async () => {
    const admin = await assertAdmin("system.update");
    const cfg = githubConfig();
    if (!cfg)
      throw new ActionError(
        "Chưa cấu hình GITHUB_USERNAME, GITHUB_TOKEN, GITHUB_REPO trong .env (script cài đặt tự điền).",
      );
    try {
      const r = await checkForUpdate(cfg);
      await audit({
        actorId: admin.id,
        action: "system.update.check",
        meta: { behindBy: r.behindBy, latest: r.latest.sha.slice(0, 7) },
      });
      return r;
    } catch (e) {
      if (e instanceof GithubError) throw new ActionError(e.message);
      throw new ActionError("Không kết nối được GitHub. Bạn thử lại sau ít phút.");
    }
  });
}

/** Bắt đầu cập nhật - cần mã 2FA. Quá trình chạy trong container updater, web sẽ khởi động lại. */
export async function startUpdateAction(input: { code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("system.update");
    const { code } = z.object({ code: z.string().max(10) }).parse(input);
    await assertReauth(admin.id, code);
    if (!updaterConfigured())
      throw new ActionError("Bộ cập nhật chưa được cài (chỉ có khi cài bằng deploy/install.sh).");
    const r = await startUpdater(admin.email);
    if (!r.ok) throw new ActionError(r.error);
    await audit({ actorId: admin.id, action: "system.update.start" });
    return { started: true };
  }, "Đã bắt đầu cập nhật.");
}

export async function updateStatusAction() {
  return runAction(async () => {
    await assertAdmin("system.update");
    if (!updaterConfigured()) return { available: false as const };
    const s = await updaterStatus();
    if (!s) return { available: false as const };
    return { available: true as const, ...s, step: currentStep(s.log) };
  });
}
