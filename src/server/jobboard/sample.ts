/**
 * DỮ LIỆU MINH HOẠ cho giai đoạn dựng giao diện trang việc làm.
 * Toàn bộ công ty và tin tuyển dụng ở đây là ví dụ tự sinh (cố định theo seed), KHÔNG phải tin thật.
 * Khi có bảng tin tuyển dụng thật (Prisma + màn hình Admin/nhà tuyển dụng), thay phần đọc dữ liệu trong
 * `src/server/jobboard/index.ts` và xoá file này. Tỉnh/thành và ngành vẫn lấy từ danh mục thật trong DB.
 */
import { linesToBlocks } from "@/lib/rich-text";
import { slugify } from "@/lib/utils";
import type { FieldOption, Job, JobCompany, JobLevel, JobType, ProvinceOption } from "@/lib/jobboard";
import { PROVINCE_GEO } from "@/lib/vn-geo";

type RoleTemplate = { name: string; short: string; skills: string[]; tasks: string[] };

const ROLES: Record<string, RoleTemplate[]> = {
  marketing: [
    {
      name: "Chuyên viên Marketing",
      short: "Marketing",
      skills: ["Lập kế hoạch marketing", "Nghiên cứu thị trường", "Quản lý ngân sách", "Báo cáo hiệu quả"],
      tasks: [
        "Lập và triển khai kế hoạch marketing theo quý cho từng dòng sản phẩm",
        "Phối hợp với đội kinh doanh xây dựng chương trình thúc đẩy bán hàng",
      ],
    },
    {
      name: "Chuyên viên Thương hiệu",
      short: "Thương hiệu",
      skills: ["Truyền thông thương hiệu", "Bộ nhận diện", "Tổ chức sự kiện", "Làm việc với agency"],
      tasks: [
        "Xây dựng thông điệp và kế hoạch truyền thông thương hiệu hằng năm",
        "Kiểm soát việc áp dụng bộ nhận diện trên mọi kênh và ấn phẩm",
      ],
    },
    {
      name: "Chuyên viên Trade Marketing",
      short: "Trade Marketing",
      skills: ["Trưng bày điểm bán", "Chương trình khuyến mãi", "Phân tích sell-out", "Làm việc với nhà phân phối"],
      tasks: [
        "Thiết kế chương trình khuyến mãi và trưng bày tại điểm bán",
        "Theo dõi số bán ra theo kênh và đề xuất điều chỉnh",
      ],
    },
  ],
  "digital-marketing": [
    {
      name: "Chuyên viên Digital Marketing",
      short: "Digital Marketing",
      skills: ["Facebook Ads", "Google Ads", "GA4", "Tối ưu chuyển đổi"],
      tasks: [
        "Lên kế hoạch và chạy quảng cáo trên Facebook, Google theo mục tiêu doanh thu",
        "Theo dõi chi phí trên mỗi đơn hàng và tối ưu trang đích",
      ],
    },
    {
      name: "Chuyên viên SEO",
      short: "SEO",
      skills: ["SEO on-page", "Nghiên cứu từ khoá", "Google Search Console", "Xây dựng liên kết"],
      tasks: [
        "Nghiên cứu từ khoá và lập kế hoạch nội dung chuẩn SEO",
        "Rà soát kỹ thuật website, đề xuất cải thiện tốc độ và cấu trúc",
      ],
    },
    {
      name: "Chuyên viên Performance Marketing",
      short: "Performance Marketing",
      skills: ["TikTok Ads", "Meta Ads", "Phân tích dữ liệu", "A/B testing"],
      tasks: [
        "Quản lý ngân sách quảng cáo đa kênh và chịu trách nhiệm về ROAS",
        "Thử nghiệm mẫu quảng cáo, tệp khách hàng và báo cáo kết quả hằng tuần",
      ],
    },
  ],
  automation: [
    {
      name: "Chuyên viên Tự động hoá quy trình",
      short: "Tự động hoá quy trình",
      skills: ["n8n", "Make", "Zapier", "Tích hợp API"],
      tasks: [
        "Khảo sát quy trình thủ công của các phòng ban và đề xuất phương án tự động hoá",
        "Xây dựng, kiểm thử và bảo trì các luồng tự động trên n8n hoặc Make",
      ],
    },
    {
      name: "Kỹ sư Automation",
      short: "Automation",
      skills: ["Python", "Webhook", "Tích hợp CRM", "SQL"],
      tasks: [
        "Viết script và dịch vụ nhỏ kết nối CRM, kế toán và kênh bán hàng",
        "Giám sát các luồng tự động, xử lý lỗi và viết tài liệu vận hành",
      ],
    },
  ],
  "ai-agent": [
    {
      name: "Kỹ sư AI Agent",
      short: "AI Agent",
      skills: ["LLM", "RAG", "Python", "Prompt engineering"],
      tasks: [
        "Thiết kế và phát triển agent dùng mô hình ngôn ngữ lớn cho bài toán nội bộ",
        "Xây dựng bộ đánh giá chất lượng câu trả lời và theo dõi chi phí vận hành",
      ],
    },
    {
      name: "Chuyên viên Triển khai chatbot AI",
      short: "Chatbot AI",
      skills: ["Thiết kế hội thoại", "Prompt engineering", "Tích hợp API", "Đánh giá chất lượng"],
      tasks: [
        "Thiết kế kịch bản hội thoại và cấu hình chatbot cho từng khách hàng",
        "Thu thập phản hồi người dùng để cải thiện độ chính xác của chatbot",
      ],
    },
  ],
  it: [
    {
      name: "Lập trình viên Backend Node.js",
      short: "Backend Node.js",
      skills: ["Node.js", "PostgreSQL", "REST API", "Docker"],
      tasks: [
        "Thiết kế và phát triển API cho ứng dụng web và mobile",
        "Tối ưu truy vấn, viết unit test và tham gia review code",
      ],
    },
    {
      name: "Lập trình viên Frontend React",
      short: "Frontend React",
      skills: ["React", "TypeScript", "Next.js", "Tailwind CSS"],
      tasks: [
        "Phát triển giao diện web theo thiết kế, bảo đảm hiển thị tốt trên mọi thiết bị",
        "Phối hợp với backend để tích hợp API và tối ưu tốc độ tải trang",
      ],
    },
    {
      name: "Lập trình viên Mobile Flutter",
      short: "Mobile Flutter",
      skills: ["Flutter", "Dart", "REST API", "Firebase"],
      tasks: [
        "Phát triển ứng dụng mobile cho iOS và Android bằng Flutter",
        "Theo dõi lỗi sau phát hành và cải thiện trải nghiệm người dùng",
      ],
    },
    {
      name: "Kỹ sư Kiểm thử phần mềm",
      short: "Kiểm thử phần mềm",
      skills: ["Viết test case", "Kiểm thử API", "Postman", "Kiểm thử tự động"],
      tasks: [
        "Phân tích yêu cầu, viết kịch bản và thực hiện kiểm thử chức năng",
        "Xây dựng bộ kiểm thử tự động cho các luồng chính của sản phẩm",
      ],
    },
    {
      name: "Kỹ sư DevOps",
      short: "DevOps",
      skills: ["Docker", "CI/CD", "Linux", "Giám sát hệ thống"],
      tasks: [
        "Xây dựng và vận hành quy trình tích hợp, triển khai liên tục",
        "Giám sát hạ tầng, xử lý sự cố và tối ưu chi phí máy chủ",
      ],
    },
  ],
  data: [
    {
      name: "Chuyên viên Phân tích dữ liệu",
      short: "Phân tích dữ liệu",
      skills: ["SQL", "Power BI", "Excel", "Trực quan hoá dữ liệu"],
      tasks: [
        "Thu thập, làm sạch dữ liệu và xây dựng báo cáo cho các phòng ban",
        "Phân tích xu hướng kinh doanh và đề xuất hành động cụ thể",
      ],
    },
    {
      name: "Kỹ sư Dữ liệu",
      short: "Kỹ thuật dữ liệu",
      skills: ["Python", "SQL", "ETL", "Airflow"],
      tasks: [
        "Xây dựng và vận hành các luồng nạp dữ liệu vào kho dữ liệu",
        "Bảo đảm chất lượng, độ tin cậy và tài liệu hoá nguồn dữ liệu",
      ],
    },
    {
      name: "Chuyên viên Business Intelligence",
      short: "Business Intelligence",
      skills: ["Power BI", "SQL", "Mô hình dữ liệu", "Dashboard"],
      tasks: [
        "Thiết kế dashboard theo dõi chỉ số kinh doanh cho ban lãnh đạo",
        "Chuẩn hoá định nghĩa chỉ số giữa các phòng ban",
      ],
    },
  ],
  content: [
    {
      name: "Chuyên viên Content Marketing",
      short: "Content Marketing",
      skills: ["Viết bài chuẩn SEO", "Lập kế hoạch nội dung", "Biên tập", "Mạng xã hội"],
      tasks: [
        "Lập lịch nội dung hằng tháng cho website và mạng xã hội",
        "Viết, biên tập bài và đo lường hiệu quả từng tuyến nội dung",
      ],
    },
    {
      name: "Biên tập viên Video ngắn",
      short: "Video ngắn",
      skills: ["Kịch bản video", "CapCut", "Premiere", "TikTok"],
      tasks: [
        "Lên ý tưởng, viết kịch bản và dựng video ngắn cho TikTok, Reels",
        "Theo dõi xu hướng và chỉ số xem để điều chỉnh nội dung",
      ],
    },
    {
      name: "Copywriter",
      short: "Copywriting",
      skills: ["Viết quảng cáo", "Ý tưởng sáng tạo", "Biên tập", "Nghiên cứu khách hàng"],
      tasks: [
        "Viết nội dung quảng cáo, trang đích và email theo từng chiến dịch",
        "Phối hợp với thiết kế để hoàn thiện ấn phẩm truyền thông",
      ],
    },
  ],
  design: [
    {
      name: "Nhà thiết kế UI/UX",
      short: "UI/UX",
      skills: ["Figma", "Design system", "Nghiên cứu người dùng", "Prototype"],
      tasks: [
        "Thiết kế luồng và giao diện cho sản phẩm web, mobile",
        "Kiểm thử với người dùng và cải tiến thiết kế dựa trên dữ liệu",
      ],
    },
    {
      name: "Nhà thiết kế Đồ hoạ",
      short: "Thiết kế đồ hoạ",
      skills: ["Photoshop", "Illustrator", "Thiết kế ấn phẩm", "Nhận diện thương hiệu"],
      tasks: [
        "Thiết kế hình ảnh cho quảng cáo, mạng xã hội và ấn phẩm in",
        "Giữ sự nhất quán của bộ nhận diện trên mọi sản phẩm thiết kế",
      ],
    },
    {
      name: "Nhà thiết kế Motion",
      short: "Motion",
      skills: ["After Effects", "Premiere", "Illustrator", "Storyboard"],
      tasks: [
        "Dựng video motion cho chiến dịch quảng cáo và giới thiệu sản phẩm",
        "Lên storyboard và phối hợp với đội nội dung để chốt ý tưởng",
      ],
    },
  ],
  sales: [
    {
      name: "Nhân viên Kinh doanh B2B",
      short: "Kinh doanh B2B",
      skills: ["Tìm kiếm khách hàng", "Đàm phán", "CRM", "Chăm sóc khách hàng doanh nghiệp"],
      tasks: [
        "Tìm kiếm, tiếp cận và tư vấn giải pháp cho khách hàng doanh nghiệp",
        "Đàm phán hợp đồng và theo dõi công nợ cùng bộ phận kế toán",
      ],
    },
    {
      name: "Chuyên viên Tư vấn bán hàng",
      short: "Tư vấn bán hàng",
      skills: ["Tư vấn qua điện thoại", "Chốt đơn", "CRM", "Chăm sóc sau bán"],
      tasks: [
        "Tư vấn sản phẩm cho khách hàng từ nguồn dữ liệu công ty cung cấp",
        "Chăm sóc khách hàng sau mua và giới thiệu sản phẩm phù hợp",
      ],
    },
    {
      name: "Chuyên viên Phát triển kinh doanh",
      short: "Phát triển kinh doanh",
      skills: ["Phát triển đối tác", "Lập kế hoạch doanh thu", "Thuyết trình", "Đàm phán"],
      tasks: [
        "Tìm kiếm và phát triển quan hệ đối tác chiến lược",
        "Xây dựng kế hoạch doanh thu theo quý và theo dõi tiến độ thực hiện",
      ],
    },
  ],
  "customer-service": [
    {
      name: "Nhân viên Chăm sóc khách hàng",
      short: "Chăm sóc khách hàng",
      skills: ["Giao tiếp", "Xử lý khiếu nại", "CRM", "Hỗ trợ đa kênh"],
      tasks: [
        "Tiếp nhận và giải đáp yêu cầu của khách qua điện thoại, tin nhắn, email",
        "Ghi nhận phản hồi và phối hợp các bộ phận để xử lý dứt điểm",
      ],
    },
    {
      name: "Chuyên viên Customer Success",
      short: "Customer Success",
      skills: ["Hướng dẫn khách hàng mới", "Gia hạn hợp đồng", "Đo mức độ hài lòng", "CRM"],
      tasks: [
        "Đồng hành cùng khách hàng trong giai đoạn bắt đầu sử dụng sản phẩm",
        "Theo dõi mức độ sử dụng và chủ động đề xuất gia hạn, nâng cấp",
      ],
    },
  ],
  hr: [
    {
      name: "Chuyên viên Tuyển dụng",
      short: "Tuyển dụng",
      skills: ["Tìm nguồn ứng viên", "Phỏng vấn", "Thương hiệu tuyển dụng", "Quản lý hồ sơ ứng viên"],
      tasks: [
        "Phụ trách trọn vòng tuyển dụng cho các vị trí được giao",
        "Xây dựng nguồn ứng viên và cải thiện trải nghiệm ứng viên",
      ],
    },
    {
      name: "Chuyên viên C&B",
      short: "C&B",
      skills: ["Tính lương", "Bảo hiểm xã hội", "Thuế thu nhập cá nhân", "Luật lao động"],
      tasks: [
        "Tính lương, thưởng và các chế độ phúc lợi hằng tháng",
        "Thực hiện thủ tục bảo hiểm và hợp đồng lao động đúng quy định",
      ],
    },
    {
      name: "Chuyên viên Đào tạo và Phát triển",
      short: "Đào tạo và Phát triển",
      skills: ["Thiết kế chương trình đào tạo", "Đánh giá năng lực", "Tổ chức lớp học", "Văn hoá doanh nghiệp"],
      tasks: [
        "Khảo sát nhu cầu và xây dựng kế hoạch đào tạo hằng năm",
        "Tổ chức các khoá đào tạo nội bộ và đánh giá hiệu quả sau khoá học",
      ],
    },
  ],
  finance: [
    {
      name: "Kế toán tổng hợp",
      short: "Kế toán",
      skills: ["Hạch toán", "Báo cáo thuế", "MISA", "Báo cáo tài chính"],
      tasks: [
        "Kiểm tra chứng từ, hạch toán và lập báo cáo tài chính định kỳ",
        "Lập tờ khai thuế và làm việc với cơ quan thuế khi cần",
      ],
    },
    {
      name: "Kế toán Công nợ",
      short: "Kế toán công nợ",
      skills: ["Đối chiếu công nợ", "Hoá đơn điện tử", "Excel", "MISA"],
      tasks: [
        "Theo dõi, đối chiếu công nợ phải thu và phải trả",
        "Xuất hoá đơn và nhắc thanh toán theo đúng điều khoản hợp đồng",
      ],
    },
    {
      name: "Chuyên viên Phân tích tài chính",
      short: "Phân tích tài chính",
      skills: ["Lập ngân sách", "Mô hình tài chính", "Excel", "Báo cáo quản trị"],
      tasks: [
        "Lập ngân sách năm và theo dõi chênh lệch so với thực tế",
        "Phân tích hiệu quả từng mảng kinh doanh phục vụ ra quyết định",
      ],
    },
  ],
  operations: [
    {
      name: "Chuyên viên Vận hành",
      short: "Vận hành",
      skills: ["Tối ưu quy trình", "Quản lý đơn hàng", "Excel", "Phối hợp liên phòng ban"],
      tasks: [
        "Theo dõi và bảo đảm các quy trình vận hành hằng ngày diễn ra đúng tiến độ",
        "Phát hiện điểm nghẽn và đề xuất cải tiến quy trình",
      ],
    },
    {
      name: "Nhân viên Hành chính văn phòng",
      short: "Hành chính",
      skills: ["Soạn thảo văn bản", "Quản lý tài sản", "Hậu cần sự kiện", "Tin học văn phòng"],
      tasks: [
        "Quản lý văn phòng phẩm, tài sản và các hợp đồng dịch vụ",
        "Hỗ trợ tổ chức họp, sự kiện nội bộ và đón tiếp khách",
      ],
    },
    {
      name: "Chuyên viên Điều phối kho vận",
      short: "Kho vận",
      skills: ["Quản lý tồn kho", "Điều phối giao hàng", "Phần mềm quản lý kho", "Excel"],
      tasks: [
        "Lập kế hoạch nhập, xuất và điều phối giao hàng hằng ngày",
        "Kiểm kê định kỳ và xử lý chênh lệch tồn kho",
      ],
    },
  ],
  ecommerce: [
    {
      name: "Chuyên viên Vận hành sàn TMĐT",
      short: "Thương mại điện tử",
      skills: ["Shopee", "TikTok Shop", "Tối ưu gian hàng", "Chương trình khuyến mãi"],
      tasks: [
        "Quản lý gian hàng, đăng sản phẩm và tối ưu nội dung trên các sàn",
        "Đăng ký chương trình khuyến mãi của sàn và theo dõi kết quả",
      ],
    },
    {
      name: "Chuyên viên Livestream bán hàng",
      short: "Livestream",
      skills: ["Dẫn livestream", "Kịch bản bán hàng", "TikTok Shop", "Chốt đơn"],
      tasks: [
        "Lên kịch bản và dẫn các phiên livestream bán hàng theo lịch",
        "Phối hợp vận hành để chuẩn bị hàng hoá và ưu đãi cho từng phiên",
      ],
    },
    {
      name: "Chuyên viên Quảng cáo sàn",
      short: "Quảng cáo sàn",
      skills: ["Shopee Ads", "TikTok Ads", "Phân tích dữ liệu bán hàng", "Tối ưu ROAS"],
      tasks: [
        "Thiết lập và tối ưu quảng cáo nội sàn theo từng nhóm sản phẩm",
        "Phân tích dữ liệu bán hàng để phân bổ ngân sách hiệu quả",
      ],
    },
  ],
  education: [
    {
      name: "Giáo viên Tiếng Anh",
      short: "Tiếng Anh",
      skills: ["Giảng dạy", "Soạn giáo án", "IELTS", "Quản lý lớp học"],
      tasks: [
        "Giảng dạy tiếng Anh theo giáo trình và lộ trình của trung tâm",
        "Theo dõi tiến bộ của học viên và trao đổi định kỳ với phụ huynh",
      ],
    },
    {
      name: "Chuyên viên Tư vấn tuyển sinh",
      short: "Tư vấn tuyển sinh",
      skills: ["Tư vấn khoá học", "Chăm sóc học viên", "CRM", "Tư vấn qua điện thoại"],
      tasks: [
        "Tư vấn lộ trình học phù hợp cho học viên và phụ huynh",
        "Chăm sóc học viên trong suốt khoá học và giới thiệu khoá tiếp theo",
      ],
    },
    {
      name: "Chuyên viên Thiết kế chương trình học",
      short: "Chương trình học",
      skills: ["Thiết kế bài giảng", "E-learning", "Đánh giá học tập", "Soạn học liệu"],
      tasks: [
        "Xây dựng khung chương trình và học liệu cho các khoá học mới",
        "Thu thập phản hồi của giáo viên, học viên để cập nhật nội dung",
      ],
    },
  ],
};

