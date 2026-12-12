import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { LOGO_MAX_STORED_BYTES, LOGO_MAX_UPLOAD_BYTES, LOGO_SIZE, jobLogoUrl, sniffLogoFormat } from "@/lib/job-logo";
import { normalizeLogo, readLogoChange } from "@/server/jobposting/logo";

const bytes = (...b: number[]) => new Uint8Array(b);

/** Ảnh thử nhỏ dựng bằng chính sharp. */
async function image(
  width: number,
  height: number,
  format: "png" | "jpeg" | "webp" | "gif",
  opts: { alpha?: boolean; color?: string } = {},
) {
  const base = sharp({
    create: {
      width,
      height,
      channels: opts.alpha ? 4 : 3,
      background: opts.alpha ? { r: 0, g: 0, b: 0, alpha: 0 } : (opts.color ?? "#d6303c"),
    },
  });
  return base[format]().toBuffer();
}

describe("nhận dạng định dạng logo theo nội dung file", () => {
  it("nhận PNG, JPEG, WebP theo chữ ký đầu file", async () => {
    expect(sniffLogoFormat(await image(8, 8, "png"))).toBe("png");
    expect(sniffLogoFormat(await image(8, 8, "jpeg"))).toBe("jpeg");
    expect(sniffLogoFormat(await image(8, 8, "webp"))).toBe("webp");
  });

  it("từ chối GIF, SVG, HTML, file rỗng và RIFF không phải WebP", async () => {
    expect(sniffLogoFormat(await image(8, 8, "gif"))).toBeNull();
    expect(
      sniffLogoFormat(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')),
    ).toBeNull();
    expect(sniffLogoFormat(new TextEncoder().encode("<!doctype html><script>alert(1)</script>"))).toBeNull();
    expect(sniffLogoFormat(bytes())).toBeNull();
    expect(sniffLogoFormat(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45))).toBeNull(); // WAVE
  });

  it("không tin chữ ký thiếu: chỉ vài byte đầu của PNG vẫn chưa đủ", () => {
    expect(sniffLogoFormat(bytes(0x89, 0x50, 0x4e, 0x47))).toBeNull();
  });
});

describe("chuẩn hoá logo ở máy chủ", () => {
  it("ảnh bất kỳ → WebP vuông 256×256, không còn metadata", async () => {
    const input = await sharp({ create: { width: 900, height: 300, channels: 3, background: "#1c6fd2" } })
      .withMetadata({
        exif: { IFD0: { Make: "PhoneMaker" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "21/1 1/1 30/1" } },
      })
      .jpeg()
      .toBuffer();
    const out = await normalizeLogo(input);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("webp");
    expect([meta.width, meta.height]).toEqual([LOGO_SIZE, LOGO_SIZE]);
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(out.length).toBeLessThanOrEqual(LOGO_MAX_STORED_BYTES);
  });

  it("logo ngang được đặt giữa ô vuông, phần thừa là nền trắng", async () => {
    const out = await normalizeLogo(await image(600, 200, "png", { color: "#000000" }));
    const { data, info } = await sharp(out).raw().toBuffer({ resolveWithObject: true });
    const px = (x: number, y: number) => [
      ...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3),
    ];
    // Góc trên trái nằm trong phần chừa trắng, tâm ảnh là màu logo
    expect(px(2, 2).every((v) => v > 245)).toBe(true);
    expect(px(128, 128).every((v) => v < 20)).toBe(true);
  });

  it("nền trong suốt chuyển thành trắng", async () => {
    const out = await normalizeLogo(await image(200, 200, "png", { alpha: true }));
    expect((await sharp(out).metadata()).hasAlpha).toBe(false);
    const { data, info } = await sharp(out).raw().toBuffer({ resolveWithObject: true });
    for (const [x, y] of [
      [0, 0],
      [128, 128],
      [255, 255],
    ]) {
      const i = (y * info.width + x) * info.channels;
      expect([...data.subarray(i, i + 3)].every((v) => v > 245)).toBe(true);
    }
  });

  it("nhận PNG và WebP", async () => {
    await expect(normalizeLogo(await image(100, 100, "png"))).resolves.toBeInstanceOf(Buffer);
    await expect(normalizeLogo(await image(100, 100, "webp"))).resolves.toBeInstanceOf(Buffer);
  });

  it("xoay theo EXIF trước khi đặt vào ô", async () => {
    // Ảnh ngang 400×100: cạnh trái đỏ, cạnh phải xanh; EXIF xoay 90° nên sau xoay thành ảnh đứng
    const left = await sharp({ create: { width: 200, height: 100, channels: 3, background: "#ff0000" } })
      .png()
      .toBuffer();
    const right = await sharp({ create: { width: 200, height: 100, channels: 3, background: "#0000ff" } })
      .png()
      .toBuffer();
    const input = await sharp({ create: { width: 400, height: 100, channels: 3, background: "#ffffff" } })
      .composite([
        { input: left, left: 0, top: 0 },
        { input: right, left: 200, top: 0 },
      ])
      .withMetadata({ orientation: 6 })
      .jpeg({ quality: 100 })
      .toBuffer();
    const out = await normalizeLogo(input);
    const { data, info } = await sharp(out).raw().toBuffer({ resolveWithObject: true });
    const at = (x: number, y: number) => [
      ...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3),
    ];
    // Xoay 90° theo chiều kim đồng hồ: cạnh trái (đỏ) lên trên, cạnh phải (xanh) xuống dưới
    expect(at(128, 40)[0]).toBeGreaterThan(200);
    expect(at(128, 40)[2]).toBeLessThan(80);
    expect(at(128, 216)[2]).toBeGreaterThan(200);
    expect(at(128, 216)[0]).toBeLessThan(80);
  });

  it("từ chối SVG, GIF và file không phải ảnh dù khai là image/png", async () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>');
    await expect(normalizeLogo(svg)).rejects.toThrow(/PNG, JPG hoặc WebP/);
    await expect(normalizeLogo(await image(100, 100, "gif"))).rejects.toThrow(/PNG, JPG hoặc WebP/);
    await expect(normalizeLogo(new TextEncoder().encode("MZ. không phải ảnh"))).rejects.toThrow(/PNG, JPG hoặc WebP/);
  });

  it("từ chối file có chữ ký PNG nhưng nội dung hỏng", async () => {
    const broken = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8]);
    await expect(normalizeLogo(broken)).rejects.toThrow(/Không đọc được ảnh/);
  });

  it("từ chối ảnh quá lớn, rỗng hoặc quá nhỏ", async () => {
    await expect(normalizeLogo(new Uint8Array(LOGO_MAX_UPLOAD_BYTES + 1))).rejects.toThrow(/tối đa 800 KB/);
    await expect(normalizeLogo(new Uint8Array(0))).rejects.toThrow(/trống/);
    await expect(normalizeLogo(await image(20, 20, "png"))).rejects.toThrow(/quá nhỏ/);
  });

  it("ảnh nhiễu phức tạp: ra file nhỏ hơn giới hạn lưu hoặc bị từ chối rõ ràng, không bao giờ lưu file lớn", async () => {
    const w = 350;
    const noise = Buffer.alloc(w * w * 3);
    for (let i = 0; i < noise.length; i++) noise[i] = (i * 2654435761) % 251;
    const png = await sharp(noise, { raw: { width: w, height: w, channels: 3 } })
      .png()
      .toBuffer();
    expect(png.length).toBeLessThan(LOGO_MAX_UPLOAD_BYTES);
    const result = await normalizeLogo(png).then(
      (buf) => buf,
      (e: Error) => e,
    );
    if (Buffer.isBuffer(result)) expect(result.length).toBeLessThanOrEqual(LOGO_MAX_STORED_BYTES);
    else expect(result.message).toMatch(/quá phức tạp/);
  });
});

