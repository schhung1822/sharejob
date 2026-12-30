/**
 * Nội dung trang đối tác (/doi-tac/...), khai cứng theo yêu cầu của chủ dịch vụ (30/12/2026): không có màn sửa trong
 * Admin. Tên, logo, website và nhãn vai trò lấy từ PARTNERS (src/lib/handbook.ts, dùng chung với trang Giới thiệu).
 *
 * Quy ước: phần "vai trò" chỉ nói điều chủ dịch vụ đã nêu ở trang Giới thiệu; phần "về đối tác" tóm lược từ website của
 * họ (đọc ngày 30/12/2026), không chép số liệu quảng bá, tên người, lời nhận xét hay logo khách hàng.
 *
 * Cả năm trang dùng chung một thiết kế (chủ dịch vụ chọn kiểu của trang noti.vn, 30/12/2026): nền nhạt có quầng sáng,
 * thẻ kính, tiêu đề hai tông. Mỗi đối tác đổi bộ màu (`theme`, theo nhận diện của họ) và các khối nội dung theo vai trò
 * (`kind`); mã ở src/components/partners. Hình minh hoạ đều tự vẽ bằng CSS, không lấy ảnh của đối tác.
 */

/** Bốn vai trò trong dự án, theo đúng thứ tự hiện ở sơ đồ. `tag` trùng nhãn của đối tác trong PARTNERS. */
export const PARTNER_ROLES = [
  { tag: "Khởi tạo và tư vấn", summary: "Đặt nền tạo CV bằng AI, tư vấn hướng phát triển" },
  { tag: "Thiết lập mô hình", summary: "Định hình cách sharejob.vn hoạt động" },
  { tag: "Phát triển nền tảng", summary: "Phát triển và hoàn thiện website" },
  { tag: "Nguồn ứng viên", summary: "Đưa sinh viên, người đi làm đến với doanh nghiệp" },
] as const;

/** Vai trò quyết định các khối nội dung của trang: khởi tạo, mô hình, nền tảng, nguồn ứng viên. */
export type PartnerKind = "origin" | "model" | "platform" | "talent";

/**
 * Bộ màu của một trang đối tác. Cặp [sáng, tối] là giá trị cho giao diện sáng và giao diện tối. Unit test canh tương
 * phản: chữ trắng trên `fill`, `ink` trên `canvas`, tiêu đề (`text`, `soft`) trên `canvas`.
 */
export type PartnerTheme = {
  /** Hai đầu dải màu của nút chính và thẻ nổi bật, mang chữ trắng (màu gốc quá sáng thì dùng bản đậm hơn) */
  fill: [string, string];
  /** Màu chữ nhấn: nhãn, liên kết */
  ink: [string, string];
  /** Hai đầu dải màu của cụm nhấn trong tiêu đề */
  text: [[string, string], [string, string]];
  /** Nền khung trang */
  canvas: [string, string];
  /** Dòng đầu in nhạt của tiêu đề */
  soft: [string, string];
  /** Hai màu quầng sáng, viết dạng "r g b" */
  glow: [string, string];
};

export type PartnerPage = {
  shortName: string;
  kind: PartnerKind;
  theme: PartnerTheme;
  /** Tiêu đề nói thẳng vai trò trong sharejob.vn; trang tự thêm dấu chấm cuối */
  headline: string;
  /** Phần mở đầu tiêu đề in nhạt, tách thành một dòng */
  soft: string;
  /** Cụm trong phần còn lại của tiêu đề được tô dải màu của đối tác */
  mark: string;
  lead: string;
  cta: { label: string; href: string };
  jobs: { kind: "imported" | "student" | "latest"; title: string } | null;
  about: {
    /** Tiêu đề mục giới thiệu đối tác */
    title: string;
    text: string;
    areas: { title: string; body: string; url?: string }[];
    links: { label: string; url: string }[];
  } | null;
};

const ICONNEX = "https://iconnex.vn";
const NOTI = "https://noti.vn";
const NEXTGENCY = "https://www.nextgency.vn";
const SOICT = "https://soict.hust.edu.vn";