/**
 * Logo của các công ty minh hoạ: [hình vẽ, màu thương hiệu]. Công ty không có thật nên logo là tự thiết kế -
 * KHÔNG dùng logo của doanh nghiệp thật cho tin tự sinh. Màu đủ đậm để hình vẽ trắng đọc rõ.
 */
const COMPANY_MARKS: Record<string, [glyph: string, color: string]> = {
  "Novaly Tech": ["code", "#4F46E5"],
  "Zentra Commerce": ["bag", "#C2410C"],
  "Kavio Logistics": ["truck", "#0F766E"],
  "Heyla Beauty": ["flower", "#BE185D"],
  "Orbita Data": ["orbit", "#0369A1"],
  "Pinova Retail": ["store", "#B91C1C"],
  "Mộc Lam Studio": ["paint", "#7C3AED"],
  "Fyndo Travel": ["plane", "#0E7490"],
  "Quanta Media": ["video", "#BE123C"],
  "Brixo Home": ["home", "#92400E"],
  "Agenta Labs": ["brain", "#6D28D9"],
  "Nexora Software": ["brackets", "#1D4ED8"],
  "Lumio Education": ["cap", "#A16207"],
  "Vantix Finance": ["chart", "#047857"],
  "Flowmate Automation": ["flow", "#4338CA"],
  "Sonar Digital": ["megaphone", "#A21CAF"],
  "Talentis HR": ["people", "#0D9488"],
  "Mirai Kids": ["star", "#C2410C"],
  "Greenly Foods": ["leaf", "#15803D"],
  "Clario Capital": ["coins", "#1E3A8A"],
  "Inkwave Creative": ["quill", "#9D174D"],
  "Seaside Soft": ["laptop", "#075985"],
  "Coralis Hospitality": ["bed", "#9F1239"],
  "Portline Shipping": ["anchor", "#1E40AF"],
  "Electra Components": ["flash", "#854D0E"],
  "Rubika Manufacturing": ["factory", "#475569"],
  "Mekona Agri": ["plant", "#3F6212"],
  "Bloomfarm Online": ["sun", "#B45309"],
  "Trunga Retail": ["cart", "#991B1B"],
  "Remotia Works": ["globe", "#334155"],
};

