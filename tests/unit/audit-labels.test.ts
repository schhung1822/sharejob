import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { auditActionLabel } from "@/lib/audit-labels";

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );

describe("tên hành động trong nhật ký kiểm toán", () => {
  it("mã viết thẳng trong mã nguồn đều có tên tiếng Việt", () => {
    const codes = new Set<string>();
    for (const file of sources("src")) {
      for (const line of readFileSync(file, "utf8").split("\n")) {
        if (!/\baction:/.test(line)) continue;
        for (const m of line.matchAll(/"([a-zA-Z]+(?:\.[a-zA-Z0-9_]+)+)"/g)) codes.add(m[1]);
      }
    }
    expect(codes.size).toBeGreaterThan(100);
    expect([...codes].filter((c) => !auditActionLabel(c))).toEqual([]);
  });

  it("mã ghép từ biến cũng đọc được; mã lạ thì để nguyên", () => {
    for (const c of [
      "knowledge.role.create",
      "knowledge.company.publish",
      "knowledge.criteria.takedown",
      "catalog.merge",
      "collaborator.suspend",
      "collaborator.payee.replace",
      "companypage.remove",
      "employer.needs_info",
      "recruit.quote",
      "referral.review.reject",
    ])
      expect(auditActionLabel(c)).not.toBeNull();
    expect(auditActionLabel("something.new")).toBeNull();
    expect(auditActionLabel("knowledge.role.fly")).toBeNull();
  });
});