const JOBS_CTA = { label: "Xem việc đang tuyển", href: "/viec-lam" };
const CV_CTA = { label: "Tạo CV của bạn", href: "/app/tao-cv" };

export const PARTNER_PAGES: Record<string, PartnerPage> = {
  iconnex: {
    shortName: "iConneX",
    kind: "model",
    // iconnex.vn: dải xanh dương - xanh lá (#003faf - #22ae4d); xanh lá gốc quá sáng cho chữ trắng nên dùng bản đậm
    theme: {
      fill: ["#003faf", "#0f7a4a"],
      ink: ["#003faf", "#8ab0ff"],
      text: [
        ["#003faf", "#0f7a4a"],
        ["#8ab0ff", "#5fd39a"],
      ],
      canvas: ["#e8f0f6", "#0a141b"],
      soft: ["#5c7388", "#8ea5b6"],
      glow: ["0 63 175", "34 174 77"],
    },
    headline: "Mô hình hoạt động của sharejob.vn do iConneX thiết lập",
    soft: "Mô hình hoạt động của sharejob.vn",
    mark: "iConneX",
    lead: "iConneX là agency về thương hiệu tuyển dụng, truyền thông nhân sự và đào tạo. Trong dự án, iConneX thiết lập mô hình hoạt động; những tin tuyển dụng đầu tiên trên sharejob.vn cũng được nhập từ iconnex.vn.",
    cta: JOBS_CTA,
    jobs: { kind: "imported", title: "Những tin tuyển dụng đầu tiên, từ iconnex.vn" },
    about: {
      title: "Kết nối doanh nghiệp, nhà trường và ứng viên",
      text: "iConneX xây dựng hệ sinh thái kết nối giữa doanh nghiệp, trường đại học và ứng viên tiềm năng.",
      areas: [
        {
          title: "Thương hiệu tuyển dụng",
          body: "Tư vấn định vị, truyền thông tuyển dụng, kết nối doanh nghiệp với nhà trường qua sự kiện, workshop.",
          url: `${ICONNEX}/employer-branding-recruitment-marketing/`,
        },
        {
          title: "Đào tạo",
          body: "Khoá phân tích dữ liệu, AI và thương hiệu tuyển dụng cho cá nhân, doanh nghiệp.",
          url: `${ICONNEX}/dich-vu-khac/`,
        },
        {
          title: "Hỗ trợ tuyển dụng",
          body: "Tư vấn xây dựng quy trình tuyển dụng để doanh nghiệp tuyển hiệu quả hơn.",
          url: `${ICONNEX}/dich-vu-khac/`,
        },
        {
          title: "Chiến lược thương hiệu",
          body: "Nghiên cứu, tư vấn chiến lược thương hiệu và tiếp thị cho doanh nghiệp.",
          url: `${ICONNEX}/dich-vu-khac/`,
        },
      ],
      links: [
        { label: "Về iConneX", url: `${ICONNEX}/about_us/` },
        { label: "Dự án đã triển khai", url: `${ICONNEX}/du-an/` },
        { label: "Góc chuyên môn", url: `${ICONNEX}/category/goc-chuyen-mon/` },
      ],
    },
  },
  "noti-vn": {
    shortName: "noti.vn",
    kind: "origin",
    // noti.vn: dải xanh dương - xanh da trời (#0061ff - #00c2ff); đầu sáng thay bằng #0b6ef0 cho chữ trắng
    theme: {
      fill: ["#0050d4", "#0b6ef0"],
      ink: ["#0050d4", "#9cc8ff"],
      text: [
        ["#0061ff", "#0070c9"],
        ["#6aa9ff", "#5fd0ff"],
      ],
      canvas: ["#e9eff9", "#0b1220"],
      soft: ["#5f7390", "#8ea2bd"],
      glow: ["0 97 255", "0 194 255"],
    },
    headline: "sharejob.vn bắt đầu từ công cụ tạo CV của noti.vn",
    soft: "sharejob.vn bắt đầu từ",
    mark: "noti.vn",
    lead: "noti.vn xây dựng AI cho vận hành doanh nghiệp. Đây là đơn vị khởi tạo dự án, đồng thời tư vấn hướng phát triển cho sharejob.vn.",
    cta: CV_CTA,
    jobs: null,
    about: {
      title: "AI cho vận hành doanh nghiệp",
      text: "noti.vn làm AI cho vận hành doanh nghiệp: AI chỉ hành động trong khuôn khổ bạn đặt, mọi thao tác đều có nhật ký.",
      areas: [
        {
          title: "Ads AI - Done.vn",
          body: "Kết nối Meta, Google, TikTok Ads với phần mềm bán hàng, đối soát đơn thật về từng chiến dịch.",
          url: "https://app.done.vn/",
        },
        {
          title: "Ads MCP",
          body: "Đưa tài khoản quảng cáo vào Claude, ChatGPT, Gemini để hỏi số liệu ngay trong khung chat.",
          url: `${NOTI}/products/`,
        },
        {
          title: "Ads Agent",
          body: "Đội AI agent lên chiến dịch, tối ưu và báo cáo theo lịch; bạn duyệt qua Telegram.",
          url: `${NOTI}/products/`,
        },
        {
          title: "CoreSkill",
          body: "Đóng gói cách làm của cấp quản lý thành kỹ năng cho từng phòng ban.",
          url: `${NOTI}/products/#coreskill`,
        },
        {
          title: "GEO Platform",
          body: "Viết và tối ưu nội dung để trợ lý AI nhắc đến thương hiệu của bạn.",
          url: `${NOTI}/products/#seo-geo`,
        },
      ],
      links: [
        { label: "Tầm nhìn", url: `${NOTI}/#vision` },
        { label: "Blog AI & Automation", url: "https://go.noti.vn/blog" },
        { label: "Cộng đồng AI Automation", url: "https://www.facebook.com/groups/n8n.automation" },
      ],
    },
  },
  nextgency: {
    shortName: "Nextgency",
    kind: "platform",
    // nextgency.vn: đen trắng với mảng tím (#c08dfe) và xanh da trời; tím gốc quá sáng cho chữ trắng nên dùng bản đậm
    theme: {
      fill: ["#4c1d95", "#7c3aed"],
      ink: ["#5b21b6", "#c9a4ff"],
      text: [
        ["#5b21b6", "#7c3aed"],
        ["#c9a4ff", "#9ad7ff"],
      ],
      canvas: ["#f0ecfa", "#120c1f"],
      soft: ["#70688a", "#a59dbd"],
      glow: ["124 58 237", "56 189 248"],
    },
    headline: "Nền tảng sharejob.vn do Nextgency phát triển và hoàn thiện",
    soft: "Nền tảng sharejob.vn",
    mark: "Nextgency",
    lead: "Nextgency là agency digital marketing và giải pháp số. Trong dự án, Nextgency phụ trách phát triển và hoàn thiện nền tảng sharejob.vn.",
    cta: JOBS_CTA,
    jobs: { kind: "latest", title: "Việc đang tuyển trên nền tảng" },
    about: {
      title: "Agency giải pháp số",
      text: "Nextgency thiết kế website, chạy quảng cáo và cung cấp giải pháp marketing tổng thể cho doanh nghiệp.",
      areas: [
        {
          title: "Automation, AI và dữ liệu",
          body: "Tự động hoá quy trình bằng AI, n8n, tích hợp CRM và bảng số liệu.",
          url: `${NEXTGENCY}/services/ai-data`,
        },
        { title: "Website và Landing Page", body: "Thiết kế website và landing page cho doanh nghiệp." },
        {
          title: "Quảng cáo Google, Facebook, TikTok",
          body: "Triển khai quảng cáo trên các nền tảng lớn.",
          url: `${NEXTGENCY}/services/facebook-ads`,
        },
        { title: "Facebook Dataset và CRM", body: "Kết nối dữ liệu quảng cáo với hệ thống CRM của doanh nghiệp." },
        { title: "Phòng Marketing thuê ngoài", body: "Dịch vụ phòng marketing thuê ngoài cho doanh nghiệp." },
      ],
      links: [
        { label: "Về Nextgency", url: `${NEXTGENCY}/about` },
        { label: "Dự án", url: `${NEXTGENCY}/projects/all` },
        { label: "Tin tức", url: `${NEXTGENCY}/news` },
      ],
    },
  },
  soict: {
    shortName: "SoICT",
    kind: "talent",
    // soict.hust.edu.vn: đỏ #be0f0f trên nền kem; quầng thứ hai lấy sắc vàng kem của trang
    theme: {
      fill: ["#a50d0d", "#d32020"],
      ink: ["#a50d0d", "#ff9a90"],
      text: [
        ["#a50d0d", "#d32020"],
        ["#ff9a90", "#ffc18f"],
      ],
      canvas: ["#f8eeeb", "#1a0d0c"],
      soft: ["#86685f", "#bca29b"],
      glow: ["190 15 15", "214 158 46"],
    },
    headline: "sharejob.vn nhận nguồn ứng viên hằng năm từ SoICT",
    soft: "sharejob.vn nhận nguồn ứng viên",
    mark: "SoICT",
    lead: "Trường Công nghệ Thông tin và Truyền thông, Đại học Bách khoa Hà Nội, cung cấp nguồn ứng viên hằng năm, giúp kết nối sinh viên, người đi làm và doanh nghiệp.",
    cta: CV_CTA,
    jobs: { kind: "student", title: "Việc cho sinh viên và người mới ra trường" },
    about: {
      title: "Trường Công nghệ Thông tin và Truyền thông",
      text: "SoICT đào tạo đại học, thạc sĩ và tiến sĩ trong ba nhóm ngành: Khoa học Máy tính, Kỹ thuật Máy tính, Khoa học Dữ liệu và Trí tuệ Nhân tạo.",
      areas: [
        {
          title: "Đào tạo",
          body: "Chương trình đại học, thạc sĩ và tiến sĩ về máy tính, dữ liệu và trí tuệ nhân tạo.",
          url: `${SOICT}/dao-tao/gioi-thieu-chung`,
        },
        {
          title: "Hợp tác doanh nghiệp",
          body: "Hợp tác với doanh nghiệp công nghệ, hỗ trợ sinh viên về ngoại ngữ, kỹ năng và văn hoá doanh nghiệp.",
          url: `${SOICT}/hop-tac-doi-ngoai`,
        },
        {
          title: "Hợp tác quốc tế",
          body: "Học bổng trao đổi và chương trình song bằng với trường đại học ở nước ngoài.",
          url: `${SOICT}/hop-tac-doi-ngoai`,
        },
        {
          title: "Nghiên cứu",
          body: "Trung tâm nghiên cứu về trí tuệ nhân tạo, an toàn thông tin và định vị vệ tinh.",
          url: `${SOICT}/nghien-cuu`,
        },
      ],
      links: [
        { label: "Tuyển sinh", url: `${SOICT}/tuyen-sinh` },
        { label: "Trang sinh viên", url: `${SOICT}/sinh-vien` },
        { label: "Tin tức và sự kiện", url: `${SOICT}/category/tin-tuc` },
      ],
    },
  },
  "dx-academy": {
    shortName: "DX Academy",
    kind: "talent",
    // DX Academy chưa có website: lấy theo logo (xanh lá #22aa55 - xanh dương #1155bb), bản đậm cho chữ trắng
    theme: {
      fill: ["#0f7a4a", "#0e6677"],
      ink: ["#0b6b40", "#7fe0a8"],
      text: [
        ["#0f7a4a", "#1155bb"],
        ["#7fe0a8", "#8ab6ff"],
      ],
      canvas: ["#e8f4ee", "#0a1712"],
      soft: ["#5c7a6b", "#8fb0a0"],
      glow: ["34 170 85", "17 85 187"],
    },
    headline: "sharejob.vn nhận nguồn ứng viên hằng năm từ DX Academy",
    soft: "sharejob.vn nhận nguồn ứng viên",
    mark: "DX Academy",
    lead: "DX Academy cung cấp nguồn ứng viên hằng năm, giúp kết nối sinh viên, người đi làm và doanh nghiệp.",
    cta: CV_CTA,
    jobs: { kind: "latest", title: "Việc mới đăng trên sharejob.vn" },
    about: null,
  },
};
