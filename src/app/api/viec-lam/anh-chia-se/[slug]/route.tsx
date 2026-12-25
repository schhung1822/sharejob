import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import sharp from "sharp";
import { formatSalaryRange } from "@/lib/format";
import { type Job, jobGroupOf, type JobGroupKey, jobLocationLabel } from "@/lib/jobboard";
import { hasDatabase } from "@/lib/runtime";
import { db } from "@/lib/db";
import { getJobBySlug, jobsAreSample } from "@/server/jobboard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SIZE = { width: 1200, height: 630 };
const MINT = "#8ee9b4";
const FONT_FILES = [
  { subset: "latin", weight: 500 },
  { subset: "vietnamese", weight: 500 },
  { subset: "latin", weight: 700 },
  { subset: "vietnamese", weight: 700 },
] as const;

/** Nhân vật 3D đứng cạnh tên việc, theo nhóm ngành của tin. */
const CHARACTERS: Record<JobGroupKey, string> = {
  sales: "kinh-doanh",
  tech: "ky-su",
  office: "ke-toan",
  marketing: "marketing",
  education: "ke-toan",
  other: "kinh-doanh",
};

const png = (data: Buffer) => `data:image/png;base64,${data.toString("base64")}`;

let assets: Promise<{ fonts: { name: string; data: Buffer; weight: 500 | 700 }[]; logo: string }> | null = null;

/** Phông và logo đọc từ đĩa một lần rồi giữ trong bộ nhớ; đọc lỗi thì lần sau thử lại. */
function loadAssets() {
  assets ??= (async () => {
    const dir = join(process.cwd(), "node_modules", "@fontsource", "inter", "files");
    const [logo, ...fonts] = await Promise.all([
      readFile(join(process.cwd(), "public", "brand", "sharejob-logo-white.png")),
      ...FONT_FILES.map((f) => readFile(join(dir, `inter-${f.subset}-${f.weight}-normal.woff`))),
    ]);
    return {
      logo: png(logo!),
      // Hai bộ ký tự đặt tên khác nhau để chữ có dấu tự lấy từ bộ "vietnamese"
      fonts: fonts.map((data, i) => ({
        name: FONT_FILES[i]!.subset === "latin" ? "Inter" : "InterVn",
        data,
        weight: FONT_FILES[i]!.weight,
      })),
    };
  })().catch((e: unknown) => {
    assets = null;
    throw e;
  });
  return assets;
}

const characters = new Map<string, Promise<string>>();

/** Bộ dựng ảnh không đọc được WebP nên đổi sang PNG một lần rồi giữ lại. */
function loadCharacter(name: string) {
  let found = characters.get(name);
  if (!found) {
    found = sharp(join(process.cwd(), "public", "brand", "avatars", `${name}.webp`))
      .png()
      .toBuffer()
      .then(png);
    found.catch(() => characters.delete(name));
    characters.set(name, found);
  }
  return found;
}

/** Logo công ty của tin (đã duyệt cùng tin). Không có hoặc đọc lỗi thì trả null, ảnh hiện chữ cái đầu. */
async function loadCompanyLogo(job: Job): Promise<string | null> {
  const src = job.company.logo;
  if (!src) return null;
  try {
    const bundled = /^\/brand\/employers\/([a-z0-9-]+\.png)$/.exec(src)?.[1];
    const raw = bundled
      ? await readFile(join(process.cwd(), "public", "brand", "employers", bundled))
      : hasDatabase()
        ? (await db.jobPostingLogo.findFirst({ where: { posting: { slug: job.slug } }, select: { data: true } }))?.data
        : null;
    if (!raw) return null;
    return png(await sharp(raw).resize(176, 176, { fit: "contain", background: "#ffffff" }).png().toBuffer());
  } catch {
    return null;
  }
}

