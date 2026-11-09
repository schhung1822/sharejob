/**
 * Nén lại ảnh đại diện đã lưu trước khi có bước nén ở máy chủ.
 * Chạy: pnpm avatars:compress   (an toàn khi chạy lại - ảnh đã là WebP 400px vẫn được xử lý lại, kích thước gần như không đổi)
 */
import { db } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";
import { compressAvatar } from "@/server/profile/avatar";

(async () => {
  const rows = await db.candidateProfile.findMany({
    where: { avatarEnc: { not: null } },
    select: { id: true, avatarEnc: true },
  });
  let before = 0;
  let after = 0;
  let failed = 0;
  for (const r of rows) {
    try {
      const src = decrypt(r.avatarEnc!);
      const out = await compressAvatar(src);
      before += src.length;
      after += out.length;
      await db.candidateProfile.update({ where: { id: r.id }, data: { avatarEnc: encrypt(out) } });
    } catch {
      failed++;
    }
  }
  const kb = (n: number) => `${Math.round((n * 3) / 4 / 1024)} KB`;
  console.log(`Đã xử lý ${rows.length - failed}/${rows.length} ảnh · ${kb(before)} → ${kb(after)} · lỗi: ${failed}`);
  await db.$disconnect();
})();