/** Ngành hỗ trợ - công ty nào cũng có thể tuyển. */
const SUPPORT_FIELDS = ["hr", "finance", "operations", "customer-service", "marketing"];

type CompanySeed = {
  name: string;
  field: string;
  size: string;
  weight: number;
  homes: string[];
  about: string;
  /** Tên file trong public/brand/employers/ (không có đuôi) nếu thương hiệu có logo thật */
  logo?: string;
};

/**
 * Thương hiệu có thật, logo do chủ dịch vụ cung cấp (public/logo/) để trang minh hoạ đa dạng hơn.
 * TIN TUYỂN DỤNG gắn với các thương hiệu này vẫn là tin tự sinh: không ghi quy mô hay mô tả công ty (để trống),
 * và phải thay bằng tin thật hoặc gỡ trước khi mở cho người dùng.
 */
const BRAND_COMPANIES: CompanySeed[] = [
  { name: "iConneX", field: "it", size: "", weight: 8, homes: ["ha-noi", "ho-chi-minh"], about: "", logo: "iconnex" },
  {
    name: "DX Academy",
    field: "education",
    size: "",
    weight: 8,
    homes: ["ha-noi", "ho-chi-minh"],
    about: "",
    logo: "dx-academy",
  },
  {
    name: "Kidemy",
    field: "education",
    size: "",
    weight: 8,
    homes: ["ha-noi", "ho-chi-minh"],
    about: "",
    logo: "kidemy",
  },
  {
    name: "noti.vn",
    field: "digital-marketing",
    size: "",
    weight: 8,
    homes: ["ha-noi", "ho-chi-minh"],
    about: "",
    logo: "noti-vn",
  },
  { name: "SOICT", field: "it", size: "", weight: 8, homes: ["ha-noi"], about: "", logo: "soict" },
  {
    name: "Nextgency",
    field: "marketing",
    size: "",
    weight: 8,
    homes: ["ha-noi", "ho-chi-minh"],
    about: "",
    logo: "nextgency",
  },
];