describe("đọc phần logo của form đăng tin", () => {
  const form = (entries: Record<string, string | Blob>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(entries)) fd.set(k, v);
    return fd;
  };

  it("không đổi, hoặc giá trị lạ → giữ nguyên", async () => {
    await expect(readLogoChange(form({}))).resolves.toEqual({ kind: "keep" });
    await expect(readLogoChange(form({ logoChange: "keep" }))).resolves.toEqual({ kind: "keep" });
    await expect(readLogoChange(form({ logoChange: "bất kỳ" }))).resolves.toEqual({ kind: "keep" });
  });

  it("xoá logo", async () => {
    await expect(readLogoChange(form({ logoChange: "remove" }))).resolves.toEqual({ kind: "remove" });
  });

  it("thay logo: chuẩn hoá file tải lên, bỏ qua Content-Type do trình duyệt khai", async () => {
    const png = await image(300, 300, "png");
    const file = new File([new Uint8Array(png)], "logo.exe", { type: "application/x-msdownload" });
    const r = await readLogoChange(form({ logoChange: "set", logo: file }));
    expect(r.kind).toBe("set");
    if (r.kind === "set") expect((await sharp(r.data).metadata()).format).toBe("webp");
  });

  it("thay logo nhưng thiếu file, file rỗng, file quá lớn hoặc không phải ảnh → báo lỗi tại ô logo", async () => {
    await expect(readLogoChange(form({ logoChange: "set" }))).rejects.toMatchObject({
      fieldErrors: { logo: expect.any(String) },
    });
    await expect(readLogoChange(form({ logoChange: "set", logo: new File([], "a.png") }))).rejects.toMatchObject({
      fieldErrors: { logo: expect.any(String) },
    });
    const big = new File([new Uint8Array(LOGO_MAX_UPLOAD_BYTES + 1)], "a.png", { type: "image/png" });
    await expect(readLogoChange(form({ logoChange: "set", logo: big }))).rejects.toMatchObject({
      fieldErrors: { logo: expect.stringContaining("800 KB") },
    });
    const text = new File(["<svg/>"], "a.svg", { type: "image/svg+xml" });
    await expect(readLogoChange(form({ logoChange: "set", logo: text }))).rejects.toMatchObject({
      fieldErrors: { logo: expect.stringContaining("PNG, JPG") },
    });
  });
});

describe("địa chỉ ảnh logo", () => {
  it("kèm mã phiên bản theo thời điểm tải lên", () => {
    const at = new Date("2026-12-12T01:02:03.456Z");
    expect(jobLogoUrl("nhan-vien-abc", at)).toBe(`/api/viec-lam/logo/nhan-vien-abc?v=${at.getTime()}`);
    expect(jobLogoUrl("nhan-vien-abc", new Date(at.getTime() + 1))).not.toBe(jobLogoUrl("nhan-vien-abc", at));
  });
});
