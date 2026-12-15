import { describe, expect, it, vi } from "vitest";
import type { Job } from "@/lib/jobboard";
import { recommendIn } from "@/server/jobboard/query";
import { buildSampleJobs } from "@/server/jobboard/sample";
import { DEFAULT_SURVEYS } from "@/server/survey/defaults";
import { FIELDS } from "../../prisma/seed/catalog";
import { PROVINCES } from "../../prisma/seed/provinces";
import { seedSurveys } from "../../prisma/seed/surveys";

const catalog = {
  provinces: PROVINCES.map((p) => ({ slug: p.slug, name: p.name, region: p.region, isRemote: p.isRemote ?? false })),
  fields: FIELDS.map((f) => ({ slug: f.slug, name: f.name })),
};
const jobs = buildSampleJobs(catalog, new Date("2026-12-02T03:00:00.000Z"));

const make = (over: Partial<Job>): Job => ({ ...jobs[0]!, ...over });

describe("việc phù hợp với khảo sát", () => {
  const it1 = catalog.fields[0]!;
  const it2 = catalog.fields[1]!;
  const hn = catalog.provinces.find((p) => !p.isRemote)!;
  const other = catalog.provinces.filter((p) => !p.isRemote)[1]!;

  it("phải đúng ngành và đúng nơi đã chọn", () => {
    const list = [
      make({ id: "ok", field: it1, provinces: [hn], experienceYears: 0 }),
      make({ id: "sai-nganh", field: it2, provinces: [hn], experienceYears: 0 }),
      make({ id: "sai-noi", field: it1, provinces: [other], experienceYears: 0 }),
    ];
    const r = recommendIn(list, { fields: [it1.slug], provinces: [hn.slug] }, 10);
    expect(r.items.map((j) => j.id)).toEqual(["ok"]);
    expect(r.total).toBe(1);
  });

  it("chọn nhiều ngành, nhiều nơi thì khớp một trong số đó", () => {
    const list = [
      make({ id: "a", field: it1, provinces: [hn], experienceYears: 0 }),
      make({ id: "b", field: it2, provinces: [other], experienceYears: 0 }),
    ];
    const r = recommendIn(list, { fields: [it1.slug, it2.slug], provinces: [hn.slug, other.slug] }, 10);
    expect(r.items.map((j) => j.id).sort()).toEqual(["a", "b"]);
  });

  it("tin toàn quốc (không ghi nơi nào) hợp mọi nơi", () => {
    const r = recommendIn(
      [make({ id: "tq", field: it1, provinces: [], experienceYears: 0 })],
      { fields: [it1.slug], provinces: [hn.slug] },
      10,
    );
    expect(r.total).toBe(1);
  });

  it("không đòi nhiều năm kinh nghiệm hơn mức đã chọn", () => {
    const list = [
      make({ id: "moi", field: it1, provinces: [hn], experienceYears: 0 }),
      make({ id: "2nam", field: it1, provinces: [hn], experienceYears: 2 }),
      make({ id: "5nam", field: it1, provinces: [hn], experienceYears: 5 }),
    ];
    const prefs = { fields: [it1.slug], provinces: [hn.slug] };
    expect(recommendIn(list, { ...prefs, experience: "chua-co" }, 10).items.map((j) => j.id)).toEqual(["moi"]);
    expect(recommendIn(list, { ...prefs, experience: "1-2" }, 10).items.map((j) => j.id)).toEqual(["moi", "2nam"]);
    expect(recommendIn(list, { ...prefs, experience: "tu-5" }, 10).total).toBe(3);
  });

  it("mức lương khớp thì xếp trước, còn lại giữ thứ tự mới nhất trước", () => {
    const list = [
      make({ id: "thap", field: it1, provinces: [hn], experienceYears: 0, salaryMin: 5, salaryMax: 8 }),
      make({ id: "dung", field: it1, provinces: [hn], experienceYears: 0, salaryMin: 15, salaryMax: 20 }),
      make({ id: "khac", field: it1, provinces: [hn], experienceYears: 0, salaryMin: 5, salaryMax: 8 }),
    ];
    const r = recommendIn(list, { fields: [it1.slug], provinces: [hn.slug], salary: "15-25" }, 10);
    expect(r.items.map((j) => j.id)).toEqual(["dung", "thap", "khac"]);
  });

  it("giới hạn số việc trả về nhưng vẫn báo tổng; chưa chọn ngành lẫn nơi thì không gợi ý", () => {
    const many = Array.from({ length: 5 }, (_, i) =>
      make({ id: `j${i}`, field: it1, provinces: [hn], experienceYears: 0 }),
    );
    expect(recommendIn(many, { fields: [it1.slug], provinces: [] }, 2)).toMatchObject({ total: 5 });
    expect(recommendIn(many, { fields: [it1.slug], provinces: [] }, 2).items).toHaveLength(2);
    expect(recommendIn(many, { fields: [], provinces: [], experience: "1-2" }, 5)).toEqual({ items: [], total: 0 });
  });

  it("tin trả về là bản rút gọn, không mang nội dung mô tả", () => {
    const r = recommendIn(
      [make({ field: it1, provinces: [hn], experienceYears: 0 })],
      { fields: [it1.slug], provinces: [] },
      1,
    );
    expect(r.items[0]).not.toHaveProperty("description");
    expect(r.items[0]).not.toHaveProperty("apply");
  });
});

describe("seed khảo sát", () => {
  const fake = (existing: number) => {
    const created: Array<Record<string, unknown>> = [];
    const tx = {
      surveyQuestion: {
        count: vi.fn(async () => existing),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => created.push(data)),
      },
    };
    return { db: { $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)) }, created };
  };

  it("nạp đủ câu hỏi mặc định cho ba vai trò khi bảng còn trống", async () => {
    const { db, created } = fake(0);
    expect(await seedSurveys(db as never)).toEqual({ seeded: true });
    const total = Object.values(DEFAULT_SURVEYS).reduce((n, list) => n + list.length, 0);
    expect(created).toHaveLength(total);
    // đáp án tự nhập có giá trị, đáp án lấy từ danh mục thì để trống; thứ tự tăng dần theo từng vai trò
    const sales = created.find((c) => c.role === "CANDIDATE" && c.key === "stage")!;
    expect((sales.options as Array<{ value: string }>).every((o) => o.value)).toBe(true);
    expect(created.find((c) => c.key === "fields" && c.role === "CANDIDATE")).toMatchObject({
      source: "FIELDS",
      options: [],
    });
    const orders = created.filter((c) => c.role === "EMPLOYER").map((c) => c.sortOrder as number);
    expect([...orders].sort((a, b) => a - b)).toEqual(orders);
  });

  it("không ghi đè khi admin đã có câu hỏi (kể cả đã xoá bớt)", async () => {
    const { db, created } = fake(3);
    expect(await seedSurveys(db as never)).toEqual({ seeded: false });
    expect(created).toHaveLength(0);
  });
});
