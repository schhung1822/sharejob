import { describe, expect, it } from "vitest";
import {
  DEFAULT_POST_TEMPLATES,
  POST_DISCLOSURE,
  buildPosts,
  fillPostTemplate,
  type PostJob,
} from "@/lib/referral-post";

const job: PostJob = {
  title: "Kỹ thuật viên điện",
  company: "Công ty A",
  salaryMin: 10,
  salaryMax: 15,
  places: ["Bắc Ninh"],
  deadline: null,
};
const link = "https://sharejob.vn/gt/abc";

describe("bài đăng mẫu cho link giới thiệu", () => {
  it("luôn có link và câu công khai quan hệ cộng tác viên", () => {
    for (const p of buildPosts(DEFAULT_POST_TEMPLATES, job, link)) {
      expect(p.text).toContain(link);
      expect(p.text).toContain(POST_DISCLOSURE);
      expect(p.text).not.toContain("{{");
    }
  });

  it("dòng thiếu dữ liệu thì bỏ cả dòng, không điền chữ thay thế", () => {
    const text = fillPostTemplate("Tuyển {{viTri}}\nHạn: {{han}}\nNơi làm: {{noiLam}}", { ...job, places: [] }, link);
    expect(text).toBe(`Tuyển Kỹ thuật viên điện\n${link}\n\n${POST_DISCLOSURE}`);
  });

  it("mẫu để trống thì dùng mẫu mặc định; biến lạ bị bỏ cả dòng", () => {
    const [facebook] = buildPosts({ facebook: "", zalo: "x", linkedin: "y" }, job, link);
    expect(facebook!.text).toContain("Công ty A đang tuyển Kỹ thuật viên điện");
    expect(fillPostTemplate("A {{khongCo}}\nB", job, link)).toBe(`B\n${link}\n\n${POST_DISCLOSURE}`);
  });
});
