import "server-only";
import { db } from "@/lib/db";
import {
  HANDBOOK_IMAGE_KEEP_DAYS,
  HANDBOOK_IMAGE_MAX_UPLOAD,
  HANDBOOK_IMAGE_TOO_BIG,
  HANDBOOK_THUMB_WIDTH,
  handbookImageIds,
  handbookImageSrc,
} from "@/lib/handbook-image";
import { normalizeImage, thumbnail } from "@/server/image";

/** Số ảnh gần nhất hiện trong hộp chọn ảnh. */
const LIBRARY_SIZE = 60;

/** Chuẩn hoá rồi lưu ảnh; trả về địa chỉ dùng trong bài. */
export async function addHandbookImage(input: Uint8Array, createdBy: string): Promise<{ id: string; src: string }> {
  const image = await normalizeImage(input, {
    name: "Ảnh",
    width: 1920,
    height: 1920,
    min: 200,
    maxBytes: 450_000,
    maxUpload: HANDBOOK_IMAGE_MAX_UPLOAD,
    tooBig: HANDBOOK_IMAGE_TOO_BIG,
  });
  const { id } = await db.handbookImage.create({
    data: {
      data: new Uint8Array(image.data),
      thumb: new Uint8Array(await thumbnail(image.data, HANDBOOK_THUMB_WIDTH)),
      width: image.width,
      height: image.height,
      createdBy,
    },
    select: { id: true },
  });
  return { id, src: handbookImageSrc({ id, width: image.width, height: image.height }) };
}

export async function recentHandbookImages(): Promise<string[]> {
  const rows = await db.handbookImage.findMany({
    orderBy: { createdAt: "desc" },
    take: LIBRARY_SIZE,
    select: { id: true, width: true, height: true },
  });
  return rows.map(handbookImageSrc);
}

/** Trong đoạn chữ có nhắc tới ảnh tải lên không còn trong kho không? */
export async function hasMissingImage(text: string): Promise<boolean> {
  const ids = handbookImageIds(text);
  return ids.length > 0 && (await db.handbookImage.count({ where: { id: { in: ids } } })) < ids.length;
}

/** Xoá ảnh quá hạn giữ mà không bài nào (kể cả bản nháp) dùng. Trả về số ảnh đã xoá. */
export async function purgeUnusedHandbookImages(now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - HANDBOOK_IMAGE_KEEP_DAYS * 86_400_000);
  return db.$executeRaw`
    DELETE FROM "HandbookImage" i
    WHERE i."createdAt" < ${cutoff}
      AND NOT EXISTS (
        SELECT 1 FROM "HandbookArticle" a
        WHERE position(i."id" IN a."body") > 0 OR position(i."id" IN coalesce(a."coverImage", '')) > 0
      )`;
}