const COMPANIES: CompanySeed[] = [
  {
    name: "Novaly Tech",
    field: "it",
    size: "100-499 nhân sự",
    weight: 5,
    homes: ["ho-chi-minh", "da-nang"],
    about: "Phát triển phần mềm quản lý bán lẻ cho chuỗi cửa hàng.",
  },
  {
    name: "Zentra Commerce",
    field: "ecommerce",
    size: "50-99 nhân sự",
    weight: 4,
    homes: ["ho-chi-minh"],
    about: "Vận hành gian hàng trên sàn thương mại điện tử cho các nhãn hàng tiêu dùng.",
  },
  {
    name: "Kavio Logistics",
    field: "operations",
    size: "500-999 nhân sự",
    weight: 5,
    homes: ["ho-chi-minh", "dong-nai"],
    about: "Dịch vụ kho bãi và giao nhận cho doanh nghiệp bán lẻ.",
  },
  {
    name: "Heyla Beauty",
    field: "marketing",
    size: "100-499 nhân sự",
    weight: 4,
    homes: ["ho-chi-minh"],
    about: "Thương hiệu mỹ phẩm bán qua kênh trực tuyến và chuỗi cửa hàng.",
  },
  {
    name: "Orbita Data",
    field: "data",
    size: "25-99 nhân sự",
    weight: 3,
    homes: ["ho-chi-minh"],
    about: "Tư vấn và xây dựng hệ thống báo cáo dữ liệu cho doanh nghiệp.",
  },
  {
    name: "Pinova Retail",
    field: "sales",
    size: "Trên 1.000 nhân sự",
    weight: 6,
    homes: ["ho-chi-minh", "can-tho", "dong-nai"],
    about: "Chuỗi bán lẻ hàng tiêu dùng tại các tỉnh phía Nam.",
  },
  {
    name: "Mộc Lam Studio",
    field: "design",
    size: "10-24 nhân sự",
    weight: 2,
    homes: ["ho-chi-minh"],
    about: "Studio thiết kế thương hiệu và bao bì.",
  },
  {
    name: "Fyndo Travel",
    field: "customer-service",
    size: "100-499 nhân sự",
    weight: 4,
    homes: ["ho-chi-minh", "khanh-hoa"],
    about: "Nền tảng đặt tour và dịch vụ du lịch trong nước.",
  },
  {
    name: "Quanta Media",
    field: "content",
    size: "25-99 nhân sự",
    weight: 3,
    homes: ["ho-chi-minh"],
    about: "Sản xuất nội dung video ngắn cho nhãn hàng.",
  },
  {
    name: "Brixo Home",
    field: "sales",
    size: "100-499 nhân sự",
    weight: 4,
    homes: ["ho-chi-minh", "tay-ninh"],
    about: "Phân phối nội thất và vật liệu hoàn thiện nhà ở.",
  },
  {
    name: "Agenta Labs",
    field: "ai-agent",
    size: "25-99 nhân sự",
    weight: 3,
    homes: ["ho-chi-minh", "lam-viec-tu-xa"],
    about: "Xây dựng trợ lý AI cho bộ phận chăm sóc khách hàng.",
  },
  {
    name: "Nexora Software",
    field: "it",
    size: "500-999 nhân sự",
    weight: 6,
    homes: ["ha-noi", "da-nang"],
    about: "Gia công phần mềm cho khách hàng trong và ngoài nước.",
  },
  {
    name: "Lumio Education",
    field: "education",
    size: "100-499 nhân sự",
    weight: 4,
    homes: ["ha-noi", "hai-phong"],
    about: "Hệ thống trung tâm tiếng Anh cho học sinh phổ thông.",
  },
  {
    name: "Vantix Finance",
    field: "finance",
    size: "100-499 nhân sự",
    weight: 4,
    homes: ["ha-noi"],
    about: "Dịch vụ kế toán và tư vấn tài chính cho doanh nghiệp vừa và nhỏ.",
  },
  {
    name: "Flowmate Automation",
    field: "automation",
    size: "25-99 nhân sự",
    weight: 3,
    homes: ["ha-noi", "lam-viec-tu-xa"],
    about: "Triển khai tự động hoá quy trình cho doanh nghiệp.",
  },
  {
    name: "Sonar Digital",
    field: "digital-marketing",
    size: "50-99 nhân sự",
    weight: 4,
    homes: ["ha-noi"],
    about: "Agency quảng cáo trực tuyến theo hiệu quả.",
  },
  {
    name: "Talentis HR",
    field: "hr",
    size: "25-99 nhân sự",
    weight: 3,
    homes: ["ha-noi", "ho-chi-minh"],
    about: "Dịch vụ tuyển dụng và tư vấn nhân sự.",
  },
  {
    name: "Mirai Kids",
    field: "education",
    size: "100-499 nhân sự",
    weight: 4,
    homes: ["ha-noi", "bac-ninh", "hung-yen"],
    about: "Chuỗi trung tâm kỹ năng và STEM cho trẻ em.",
  },
  {
    name: "Greenly Foods",
    field: "operations",
    size: "500-999 nhân sự",
    weight: 5,
    homes: ["ha-noi", "phu-tho", "ninh-binh"],
    about: "Sản xuất và phân phối thực phẩm sạch.",
  },
  {
    name: "Clario Capital",
    field: "finance",
    size: "50-99 nhân sự",
    weight: 3,
    homes: ["ha-noi"],
    about: "Tư vấn đầu tư và quản lý tài chính doanh nghiệp.",
  },
  {
    name: "Inkwave Creative",
    field: "design",
    size: "25-99 nhân sự",
    weight: 3,
    homes: ["ha-noi"],
    about: "Agency sáng tạo chuyên về thiết kế và hình ảnh thương hiệu.",
  },
  {
    name: "Seaside Soft",
    field: "it",
    size: "50-99 nhân sự",
    weight: 4,
    homes: ["da-nang", "hue"],
    about: "Phát triển ứng dụng mobile cho ngành du lịch và dịch vụ.",
  },
  {
    name: "Coralis Hospitality",
    field: "customer-service",
    size: "500-999 nhân sự",
    weight: 5,
    homes: ["da-nang", "khanh-hoa", "quang-ninh"],
    about: "Vận hành khách sạn và khu nghỉ dưỡng ven biển.",
  },
  {
    name: "Portline Shipping",
    field: "operations",
    size: "100-499 nhân sự",
    weight: 4,
    homes: ["hai-phong", "quang-ninh"],
    about: "Dịch vụ vận tải biển và thủ tục hải quan.",
  },
  {
    name: "Electra Components",
    field: "operations",
    size: "Trên 1.000 nhân sự",
    weight: 6,
    homes: ["bac-ninh", "thai-nguyen", "hai-phong"],
    about: "Sản xuất linh kiện điện tử.",
  },
  {
    name: "Rubika Manufacturing",
    field: "operations",
    size: "500-999 nhân sự",
    weight: 5,
    homes: ["dong-nai", "tay-ninh"],
    about: "Sản xuất sản phẩm nhựa và cao su kỹ thuật.",
  },
  {
    name: "Mekona Agri",
    field: "sales",
    size: "100-499 nhân sự",
    weight: 4,
    homes: ["can-tho", "an-giang", "dong-thap", "vinh-long"],
    about: "Thu mua, chế biến và phân phối nông sản.",
  },
  {
    name: "Bloomfarm Online",
    field: "ecommerce",
    size: "25-99 nhân sự",
    weight: 3,
    homes: ["lam-dong", "dak-lak", "gia-lai"],
    about: "Bán nông sản và hoa tươi qua kênh trực tuyến.",
  },
  {
    name: "Trunga Retail",
    field: "sales",
    size: "100-499 nhân sự",
    weight: 4,
    homes: ["nghe-an", "thanh-hoa", "ha-tinh", "quang-tri"],
    about: "Chuỗi siêu thị điện máy tại các tỉnh miền Trung.",
  },
  {
    name: "Remotia Works",
    field: "content",
    size: "10-24 nhân sự",
    weight: 2,
    homes: ["lam-viec-tu-xa"],
    about: "Nhóm sản xuất nội dung làm việc hoàn toàn từ xa.",
  },
];

