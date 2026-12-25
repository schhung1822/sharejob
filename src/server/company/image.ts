import "server-only";
import { COMPANY_IMAGE_MAX_UPLOAD, COMPANY_IMAGE_TOO_BIG, type CompanyImageKind } from "@/lib/company-page";
import { normalizeImage, type NormalizedImage } from "@/server/image";

const SPEC: Record<
  CompanyImageKind,
  { name: string; width: number; height: number; min: number; maxBytes: number; pad?: boolean }
> = {
  LOGO: { width: 400, height: 400, min: 64, maxBytes: 120_000, name: "Logo", pad: true },
  COVER: { width: 1920, height: 1200, min: 900, maxBytes: 450_000, name: "Ảnh bìa" },
  PHOTO: { width: 1600, height: 1200, min: 500, maxBytes: 350_000, name: "Ảnh" },
};

/** Chuẩn hoá ảnh trang công ty (xem `normalizeImage`: xoá metadata, mã hoá lại, không giữ file gốc). */
export function normalizeCompanyImage(input: Uint8Array, kind: CompanyImageKind): Promise<NormalizedImage> {
  return normalizeImage(input, { ...SPEC[kind], maxUpload: COMPANY_IMAGE_MAX_UPLOAD, tooBig: COMPANY_IMAGE_TOO_BIG });
}
