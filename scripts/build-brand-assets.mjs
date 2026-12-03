/**
 * Sinh các bản logo dùng trong giao diện từ file gốc trong public/logo/ (file gốc giữ nguyên, có nhiều viền trống).
 * Chạy lại khi đổi logo: node scripts/build-brand-assets.mjs
 *
 * - public/brand/sharejob-logo.png  logo ngang đã cắt viền, cao 132px (đủ nét cho màn hình 3x ở cỡ hiển thị 28-44px)
 * - public/brand/sharejob-mark.png  biểu tượng vuông 256px nền trong suốt
 * - public/brand/sharejob-og.png    ảnh chia sẻ mạng xã hội 1200x630
 * - src/app/icon.png, src/app/apple-icon.png  favicon và icon màn hình chính (apple cần nền đặc)
 * - public/brand/employers/<slug>.png  logo nhà tuyển dụng cho ô vuông trên thẻ việc làm (xem EMPLOYERS bên dưới)
 * - public/brand/partners/<slug>.png   logo đầy đủ của đối tác cho trang Giới thiệu
 */
import { mkdirSync } from "node:fs";
import sharp from "sharp";

const SRC_LOGO = "public/logo/logo_sharejob.vn.png";
const SRC_MARK = "public/logo/favicon_sharejob.png";
const PAGE_BG = { r: 245, g: 246, b: 248, alpha: 1 }; // --background (nền ghi sáng)
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** Cắt viền trống và xoá các điểm ảnh gần như trong suốt còn sót quanh mép (nhiễu khi tách nền). */
async function cleaned(path) {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 3; i < data.length; i += 4) if (data[i] < 48) data[i] = 0;
  return sharp(data, { raw: info }).trim({ threshold: 1 }).png().toBuffer();
}

const logo = await cleaned(SRC_LOGO);
const mark = await cleaned(SRC_MARK);

await sharp(logo).resize({ height: 132 }).png({ compressionLevel: 9 }).toFile("public/brand/sharejob-logo.png");

const square = (size, pad, background) =>
  sharp(mark)
    .resize({ width: size - pad * 2, height: size - pad * 2, fit: "contain", background: CLEAR })
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: CLEAR })
    .flatten(background ? { background } : false)
    .png({ compressionLevel: 9 });

await square(256, 8).toFile("public/brand/sharejob-mark.png");
await square(256, 8).toFile("src/app/icon.png");
await square(180, 22, { r: 255, g: 255, b: 255 }).toFile("src/app/apple-icon.png");

const ogLogo = await sharp(logo).resize({ width: 820 }).png().toBuffer();
await sharp({ create: { width: 1200, height: 630, channels: 4, background: PAGE_BG } })
  .composite([{ input: ogLogo, gravity: "centre" }])
  .png({ compressionLevel: 9 })
  .toFile("public/brand/sharejob-og.png");

/**
 * Logo các thương hiệu chủ dịch vụ đặt trong public/logo/. `slug` khớp slug công ty trong dữ liệu việc làm.
 * `markWidth`: logo quá dài so với ô vuông (hoặc có chữ trắng chỉ hợp nền tối) thì chỉ lấy phần biểu tượng bên trái,
 * tính theo tỉ lệ chiều cao (1 = hình vuông).
 */
const EMPLOYERS = [
  // Lưu ý: hai file gốc bị đặt tên chéo nhau - dxacodemy.webp là logo iConneX, iconnex.webp là logo DX Academy
  { slug: "iconnex", file: "dxacodemy.webp" },
  { slug: "dx-academy", file: "iconnex.webp" },
  { slug: "kidemy", file: "kidemy.webp", markWidth: 0.96 },
  { slug: "noti-vn", file: "noti.webp", markWidth: 1 },
  { slug: "soict", file: "soict.webp" },
  { slug: "nextgency", file: "nextgency.png", markWidth: 1.04 },
];
mkdirSync("public/brand/employers", { recursive: true });
for (const e of EMPLOYERS) {
  let img = sharp(await cleaned(`public/logo/${e.file}`));
  if (e.markWidth) {
    const { width, height } = await img.metadata();
    img = sharp(
      await img
        .extract({ left: 0, top: 0, width: Math.min(width, Math.round(height * e.markWidth)), height })
        .toBuffer(),
    );
  }
  await img
    .resize({ width: 192, height: 192, fit: "contain", background: CLEAR })
    .png({ compressionLevel: 9 })
    .toFile(`public/brand/employers/${e.slug}.png`);
}

// Logo đầy đủ (không cắt) cho mục "Đối tác của dự án" - khớp PARTNERS trong src/lib/handbook.ts
mkdirSync("public/brand/partners", { recursive: true });
for (const e of EMPLOYERS) {
  await sharp(await cleaned(`public/logo/${e.file}`))
    .resize({ height: 160, width: 520, fit: "inside" })
    .png({ compressionLevel: 9 })
    .toFile(`public/brand/partners/${e.slug}.png`);
}

const meta = await sharp("public/brand/sharejob-logo.png").metadata();
console.log(`logo ${meta.width}x${meta.height} · tỉ lệ ${(meta.width / meta.height).toFixed(3)}`);