/** Tỉ trọng việc làm theo tỉnh/thành - chỉ để dữ liệu minh hoạ có phân bổ giống thực tế. */
const PROVINCE_WEIGHTS: Record<string, number> = {
  "ho-chi-minh": 30,
  "ha-noi": 27,
  "da-nang": 6,
  "lam-viec-tu-xa": 4,
  "hai-phong": 3.5,
  "dong-nai": 3,
  "bac-ninh": 3,
  "can-tho": 2.5,
  "khanh-hoa": 1.6,
  "quang-ninh": 1.6,
  "hung-yen": 1.4,
  "nghe-an": 1.3,
  "thanh-hoa": 1.2,
  hue: 1.2,
  "tay-ninh": 1.2,
  "phu-tho": 1.2,
  "thai-nguyen": 1.1,
  "lam-dong": 1,
  "ninh-binh": 1,
  "gia-lai": 0.8,
  "dak-lak": 0.8,
  "an-giang": 0.8,
  "dong-thap": 0.7,
  "vinh-long": 0.7,
  "quang-ngai": 0.6,
  "quang-tri": 0.5,
  "ha-tinh": 0.5,
  "ca-mau": 0.4,
  "lao-cai": 0.4,
  "tuyen-quang": 0.3,
  "lang-son": 0.3,
  "son-la": 0.25,
  "cao-bang": 0.1,
  "dien-bien": 0.08,
  "lai-chau": 0,
};