const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/**
 * Ảnh xem trước khi chia sẻ một tin lên mạng xã hội: chỉ có chữ đã công khai trên tin (vị trí, công ty, lương, nơi làm
 * việc). Chỉ tin thật đang hiển thị; tin minh hoạ, tin đã gỡ hay hết hạn trả 404.
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await ctx.params;
  const job = /^[a-z0-9-]{1,100}$/.test(slug) && !(await jobsAreSample()) ? await getJobBySlug(slug) : null;
  if (!job) return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });

  const [{ fonts, logo }, character, companyLogo] = await Promise.all([
    loadAssets(),
    loadCharacter(CHARACTERS[jobGroupOf(job.field.slug)]),
    loadCompanyLogo(job),
  ]);
  const title = cut(job.title, 80);
  const salary = formatSalaryRange(job.salaryMin, job.salaryMax);
  const place = cut(jobLocationLabel(job.provinces), 34);
  const negotiable = job.salaryMin == null && job.salaryMax == null;
  // Nhãn lớn nhất trên ảnh là mức lương; lương thoả thuận thì nhường chỗ cho nơi làm việc
  const [headline, detail] = negotiable && place ? [place, "Lương thoả thuận"] : [salary, place];
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        overflow: "hidden",
        backgroundImage: "linear-gradient(115deg, #00592e 0%, #00703f 38%, #174ea6 100%)",
        color: "#ffffff",
        fontFamily: "Inter, InterVn",
      }}
    >
      {/* Mặt trời xanh bạc hà sau lưng nhân vật */}
      <div
        style={{
          position: "absolute",
          right: -100,
          bottom: -130,
          width: 550,
          height: 550,
          borderRadius: 999,
          background: MINT,
        }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh dựng bằng satori, không phải trang web */}
      <img src={character} width={472} height={590} alt="" style={{ position: "absolute", right: -24, bottom: -16 }} />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: 740,
          padding: "52px 0 52px 60px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              width: 100,
              height: 100,
              borderRadius: 26,
              background: "#ffffff",
              color: "#00703f",
              fontSize: 48,
              fontWeight: 700,
              overflow: "hidden",
            }}
          >
            {companyLogo ? (
              // eslint-disable-next-line @next/next/no-img-element -- ảnh dựng bằng satori, không phải trang web
              <img src={companyLogo} width={84} height={84} alt="" />
            ) : (
              job.company.name.trim().charAt(0).toUpperCase()
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginLeft: 24, width: 600 }}>
            <div style={{ fontSize: 26, fontWeight: 700, color: MINT }}>Đang tuyển</div>
            <div style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.2 }}>{cut(job.company.name, 34)}</div>
          </div>
        </div>
        <div
          style={{
            display: "flex",
            fontSize: title.length > 62 ? 46 : title.length > 48 ? 54 : title.length > 26 ? 66 : 84,
            fontWeight: 700,
            lineHeight: 1.12,
            letterSpacing: -2,
          }}
        >
          {title}
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          <div
            style={{
              display: "flex",
              padding: "10px 32px 14px",
              borderRadius: 24,
              background: MINT,
              color: "#0b2a1b",
              fontSize: headline.length > 18 ? 40 : 54,
              fontWeight: 700,
              letterSpacing: -1,
              transform: "rotate(-2deg)",
            }}
          >
            {headline}
          </div>
          <div style={{ display: "flex", alignItems: "center", marginTop: 28 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- ảnh dựng bằng satori, không phải trang web */}
            <img src={logo} width={216} height={40} alt="" />
            {detail ? <div style={{ marginLeft: 28, fontSize: 28, fontWeight: 500 }}>{detail}</div> : null}
          </div>
        </div>
      </div>
    </div>,
    {
      ...SIZE,
      fonts: fonts.map((f) => ({ ...f, style: "normal" as const })),
      // Tin sửa nội dung thì địa chỉ ảnh đổi (?v=); giữ ngắn để tin bị gỡ không còn ảnh lâu trong bộ nhớ đệm
      headers: { "cache-control": "public, max-age=3600, s-maxage=3600", "x-content-type-options": "nosniff" },
    },
  );
}
