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
    "Chuyên viên Digital Marketing với hơn 3 năm kinh nghiệm triển khai quảng cáo trả phí và nội dung đa kênh. Thế mạnh là tối ưu chi phí trên Facebook Ads, đọc số liệu GA4 và biến báo cáo thành quyết định cho đội ngũ. Mong muốn đóng góp vào đội marketing hướng tới tăng trưởng bền vững.",
    "Định hướng phát triển ở vị trí Chuyên viên Digital Marketing, có nền tảng Marketing và kinh nghiệm chạy quảng cáo thực tế.",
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
      title: "Chuyên viên Digital Marketing",
      period: "07/2022 - nay",
      location: "Hà Nội",
      bullets: [
        "Lên kế hoạch và chạy quảng cáo Facebook Ads, Google Ads cho nhiều nhãn hàng thuộc nhóm tiêu dùng.",
        "Theo dõi chỉ số trên GA4, làm báo cáo tuần bằng Looker Studio cho quản lý trực tiếp.",
        "Phối hợp đội nội dung viết bài chuẩn SEO và chuẩn bị thông điệp cho từng chiến dịch.",
        "Thử nghiệm A/B nhiều mẫu quảng cáo để chọn phương án hiệu quả nhất.",
      ],
    },
    {
      company: "Công ty Mẫu B",
      title: "Nhân viên Marketing",
      period: "01/2021 - 06/2022",
      location: "Hà Nội",
      bullets: [
        "Triển khai chiến dịch email marketing và chăm sóc khách hàng cũ.",
        "Tổng hợp số liệu đối thủ hằng tháng và đề xuất điều chỉnh kế hoạch nội dung.",
        "Quản lý lịch đăng bài trên các kênh mạng xã hội của thương hiệu.",
      ],
    },
    {
      company: "Công ty Mẫu C",
      title: "Thực tập sinh Marketing",
      period: "06/2020 - 12/2020",
      location: "",
      bullets: [
        "Hỗ trợ chuẩn bị tài liệu và số liệu cho các buổi họp kế hoạch.",
        "Cập nhật dữ liệu khách hàng tiềm năng vào hệ thống.",
      ],
    },
  ],
  projects: [
    {
      name: "Dự án mẫu: Ra mắt dòng sản phẩm mới",
      role: "Thành viên",
      link: "",
      bullets: [
        "Xây dựng kế hoạch nội dung cho trang thương hiệu trong giai đoạn ra mắt.",
        "Phối hợp thiết kế và kinh doanh để thống nhất thông điệp trên mọi kênh.",
      ],
    },
    {
      name: "Dự án mẫu: Chương trình tri ân khách hàng",
      role: "Phụ trách nội dung",
      link: "",
      bullets: ["Lên ý tưởng và theo dõi kết quả của chuỗi bài đăng theo chủ đề."],
    },
  ],
  education: [
    {
      school: "Trường Đại học Mẫu",
      major: "Marketing",
      degree: "Cử nhân",
      period: "2016 - 2020",
      gpa: "",
      honors: "",
    },
    {
      school: "Trung tâm Đào tạo Mẫu",
      major: "Digital Marketing",
      degree: "Chứng nhận",
      period: "2021",
      gpa: "",
      honors: "",
    },
  ],
  skillGroups: [
    { title: "Quảng cáo", items: ["Facebook Ads", "Google Ads", "TikTok Ads"] },
    { title: "Phân tích", items: ["GA4", "Looker Studio", "Excel"] },
    { title: "Nội dung", items: ["SEO cơ bản", "Viết quảng cáo", "Email marketing"] },
    { title: "Công cụ", items: ["Canva", "Notion", "Trello"] },
  ],
  languages: [
    { name: "Tiếng Anh", level: "Đọc hiểu tài liệu chuyên ngành" },
    { name: "Tiếng Trung", level: "Giao tiếp cơ bản" },
  ],
  certificates: [
    { name: "Chứng chỉ mẫu về quảng cáo trả phí", issuer: "Tổ chức mẫu", year: "2023" },
    { name: "Chứng chỉ mẫu về phân tích dữ liệu", issuer: "Tổ chức mẫu", year: "2022" },
    { name: "Chứng chỉ mẫu về nội dung số", issuer: "Tổ chức mẫu", year: "2021" },
  ],
  activities: [
    { name: "Câu lạc bộ mẫu", role: "Thành viên", bullets: ["Tổ chức hai buổi chia sẻ về marketing cho sinh viên."] },
    { name: "Chương trình thiện nguyện mẫu", role: "Tình nguyện viên", bullets: [] },
  ],
};