const LEVELS: Array<{ level: JobLevel; weight: number; years: number[]; salary: [number, number] | null }> = [
  { level: "intern", weight: 6, years: [0], salary: [3, 6] },
  { level: "fresher", weight: 10, years: [0], salary: [7, 11] },
  { level: "junior", weight: 28, years: [1, 1, 2], salary: [9, 16] },
  { level: "middle", weight: 30, years: [2, 3, 3], salary: [14, 25] },
  { level: "senior", weight: 14, years: [3, 4, 5], salary: [22, 40] },
  { level: "lead", weight: 8, years: [5, 5, 6], salary: [30, 52] },
  { level: "manager", weight: 4, years: [5, 7, 8], salary: [38, 70] },
];

const FIELD_PAY: Record<string, number> = {
  it: 1.3,
  "ai-agent": 1.4,
  data: 1.25,
  automation: 1.15,
  finance: 1.05,
  "customer-service": 0.85,
  education: 0.9,
  operations: 0.9,
};
const FIELD_WEIGHT: Record<string, number> = {
  it: 14,
  sales: 14,
  operations: 11,
  "digital-marketing": 8,
  marketing: 7,
  "customer-service": 7,
  finance: 7,
  ecommerce: 6,
  content: 6,
  education: 5,
  hr: 5,
  design: 4,
  data: 4,
  automation: 3,
  "ai-agent": 3,
};

