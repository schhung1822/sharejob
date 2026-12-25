import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getJobBySlug = vi.fn();
const jobsAreSample = vi.fn();
const findFirst = vi.fn();
vi.mock("@/server/jobboard", () => ({ getJobBySlug, jobsAreSample }));
vi.mock("@/lib/db", () => ({ db: { jobPostingLogo: { findFirst } } }));

const { GET } = await import("@/app/api/viec-lam/anh-chia-se/[slug]/route");

const job = (over: Record<string, unknown> = {}) => ({
  slug: "ky-su-backend",
  title: "Kỹ sư Backend",
  company: { name: "Công ty Thử Nghiệm", logo: null },
  field: { slug: "cong-nghe-thong-tin", name: "Công nghệ thông tin" },
  provinces: [{ slug: "ha-noi", name: "Hà Nội" }],
  salaryMin: 20,
  salaryMax: 30,
  ...over,
});
const call = (slug = "ky-su-backend") => GET({} as never, { params: Promise.resolve({ slug }) });

async function pixels(res: Response) {
  const buf = Buffer.from(await res.arrayBuffer());
  const meta = await sharp(buf).metadata();
  return { size: [meta.width, meta.height], buf };
}

describe("ảnh xem trước khi chia sẻ tin", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    jobsAreSample.mockResolvedValue(false);
  });

  it("dựng ảnh 1200x630 cho tin đang hiển thị", async () => {
    getJobBySlug.mockResolvedValue(job());
    const res = await call();
    expect(res.status).toBe(200);
    expect((await pixels(res)).size).toEqual([1200, 630]);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("dùng logo người đăng tải lên (WebP)", async () => {
    const data = await sharp({ create: { width: 256, height: 256, channels: 3, background: "#ff0000" } })
      .webp()
      .toBuffer();
    findFirst.mockResolvedValue({ data });
    getJobBySlug.mockResolvedValue(job({ company: { name: "ABC", logo: "/api/viec-lam/logo/ky-su-backend?v=1" } }));
    const { buf } = await pixels(await call());
    // Giữa ô logo ở góc trên trái phải là màu của logo
    const { data: px } = await sharp(buf)
      .extract({ left: 110, top: 102, width: 1, height: 1 })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(px[0]).toBeGreaterThan(230);
    expect(px[1]).toBeLessThan(30);
  });

  it("logo lỗi thì vẫn có ảnh", async () => {
    findFirst.mockRejectedValue(new Error("db"));
    getJobBySlug.mockResolvedValue(
      job({
        company: { name: "ABC", logo: "/api/viec-lam/logo/ky-su-backend?v=1" },
        salaryMin: null,
        salaryMax: null,
        provinces: [],
      }),
    );
    const res = await call();
    expect(res.status).toBe(200);
    expect((await pixels(res)).size).toEqual([1200, 630]);
  });

  it("tin minh hoạ, tin không còn và mã lạ trả 404", async () => {
    getJobBySlug.mockResolvedValue(null);
    expect((await call()).status).toBe(404);
    expect((await call("../x")).status).toBe(404);
    jobsAreSample.mockResolvedValue(true);
    getJobBySlug.mockResolvedValue(job());
    expect((await call()).status).toBe(404);
  });
});
