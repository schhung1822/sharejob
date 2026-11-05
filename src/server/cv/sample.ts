import type { CvContent } from "./types";

/** Hồ sơ MẪU GIẢ - chỉ để xem trước template (admin, thumbnail). Không phải dữ liệu thật. */
export const SAMPLE_CONTENT: CvContent = {
  lang: "vi",
  profile: {
    fullName: "Nguyễn Văn Mẫu",
    targetTitle: "Chuyên viên Digital Marketing",
    workEmail: "ung.vien.mau@example.com",
    phone: "0900 000 000",
    city: "Hà Nội",
    links: { linkedin: "https://linkedin.com/in/vi-du", portfolio: "", github: "" },
    avatar:
      "data:image/svg+xml;base64," +
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#e7e5e4"/><circle cx="50" cy="38" r="18" fill="#a8a29e"/><path d="M18 92c4-20 18-30 32-30s28 10 32 30" fill="#a8a29e"/></svg>`,
      ).toString("base64"),
  },
  headline: "Chuyên viên Digital Marketing · Quảng cáo & Phân tích",
  headlineTpl: "{{profile.targetTitle}}",
  summaries: [
    "3 năm kinh nghiệm Digital Marketing, thế mạnh quảng cáo Facebook Ads và phân tích số liệu GA4.",
    "Định hướng phát triển ở vị trí Chuyên viên Digital Marketing, có nền tảng Marketing.",
  ],
  summaryTpls: [],
  sectionOrder: ["summary", "experience", "projects", "skills", "education", "certificates", "languages", "activities"],
  sectionTitles: {
    summary: "Tóm tắt",
    experience: "Kinh nghiệm làm việc",
    projects: "Dự án",
    skills: "Kỹ năng",
    education: "Học vấn",
    certificates: "Chứng chỉ",
    languages: "Ngoại ngữ",
    activities: "Hoạt động",
  },
  experience: [
    {
      company: "Công ty Mẫu A",
      title: "Nhân viên Digital Marketing",
      period: "07/2022 - nay",
      location: "Hà Nội",
      bullets: [
        "Lên kế hoạch và chạy quảng cáo Facebook Ads cho nhiều nhãn hàng.",
        "Theo dõi chỉ số trên GA4, làm báo cáo tuần bằng Looker Studio.",
        "Phối hợp đội nội dung viết bài chuẩn SEO.",
      ],
    },
    {
      company: "Công ty Mẫu B",
      title: "Thực tập sinh Marketing",
      period: "01/2022 - 06/2022",
      location: "",
      bullets: ["Hỗ trợ triển khai chiến dịch email marketing.", "Tổng hợp số liệu đối thủ hằng tháng."],
    },
  ],
  projects: [
    { name: "Dự án mẫu", role: "Thành viên", link: "", bullets: ["Xây dựng kế hoạch nội dung cho trang thương hiệu."] },
  ],
  education: [
    { school: "Trường Đại học Mẫu", major: "Marketing", degree: "Cử nhân", period: "2018 - 2022", gpa: "", honors: "" },
  ],
  skillGroups: [
    { title: "Quảng cáo", items: ["Facebook Ads", "Google Ads"] },
    { title: "Phân tích", items: ["GA4", "Looker Studio", "Excel"] },
  ],
  languages: [{ name: "Tiếng Anh", level: "Đọc hiểu tài liệu" }],
  certificates: [{ name: "Chứng chỉ mẫu", issuer: "Tổ chức mẫu", year: "2023" }],
  activities: [{ name: "Câu lạc bộ mẫu", role: "Thành viên", bullets: [] }],
};
