import { describe, expect, it, vi } from "vitest";
import { FIELDS } from "../../prisma/seed/catalog";

/* Ngành của trang việc làm là danh mục cố định: không đọc bảng FieldCategory (Admin sửa ở đó không đổi trang việc làm). */

const fieldCategory = vi.fn(() => {
  throw new Error("trang việc làm không được đọc FieldCategory");
});
vi.mock("@/lib/db", () => ({
  db: {
    province: { findMany: async () => [{ slug: "ha-noi", name: "Hà Nội", region: "NORTH", isRemote: false }] },
    fieldCategory: { findMany: () => fieldCategory() },
  },
}));

import { JOB_FIELDS, getJobCatalog } from "@/server/jobboard";

describe("danh mục ngành cố định của trang việc làm", () => {
  it("có đúng 16 ngành của bộ seed, theo thứ tự cố định, slug không trùng", () => {
    expect(JOB_FIELDS).toHaveLength(16);
    expect(JOB_FIELDS.map((f) => f.slug)).toEqual(FIELDS.map((f) => f.slug));
    expect(new Set(JOB_FIELDS.map((f) => f.slug)).size).toBe(JOB_FIELDS.length);
    for (const f of JOB_FIELDS) expect(Object.keys(f).sort()).toEqual(["name", "slug"]);
  });

  it("getJobCatalog trả danh mục cố định và không truy vấn FieldCategory", async () => {
    const catalog = await getJobCatalog();
    expect(catalog.fields).toEqual(JOB_FIELDS);
    expect(catalog.provinces.map((p) => p.slug)).toEqual(["ha-noi"]);
    expect(fieldCategory).not.toHaveBeenCalled();
  });
});
