import { formatDate, formatSalaryRange } from "@/lib/format";

/**
 * Bài đăng mẫu cho link giới thiệu (phần thuần). Mẫu sửa ở Admin › Cài đặt › Cộng tác viên; dữ liệu chỉ lấy từ tin
 * đang tuyển. Câu nói rõ người đăng là cộng tác viên có thể nhận hoa hồng luôn được thêm vào cuối (quan hệ lợi ích phải
 * công khai), nên không nằm trong mẫu để tránh bị xoá nhầm.
 */

export const POST_CHANNELS = [
  { id: "facebook", label: "Facebook" },
  { id: "zalo", label: "Zalo" },
  { id: "linkedin", label: "LinkedIn" },
] as const;
export type PostChannel = (typeof POST_CHANNELS)[number]["id"];

export const POST_DISCLOSURE =
  "Mình là cộng tác viên giới thiệu trên sharejob.vn và có thể nhận hoa hồng nếu bạn đi làm. Ứng tuyển hoàn toàn miễn phí.";

/** Biến dùng được trong mẫu - hiện trong phần gợi ý ở Admin. */
export const POST_VARIABLES = "{{viTri}}, {{congTy}}, {{luong}}, {{noiLam}}, {{han}}, {{link}}";

export const DEFAULT_POST_TEMPLATES: Record<PostChannel, string> = {
  facebook: `📢 {{congTy}} đang tuyển {{viTri}}
💰 Mức lương: {{luong}}
📍 Nơi làm việc: {{noiLam}}
⏰ Hạn nộp: {{han}}

Xem mô tả và ứng tuyển tại: {{link}}`,
  zalo: `Bạn ơi, {{congTy}} đang tuyển {{viTri}}.
Lương: {{luong}} · Nơi làm: {{noiLam}}.
Nếu bạn quan tâm, xem tin ở đây nhé: {{link}}`,
  linkedin: `{{congTy}} đang tìm {{viTri}}.

Mức lương: {{luong}}
Địa điểm: {{noiLam}}
Hạn nộp hồ sơ: {{han}}

Chi tiết và ứng tuyển: {{link}}`,
};

export type PostJob = {
  title: string;
  company: string;
  salaryMin: number | null;
  salaryMax: number | null;
  places: string[];
  deadline: Date | null;
};

/** Thay biến; dòng có biến không có dữ liệu thì bỏ cả dòng, không điền chữ thay thế. Luôn có link và câu công khai. */
export function fillPostTemplate(template: string, job: PostJob, link: string): string {
  const values: Record<string, string> = {
    viTri: job.title,
    congTy: job.company,
    luong: formatSalaryRange(job.salaryMin, job.salaryMax),
    noiLam: job.places.join(", "),
    han: job.deadline ? formatDate(job.deadline) : "",
    link,
  };
  const lines = template
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .flatMap((line) => {
      const names = [...line.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]!);
      if (names.some((n) => !values[n])) return [];
      return [line.replace(/\{\{(\w+)\}\}/g, (_m, n: string) => values[n] ?? "")];
    });
  let text = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text.includes(link)) text = `${text}\n${link}`.trim();
  return `${text}\n\n${POST_DISCLOSURE}`;
}

export function buildPosts(templates: Record<PostChannel, string>, job: PostJob, link: string) {
  return POST_CHANNELS.map((c) => ({
    id: c.id,
    label: c.label,
    text: fillPostTemplate(templates[c.id] || DEFAULT_POST_TEMPLATES[c.id], job, link),
  }));
}
export type ReferralPost = ReturnType<typeof buildPosts>[number];
