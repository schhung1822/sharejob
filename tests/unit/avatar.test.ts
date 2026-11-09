import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { AVATAR_SIZE, compressAvatar } from "@/server/profile/avatar";

const toDataUrl = (buf: Buffer, mime: string) => `data:${mime};base64,${buf.toString("base64")}`;

async function photo(width: number, height: number, format: "jpeg" | "png" = "jpeg") {
  // Ảnh có nhiễu để không nén được quá dễ (giống ảnh chụp thật) + EXIF có GPS
  const noise = Buffer.alloc(width * height * 3);
  for (let i = 0; i < noise.length; i++) noise[i] = (i * 2654435761) % 251;
  const img = sharp(noise, { raw: { width, height, channels: 3 } }).withMetadata({
    exif: {
      IFD0: { Make: "PhoneMaker", Model: "Model X" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "21/1 1/1 30/1" },
    },
  });
  return format === "jpeg" ? img.jpeg({ quality: 95 }).toBuffer() : img.png().toBuffer();
}

describe("nén ảnh đại diện ở máy chủ", () => {
  it("ảnh điện thoại lớn → WebP 400×400, nhỏ hơn nhiều, không còn EXIF/GPS", async () => {
    const input = await photo(3000, 2000);
    const out = await compressAvatar(toDataUrl(input, "image/jpeg"));
    expect(out.startsWith("data:image/webp;base64,")).toBe(true);
    const buf = Buffer.from(out.split(",")[1], "base64");
    const meta = await sharp(buf).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(AVATAR_SIZE);
    expect(meta.height).toBe(AVATAR_SIZE);
    expect(meta.exif).toBeUndefined();
    expect(buf.length).toBeLessThan(input.length / 10);
  });

  it("chấp nhận PNG", async () => {
    const out = await compressAvatar(toDataUrl(await photo(800, 800, "png"), "image/png"));
    expect(out.startsWith("data:image/webp;base64,")).toBe(true);
  });

  it("từ chối dữ liệu không phải ảnh dù khai là image/jpeg", async () => {
    await expect(compressAvatar(toDataUrl(Buffer.from("<svg onload=alert(1)>"), "image/jpeg"))).rejects.toThrow();
  });

  it("từ chối định dạng không cho phép", async () => {
    await expect(compressAvatar("data:image/svg+xml;base64,PHN2Zz4=")).rejects.toThrow(/PNG, JPG hoặc WEBP/);
  });
});
