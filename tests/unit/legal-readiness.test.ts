import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { closedByDocs, featureRequirements, type Published, type ReadinessSwitches } from "@/server/legal/readiness";

const ALL_ON: ReadinessSwitches = {
  jobs: {
    cvUploadEnabled: true,
    companyPageEnabled: true,
    aiDraftEnabled: true,
    aiDraftLinkEnabled: true,
    staffEscalateHours: 72,
    responseBadgeEnabled: true,
  },
  cvReview: { enabled: true, fileUploadEnabled: true },
  accountVerification: { phoneEnabled: true },
  identity: { householdEnabled: true, collaboratorEnabled: true },
  collaborator: { enabled: true, jobAlertEnabled: true, jobAlertEmailEnabled: true },
  headhunt: { enabled: true },
  payout: { enabled: true },
  recruiting: { requestEnabled: true, onBehalfEnabled: true, orderEnabled: true },
  partners: { reportEnabled: true },
  talentPool: { enabled: true },
  cvImport: { enabled: true, classifyEnabled: true },
  tracking: true,
};

const ALL_OFF: ReadinessSwitches = {
  jobs: {
    cvUploadEnabled: false,
    companyPageEnabled: false,
    aiDraftEnabled: false,
    aiDraftLinkEnabled: false,
    staffEscalateHours: 0,
    responseBadgeEnabled: false,
  },
  cvReview: { enabled: false, fileUploadEnabled: false },
  accountVerification: { phoneEnabled: false },
  identity: { householdEnabled: false, collaboratorEnabled: false },
  collaborator: { enabled: false, jobAlertEnabled: true, jobAlertEmailEnabled: true },
  headhunt: { enabled: false },
  payout: { enabled: false },
  recruiting: { requestEnabled: false, onBehalfEnabled: false, orderEnabled: false },
  partners: { reportEnabled: false },
  talentPool: { enabled: false },
  cvImport: { enabled: false, classifyEnabled: false },
  tracking: false,
};

/** Máy chủ cài mới: seed công bố mọi văn bản ở bản 1.0.0. */
const FRESH: Published = { TERMS: "1.0.0", PRIVACY: "1.0.0", COOKIE: "1.0.0", AI_NOTICE: "1.0.0", MARKETING: "1.0.0" };

/** Số phiên bản ghi ở đầu các tệp văn bản mặc định trong docs/legal. */
function shippedVersions(): Published {
  const version = (file: string) =>
    readFileSync(path.join(process.cwd(), "docs/legal", file), "utf8").match(/^version:\s*([\d.]+)/m)![1];
  return {
    TERMS: version("terms-of-service.md"),
    PRIVACY: version("privacy-policy.md"),
    COOKIE: version("cookie-policy.md"),
    AI_NOTICE: version("ai-notice.md"),
    MARKETING: version("marketing-policy.md"),
  };
}

const labels = (p: Published, s: ReadinessSwitches) =>
  closedByDocs(p, featureRequirements(s)).features.map((f) => f.label);

describe("tính năng bị đóng vì văn bản pháp lý", () => {
  it("cài mới: báo nộp hồ sơ và xác minh doanh nghiệp đang đóng, dù mọi công tắc tuỳ chọn đều tắt", () => {
    const closed = labels(FRESH, ALL_OFF);
    expect(closed).toContain("Ứng viên nộp hồ sơ ứng tuyển");
    expect(closed).toContain("Xác minh doanh nghiệp (chưa mở thì không duyệt được tin)");
    // Tính năng đang tắt không bị nhắc
    expect(closed).not.toContain("Rút tiền hoa hồng");
    expect(closed).not.toContain("Chương trình cộng tác viên");
  });

  it("mỗi văn bản chỉ nêu mức cao nhất còn thiếu", () => {
    const { docs } = closedByDocs(FRESH, featureRequirements(ALL_ON));
    expect(docs.map((d) => d.type)).toEqual(["TERMS", "PRIVACY", "COOKIE", "AI_NOTICE", "MARKETING"]);
    // Email báo việc mới của cộng tác viên là tính năng duy nhất có mốc ở Chính sách gửi tin
    expect(docs.find((d) => d.type === "MARKETING")?.need).toBe("1.12.0");
    expect(docs.find((d) => d.type === "PRIVACY")).toEqual({ type: "PRIVACY", have: "1.0.0", need: "2.11.0" });
    expect(docs.find((d) => d.type === "COOKIE")?.need).toBe("1.4.0");
  });

  it("công bố đúng các bản đang có trong docs/legal thì không còn gì đóng", () => {
    expect(labels(shippedVersions(), ALL_ON)).toEqual([]);
  });

  it("chưa công bố văn bản nào thì ghi rõ là chưa có", () => {
    const { docs } = closedByDocs({}, featureRequirements(ALL_OFF));
    expect(docs.every((d) => d.have === null)).toBe(true);
  });

  it("mọi mốc phiên bản khai trong mã đều được tính (thêm mốc mới thì thêm vào readiness.ts)", () => {
    const root = path.join(process.cwd(), "src");
    const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter(
      (f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"),
    );
    const declared = new Set<string>();
    for (const f of files)
      for (const m of readFileSync(path.join(root, f), "utf8").matchAll(
        /export const ([A-Z_]+_MIN_(?:[A-Z]+_)?VERSIONS?)\b/g,
      ))
        declared.add(m[1]);
    const readiness = readFileSync(path.join(root, "server/legal/readiness.ts"), "utf8");
    expect(declared.size).toBeGreaterThan(15);
    expect([...declared].filter((name) => !readiness.includes(name))).toEqual([]);
  });
});
