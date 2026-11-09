"use server";

import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { MAX_TAG_LENGTH, TAG_RE } from "./semver";
import { checkForUpdate, githubConfig, GithubError, previewTag, tagExists } from "./version";
import { currentStep, startUpdater, supportsRef, updaterConfigured, updaterStatus } from "./updater";

const tagSchema = z.string().trim().max(MAX_TAG_LENGTH).regex(TAG_RE, "Tag phiên bản không hợp lệ (dạng v1.2.3).");

function requireGithub() {
  const cfg = githubConfig();
  if (!cfg)
    throw new ActionError(
      "Chưa cấu hình GITHUB_USERNAME, GITHUB_TOKEN, GITHUB_REPO trong .env (script cài đặt tự điền).",
    );
  return cfg;
}

function githubFailure(e: unknown): never {
  if (e instanceof ActionError) throw e;
  if (e instanceof GithubError) throw new ActionError(e.message);
  throw new ActionError("Không kết nối được GitHub. Bạn thử lại sau ít phút.");
}

/** Kiểm tra tag phiên bản mới trên GitHub (dùng GITHUB_USERNAME / GITHUB_TOKEN trong .env). */
export async function checkUpdateAction() {
  return runAction(async () => {
    const admin = await assertAdmin("system.update");
    const cfg = requireGithub();
    try {
      const r = await checkForUpdate(cfg);
      await audit({
        actorId: admin.id,
        action: "system.update.check",
        meta: { latest: r.latest?.tag ?? null, hasUpdate: r.hasUpdate },
      });
      return r;
    } catch (e) {
      githubFailure(e);
    }
  });
}

/** Xem trước thay đổi khi chuyển sang một tag (mới hơn = cập nhật, cũ hơn = quay lại). */
export async function previewTagAction(input: { tag: string }) {
  return runAction(async () => {
    await assertAdmin("system.update");
    const { tag } = z.object({ tag: tagSchema }).parse(input);
    const cfg = requireGithub();
    try {
      return await previewTag(cfg, tag);
    } catch (e) {
      githubFailure(e);
    }
  });
}

/**
 * Bắt đầu cập nhật lên một tag - cần mã 2FA. Quá trình chạy trong container updater, web sẽ khởi động lại.
 * Bộ cập nhật đời cũ (chưa hiểu `ref`) vẫn chạy nhưng cập nhật theo đầu nhánh - trả `refHonored: false` để UI báo.
 */
export async function startUpdateAction(input: { code: string; ref: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("system.update");
    const { code, ref } = z.object({ code: z.string().max(10), ref: tagSchema }).parse(input);
    if (!updaterConfigured())
      throw new ActionError("Bộ cập nhật chưa được cài (chỉ có khi cài bằng deploy/install.sh).");
    const cfg = requireGithub();
    // Kiểm tra tag có thật TRƯỚC khi dùng mã 2FA (mã chỉ dùng được 1 lần)
    let exists = false;
    try {
      exists = await tagExists(cfg, ref);
    } catch (e) {
      githubFailure(e);
    }
    if (!exists) throw new ActionError(`Không tìm thấy tag ${ref} trên GitHub.`);
    await assertReauth(admin.id, code);
    const refHonored = supportsRef(await updaterStatus());
    const r = await startUpdater(admin.email, ref);
    if (!r.ok) throw new ActionError(r.error);
    await audit({ actorId: admin.id, action: "system.update.start", meta: { ref, refHonored } });
    return { started: true, ref, refHonored };
  }, "Đã bắt đầu cập nhật.");
}

export async function updateStatusAction() {
  return runAction(async () => {
    await assertAdmin("system.update");
    if (!updaterConfigured()) return { available: false as const };
    const s = await updaterStatus();
    if (!s) return { available: false as const };
    return { available: true as const, ...s, supportsRef: supportsRef(s), step: currentStep(s.log) };
  });
}