const GENERIC_TASKS = [
  "Phối hợp với các bộ phận liên quan để bảo đảm tiến độ và chất lượng công việc",
  "Lập báo cáo định kỳ và đề xuất cải tiến cho quản lý trực tiếp",
  "Cập nhật kiến thức, công cụ mới và chia sẻ lại cho nhóm",
];
const LEAD_TASKS = [
  "Phân công, hướng dẫn và đánh giá công việc của các thành viên trong nhóm",
  "Xây dựng mục tiêu, kế hoạch của nhóm và chịu trách nhiệm về kết quả",
];
const BENEFITS = [
  "Lương tháng 13 và thưởng theo kết quả kinh doanh",
  "Đóng bảo hiểm xã hội, y tế, thất nghiệp đầy đủ theo quy định",
  "12 ngày phép năm, nghỉ lễ tết theo luật lao động",
  "Xét tăng lương định kỳ mỗi năm",
  "Hỗ trợ ăn trưa và gửi xe",
  "Gói chăm sóc sức khoẻ cho nhân viên",
  "Ngân sách đào tạo và mua tài liệu hằng năm",
  "Du lịch công ty và hoạt động gắn kết hằng quý",
  "Trang bị máy tính và thiết bị làm việc",
  "Lộ trình thăng tiến rõ ràng, đánh giá năng lực hai lần mỗi năm",
];
const WORKING_TIMES = [
  "Thứ 2 - Thứ 6, 8:30 - 17:30",
  "Thứ 2 - Thứ 6 và sáng thứ 7, 8:00 - 17:00",
  "Thứ 2 - Thứ 6, giờ làm linh hoạt",
  "Theo ca, nghỉ 4 ngày mỗi tháng",
];

/** Bộ sinh số giả ngẫu nhiên cố định (mulberry32) - cùng seed cho cùng dữ liệu. */
function createRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Toạ độ minh hoạ quanh trung tâm/khu văn phòng của tỉnh. Dùng bộ sinh số riêng để không làm đổi các trường khác. */
function sampleLocation(provinceSlug: string, seed: number): Job["location"] {
  const geo = PROVINCE_GEO[provinceSlug];
  if (!geo) return null;
  const random = createRandom(seed);
  let at = geo.center;
  let spread = 0.02;
  if (geo.hubs?.length) {
    const total = geo.hubs.reduce((s, h) => s + h.weight, 0);
    let r = random() * total;
    at = geo.hubs[geo.hubs.length - 1]!.at;
    for (const h of geo.hubs) {
      r -= h.weight;
      if (r <= 0) {
        at = h.at;
        break;
      }
    }
    spread = 0.017;
  }
  // Cộng hai số ngẫu nhiên → dồn về tâm, thưa dần ra ngoài
  const offset = () => (random() + random() - 1) * spread;
  return { lat: Math.round((at[0] + offset()) * 1e5) / 1e5, lng: Math.round((at[1] + offset()) * 1e5) / 1e5 };
}

export const SAMPLE_JOB_COUNT = 640;
const DAY_MS = 86_400_000;

