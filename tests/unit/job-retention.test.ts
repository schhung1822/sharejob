import { describe, expect, it } from "vitest";
import { settingSchemas } from "@/server/settings";
import { emptyEmployerWhere, jobRetentionCutoff, postingRetentionWhere } from "@/server/jobposting/retention";

const NOW = new Date("2026-12-12T02:15:00Z");
const DAY = 86_400_000;

describe("thời hạn lưu tin tuyển dụng (jobs.retentionDays)", () => {
  it("mặc định 180 ngày, từ 1 đến 3650 (chính sách luôn nêu số ngày nên không có chế độ tắt)", () => {
    const parse = (v: unknown) => settingSchemas.jobs.safeParse({ retentionDays: v });
    expect(settingSchemas.jobs.parse({}).retentionDays).toBe(180);
    expect(parse(1).success).toBe(true);
    expect(parse(0).success).toBe(false);
    expect(parse(3650).success).toBe(true);
    expect(parse(3651).success).toBe(false);
    expect(parse(-1).success).toBe(false);
    expect(parse(1.5).success).toBe(false);
  });

  it("mốc cắt = hôm nay trừ số ngày; 0 hoặc giá trị lạ thì không xoá gì", () => {
    expect(jobRetentionCutoff(NOW, 180)?.getTime()).toBe(NOW.getTime() - 180 * DAY);
    expect(jobRetentionCutoff(NOW, 1)?.getTime()).toBe(NOW.getTime() - DAY);
    expect(jobRetentionCutoff(NOW, 0)).toBeNull();
    expect(jobRetentionCutoff(NOW, -5)).toBeNull();
    expect(jobRetentionCutoff(NOW, Number.NaN)).toBeNull();
  });

  it("chọn tin đã đóng / bị từ chối / chờ duyệt bị bỏ quên theo lúc cập nhật cuối, tin đang hiển thị theo hạn", () => {
    const cut = jobRetentionCutoff(NOW, 180)!;
    const where = postingRetentionWhere(cut);
    expect(where).toEqual({
      OR: [
        { status: { in: ["CLOSED", "REJECTED", "PENDING"] }, updatedAt: { lt: cut } },
        { status: "PUBLISHED", deadline: { lt: cut } },
      ],
    });
    // Tin đang hiển thị (PUBLISHED) chỉ bị xoá theo hạn hiển thị, không theo lần cập nhật cuối
    expect(JSON.stringify(where.OR)).toContain('"status":"PUBLISHED","deadline"');
  });

  it("chỉ xoá công ty không còn tin và đã tạo trước hôm qua; hồ sơ xác minh đã lưu chỉ xoá khi quá hạn lưu", () => {
    const cutoff = new Date(NOW.getTime() - 180 * DAY);
    expect(emptyEmployerWhere(NOW, cutoff)).toEqual({
      createdAt: { lt: new Date(NOW.getTime() - DAY) },
      postings: { none: {} },
      OR: [{ profileSavedAt: null }, { profileSavedAt: { lt: cutoff } }],
      // Trang giới thiệu đang hiển thị thì giữ công ty; bản chưa hiển thị chỉ xoá khi quá hạn lưu
      profile: null,
    });
  });
});