export function buildSampleJobs(catalog: { provinces: ProvinceOption[]; fields: FieldOption[] }, now: Date): Job[] {
  const random = createRandom(20261202);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const weighted = <T>(list: readonly T[], weight: (item: T) => number): T => {
    const total = list.reduce((s, x) => s + weight(x), 0);
    let r = random() * total;
    for (const x of list) {
      r -= weight(x);
      if (r <= 0) return x;
    }
    return list[list.length - 1]!;
  };
  const sample = <T>(list: readonly T[], n: number): T[] => {
    const pool = [...list];
    const out: T[] = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]!);
    return out;
  };

  const provinceBySlug = new Map(catalog.provinces.map((p) => [p.slug, p]));
  const fieldBySlug = new Map(catalog.fields.map((f) => [f.slug, f]));
  // Chỉ sinh việc cho ngành/tỉnh đang có trong danh mục thật
  const fieldSlugs = Object.keys(ROLES).filter((s) => fieldBySlug.has(s));
  const provinces = catalog.provinces.filter((p) => (PROVINCE_WEIGHTS[p.slug] ?? 0) > 0);
  if (!fieldSlugs.length || !provinces.length) return [];

  const companies = [...BRAND_COMPANIES, ...COMPANIES].map((c) => ({
    seed: c,
    homes: c.homes.map((s) => provinceBySlug.get(s)).filter((p): p is ProvinceOption => Boolean(p)),
    summary: {
      slug: slugify(c.name),
      name: c.name,
      logo: c.logo ? `/brand/employers/${c.logo}.png` : null,
      mark: COMPANY_MARKS[c.name] ? { glyph: COMPANY_MARKS[c.name]![0], color: COMPANY_MARKS[c.name]![1] } : null,
      size: c.size,
      fieldName: fieldBySlug.get(c.field)?.name ?? "Đa ngành",
      about: c.about,
    } satisfies JobCompany,
  }));

  const jobs: Job[] = [];
  for (let i = 0; i < SAMPLE_JOB_COUNT; i++) {
    const company = weighted(companies, (c) => c.seed.weight);
    const ownField = fieldSlugs.includes(company.seed.field) ? company.seed.field : null;
    const supportFields = SUPPORT_FIELDS.filter((s) => fieldSlugs.includes(s));
    const r = random();
    const fieldSlug =
      ownField && r < 0.62
        ? ownField
        : supportFields.length && r < 0.86
          ? pick(supportFields)
          : weighted(fieldSlugs, (s) => FIELD_WEIGHT[s] ?? 3);
    const field = fieldBySlug.get(fieldSlug)!;
    const role = pick(ROLES[fieldSlug]!);
    const lv = weighted(LEVELS, (l) => l.weight);

    const home = company.homes.length && random() < 0.72 ? pick(company.homes) : null;
    const first = home ?? weighted(provinces, (p) => PROVINCE_WEIGHTS[p.slug] ?? 0);
    const jobProvinces = [first];
    if (!first.isRemote && random() < 0.08) {
      const second = weighted(provinces, (p) => PROVINCE_WEIGHTS[p.slug] ?? 0);
      if (second.slug !== first.slug && !second.isRemote) jobProvinces.push(second);
    }

    const type: JobType =
      lv.level === "intern" ? "internship" : random() < 0.06 ? "part-time" : random() < 0.05 ? "contract" : "full-time";

    let salaryMin: number | null = null;
    let salaryMax: number | null = null;
    if (lv.salary && random() > 0.14) {
      const bigCity = first.slug === "ha-noi" || first.slug === "ho-chi-minh" || first.isRemote;
      const k = (FIELD_PAY[fieldSlug] ?? 1) * (bigCity ? 1 : 0.86) * (type === "part-time" ? 0.55 : 1);
      const span = lv.salary[1] - lv.salary[0];
      const lo = Math.max(3, Math.round((lv.salary[0] + random() * span * 0.35) * k));
      const hi = Math.max(lo + 1, Math.round((lv.salary[1] - random() * span * 0.3) * k));
      salaryMin = lo;
      salaryMax = random() < 0.12 ? null : hi; // một số tin chỉ ghi "Từ X triệu"
    }

    const title =
      lv.level === "intern"
        ? `Thực tập sinh ${role.short}`
        : lv.level === "senior"
          ? `${role.name} (Senior)`
          : lv.level === "lead"
            ? `Trưởng nhóm ${role.short}`
            : lv.level === "manager"
              ? `Trưởng phòng ${role.short}`
              : role.name;

    const years = pick(lv.years);
    const skills = sample(role.skills, 3 + Math.floor(random() * 2));
    const leads = lv.level === "lead" || lv.level === "manager";
    const description = [...role.tasks, ...(leads ? LEAD_TASKS : []), ...sample(GENERIC_TASKS, 2)];
    const requirements = [
      years > 0
        ? `Có ít nhất ${years} năm kinh nghiệm ở vị trí tương đương`
        : "Không yêu cầu kinh nghiệm, được đào tạo khi nhận việc",
      `Nắm vững ${skills.slice(0, 2).join(", ")}`,
      ...(skills[2] ? [`Có kinh nghiệm với ${skills.slice(2).join(", ")} là lợi thế`] : []),
      lv.level === "intern"
        ? "Sinh viên năm cuối hoặc mới tốt nghiệp, có thể làm tối thiểu 4 ngày mỗi tuần"
        : "Chủ động, có trách nhiệm và giao tiếp tốt với đồng nghiệp",
      ...(leads ? ["Đã từng quản lý nhóm từ 3 người trở lên"] : []),
    ];

    const ageDays = Math.floor(random() ** 1.6 * 28);
    const postedAt = new Date(now.getTime() - ageDays * DAY_MS - Math.floor(random() * 20) * 3_600_000);
    const deadline = new Date(postedAt.getTime() + (30 + Math.floor(random() * 16)) * DAY_MS);
    const id = String(1001 + i);

    jobs.push({
      id,
      slug: `${slugify(`${title} ${company.summary.name}`, 72)}-${id}`,
      title,
      company: company.summary,
      field,
      provinces: jobProvinces,
      location: first.isRemote ? null : sampleLocation(first.slug, 770_000 + i),
      salaryMin,
      salaryMax,
      experienceYears: years,
      level: lv.level,
      type,
      headcount: 1 + Math.floor(random() ** 2 * 5),
      skills,
      postedAt: postedAt.toISOString(),
      deadline: deadline.toISOString(),
      featured: random() < 0.1,
      urgent: random() < 0.08,
      description: linesToBlocks(description),
      requirements: linesToBlocks(requirements),
      benefits: linesToBlocks(sample(BENEFITS, 4 + Math.floor(random() * 2))),
      workingTime: type === "part-time" ? "Linh hoạt, tối thiểu 20 giờ mỗi tuần" : pick(WORKING_TIMES),
      acceptApplications: false,
    });
  }
  return jobs.sort((a, b) => b.postedAt.localeCompare(a.postedAt));
}
