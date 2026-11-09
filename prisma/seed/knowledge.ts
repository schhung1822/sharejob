/**
 * Nội dung khởi tạo cho Kho tri thức (vị trí, bộ tiêu chí, bố cục CV) - trạng thái BẢN NHÁP.
 * Admin rà soát rồi xuất bản trong Admin › Kho tri thức. MCP chỉ đọc mục đã xuất bản.
 *
 * - Chạy lại an toàn: vị trí upsert theo slug (`update: {}`), tiêu chí/bố cục chỉ tạo khi chưa có
 *   bộ cho cùng đối tượng + cấp bậc. Không ghi đè chỉnh sửa của admin.
 * - KHÔNG có dữ liệu công ty (tránh thông tin sai về doanh nghiệp thật), KHÔNG có số liệu thống kê.
 * - Nội dung là kinh nghiệm tuyển dụng phổ biến tại Việt Nam, viết ở dạng nguyên tắc chung.
 */
import type { PrismaClient, Prisma } from "@prisma/client";
import {
  criteriaDataSchema,
  criteriaScopeOf,
  guidelineDataSchema,
  roleDataSchema,
  type CriterionItem,
  type GuidelineSection,
  type Seniority,
} from "../../src/server/knowledge/schema";

const SEED_ACTOR = "seed";

type Kind = CriterionItem["kind"];
type C = { label: string; importance: number; kind: Kind; description: string; keywords: string[]; evidence: string };
const c = (
  label: string,
  importance: number,
  kind: Kind,
  description: string,
  keywords: string[],
  evidence: string,
): C => ({
  label,
  importance,
  kind,
  description,
  keywords,
  evidence,
});

type S = Pick<GuidelineSection, "key"> & Partial<Omit<GuidelineSection, "key">>;

type RoleSeed = {
  field: string;
  slug: string;
  name: string;
  aliases: string[];
  summary: string;
  levels: Seniority[];
  keywords: string[];
  criteria: { summary: string; keywords: string[]; items: C[] };
  guideline: {
    summary: string;
    pages: number;
    sections: S[];
    tips: string[];
    pitfalls: string[];
    sampleLines: string[];
    templates: string[];
  };
};

/* ---------- Lỗi chung, dùng lại cho nhiều vị trí ---------- */

const REDFLAG_TYPO = c(
  "CV sai chính tả, trình bày lộn xộn",
  4,
  "redflag",
  "Lỗi chính tả, phông chữ không thống nhất, căn lề lệch khiến nhà tuyển dụng đánh giá thấp sự cẩn thận.",
  ["chính tả", "trình bày"],
  "Rà soát chính tả trước khi gửi, dùng một mẫu CV thống nhất, xuất ra PDF.",
);
const REDFLAG_GENERIC = c(
  "Mô tả công việc chung chung, không có kết quả",
  4,
  "redflag",
  'Chỉ liệt kê nhiệm vụ ("phụ trách", "hỗ trợ") mà không nói rõ làm được gì, quy mô ra sao.',
  ["kết quả", "thành tích"],
  "Mỗi gạch đầu dòng bắt đầu bằng động từ, nêu việc đã làm và kết quả đo được nếu có.",
);

const ROLES: RoleSeed[] = [
  /* ---------------- Digital Marketing ---------------- */
  {
    field: "digital-marketing",
    slug: "nhan-vien-digital-marketing",
    name: "Nhân viên Digital Marketing",
    aliases: ["Digital Marketing Executive", "Chuyên viên Digital Marketing", "Performance Marketing Executive"],
    summary:
      "Lên kế hoạch và triển khai các kênh marketing trực tuyến (quảng cáo trả phí, mạng xã hội, email, SEO cơ bản), theo dõi số liệu và tối ưu chi phí theo mục tiêu kinh doanh.",
    levels: ["fresher", "junior", "middle", "senior"],
    keywords: [
      "digital marketing",
      "facebook ads",
      "google ads",
      "tiktok ads",
      "performance",
      "chạy quảng cáo",
      "cpa",
      "roas",
    ],
    criteria: {
      summary:
        "Nhà tuyển dụng ưu tiên người đã tự tay vận hành chiến dịch quảng cáo, đọc được số liệu và biết tối ưu theo mục tiêu (đơn hàng, khách hàng tiềm năng) thay vì chỉ đăng bài.",
      keywords: ["digital marketing", "quảng cáo", "ads", "performance", "kpi"],
      items: [
        c(
          "Kinh nghiệm chạy quảng cáo trả phí",
          5,
          "must",
          "Đã tự lên chiến dịch, nhắm đối tượng, viết nội dung quảng cáo và quản lý ngân sách trên ít nhất một nền tảng (Meta, Google, TikTok).",
          ["facebook ads", "google ads", "tiktok ads", "meta ads"],
          "Ghi rõ nền tảng, loại chiến dịch, quy mô ngân sách đã quản lý và kết quả theo chỉ số chính.",
        ),
        c(
          "Đọc và phân tích số liệu chiến dịch",
          5,
          "must",
          "Hiểu các chỉ số CPM, CTR, CPC, CPA, ROAS, tỷ lệ chuyển đổi; biết rút ra hành động tối ưu từ số liệu.",
          ["cpa", "roas", "ctr", "conversion", "báo cáo"],
          "Nêu một lần tối ưu cụ thể: chỉ số trước, việc đã thay đổi, chỉ số sau.",
        ),
        c(
          "Thành thạo công cụ đo lường",
          4,
          "must",
          "Sử dụng Google Analytics 4, Meta Pixel/Conversions API, Google Tag Manager để đo chuyển đổi.",
          ["ga4", "google analytics", "pixel", "gtm", "tag manager"],
          "Liệt kê công cụ trong mục Kỹ năng và nhắc tới trong kinh nghiệm khi đã cài đặt hoặc đọc báo cáo.",
        ),
        c(
          "Tư duy thử nghiệm A/B",
          3,
          "nice",
          "Chủ động thử nhiều mẫu quảng cáo, tệp đối tượng, trang đích để tìm phương án hiệu quả.",
          ["a/b test", "thử nghiệm", "creative"],
          "Mô tả một thử nghiệm đã chạy và kết luận rút ra.",
        ),
        c(
          "Phối hợp sản xuất nội dung quảng cáo",
          3,
          "nice",
          "Viết tiêu đề, nội dung ngắn, lên ý tưởng hình ảnh/video cùng đội thiết kế.",
          ["content ads", "copywriting", "creative brief"],
          "Đưa link hoặc mô tả ngắn các mẫu quảng cáo đã tham gia làm.",
        ),
        c(
          "Kiến thức SEO và email marketing cơ bản",
          2,
          "nice",
          "Hiểu nguyên tắc SEO on-page, biết gửi email theo phân khúc khách hàng.",
          ["seo", "email marketing", "crm"],
          "Ghi trong mục Kỹ năng; nếu có dự án thì nêu ngắn trong kinh nghiệm.",
        ),
        c(
          "Chứng chỉ của nền tảng quảng cáo",
          2,
          "nice",
          "Chứng chỉ Google Ads, Meta Blueprint... là điểm cộng, đặc biệt với ứng viên ít kinh nghiệm.",
          ["google ads certification", "meta blueprint"],
          "Ghi vào mục Chứng chỉ kèm năm cấp.",
        ),
        REDFLAG_GENERIC,
      ],
    },
    guideline: {
      summary:
        "CV nên làm nổi bật chiến dịch đã vận hành và kết quả theo chỉ số. 1 trang với ứng viên dưới 3 năm kinh nghiệm.",
      pages: 1,
      sections: [
        { key: "summary", required: true, tips: "2-3 câu: số năm làm digital, kênh mạnh nhất, loại sản phẩm đã làm." },
        {
          key: "experience",
          required: true,
          maxItems: 4,
          tips: "Mỗi vị trí 3-5 gạch đầu dòng, ưu tiên kết quả theo chỉ số.",
        },
        { key: "projects", tips: "Chiến dịch tiêu biểu: mục tiêu, kênh, ngân sách, kết quả." },
        { key: "skills", required: true, tips: "Tách nhóm: nền tảng quảng cáo, công cụ đo lường, công cụ thiết kế." },
        { key: "certificates" },
        { key: "education" },
      ],
      tips: [
        "Đặt kết quả lên đầu mỗi gạch đầu dòng, giải thích bối cảnh sau.",
        "Ghi rõ quy mô ngân sách đã quản lý theo tháng nếu được phép chia sẻ.",
        "Gom kỹ năng theo nhóm để nhà tuyển dụng quét nhanh.",
      ],
      pitfalls: [
        'Chỉ ghi "chạy quảng cáo Facebook" mà không có mục tiêu hay kết quả.',
        "Liệt kê quá nhiều công cụ chưa từng dùng thực tế.",
        "Đưa số liệu nội bộ của công ty cũ khi chưa được phép.",
      ],
      sampleLines: [
        "Vận hành chiến dịch {{kenh_quang_cao}} cho {{san_pham}}, đạt {{ket_qua}} trong {{thoi_gian}}.",
        "Tối ưu {{chi_so}} từ {{gia_tri_truoc}} xuống {{gia_tri_sau}} bằng cách {{hanh_dong}}.",
        "Quản lý ngân sách {{ngan_sach}} mỗi tháng trên {{so_kenh}} kênh.",
      ],
      templates: ["marketing-kinh-doanh", "hien-dai", "junior-dai-mau", "gon-gang"],
    },
  },
  {
    field: "digital-marketing",
    slug: "chuyen-vien-seo",
    name: "Chuyên viên SEO",
    aliases: ["SEO Executive", "SEO Specialist", "Nhân viên SEO"],
    summary:
      "Nghiên cứu từ khoá, tối ưu nội dung và kỹ thuật website để tăng lượng truy cập tự nhiên từ công cụ tìm kiếm, theo dõi thứ hạng và báo cáo hiệu quả.",
    levels: ["fresher", "junior", "middle", "senior"],
    keywords: ["seo", "search engine optimization", "từ khoá", "onpage", "offpage", "technical seo", "backlink"],
    criteria: {
      summary:
        "Ưu tiên người đã làm SEO cho website thật, hiểu cả nội dung lẫn kỹ thuật và chứng minh được tăng trưởng truy cập tự nhiên.",
      keywords: ["seo", "organic", "từ khoá", "google search console"],
      items: [
        c(
          "Nghiên cứu và lập bộ từ khoá",
          5,
          "must",
          "Xác định từ khoá theo ý định tìm kiếm, nhóm chủ đề, ưu tiên theo độ khó và giá trị kinh doanh.",
          ["keyword research", "từ khoá", "search intent", "ahrefs", "semrush"],
          "Nêu dự án đã lập bộ từ khoá: quy mô, cách phân nhóm, công cụ dùng.",
        ),
        c(
          "Tối ưu on-page và nội dung",
          5,
          "must",
          "Tối ưu tiêu đề, thẻ meta, cấu trúc heading, liên kết nội bộ; viết hoặc hướng dẫn viết bài chuẩn SEO.",
          ["onpage", "content seo", "internal link", "meta"],
          "Mô tả quy trình tối ưu bài viết và kết quả thứ hạng/truy cập sau tối ưu.",
        ),
        c(
          "SEO kỹ thuật",
          4,
          "must",
          "Hiểu tốc độ tải trang, khả năng lập chỉ mục, sitemap, robots, dữ liệu có cấu trúc, Core Web Vitals.",
          ["technical seo", "core web vitals", "schema", "sitemap", "index"],
          "Liệt kê vấn đề kỹ thuật đã phát hiện và cách phối hợp với lập trình viên xử lý.",
        ),
        c(
          "Dùng thành thạo công cụ SEO",
          4,
          "must",
          "Google Search Console, Google Analytics 4 và ít nhất một công cụ phân tích như Ahrefs, Semrush.",
          ["google search console", "ga4", "ahrefs", "semrush", "screaming frog"],
          "Ghi trong mục Kỹ năng; nhắc tới khi mô tả cách đo kết quả.",
        ),
        c(
          "Xây dựng liên kết bền vững",
          3,
          "nice",
          "Có chiến lược backlink chất lượng, tránh kỹ thuật bị công cụ tìm kiếm phạt.",
          ["backlink", "offpage", "guest post", "pr"],
          "Mô tả cách tiếp cận, tránh nêu tên đối tác nếu không được phép.",
        ),
        c(
          "Báo cáo và trình bày kết quả",
          3,
          "nice",
          "Lập báo cáo định kỳ dễ hiểu cho người không chuyên, đề xuất hành động tiếp theo.",
          ["báo cáo seo", "looker studio", "dashboard"],
          "Nêu loại báo cáo đã làm và ai là người nhận.",
        ),
        c(
          "Dùng thủ thuật SEO mũ đen",
          4,
          "redflag",
          "Mua liên kết hàng loạt, nhồi từ khoá, nội dung sao chép... là dấu hiệu rủi ro với website.",
          ["black hat", "spam"],
          "Không đưa các kỹ thuật này vào CV; nhấn mạnh cách làm bền vững.",
        ),
      ],
    },
    guideline: {
      summary:
        "Làm nổi bật website đã SEO (lĩnh vực, quy mô) và thay đổi về truy cập tự nhiên. Có thể kèm link bài viết công khai.",
      pages: 1,
      sections: [
        { key: "summary", required: true },
        {
          key: "experience",
          required: true,
          maxItems: 4,
          tips: "Nêu lĩnh vực website, phần việc SEO phụ trách và kết quả.",
        },
        { key: "projects", tips: "Dự án SEO tiêu biểu: hiện trạng, việc đã làm, kết quả sau một khoảng thời gian." },
        { key: "skills", required: true, tips: "Tách: SEO nội dung, SEO kỹ thuật, công cụ." },
        { key: "certificates" },
        { key: "education" },
      ],
      tips: [
        "Nêu khoảng thời gian đạt kết quả để nhà tuyển dụng đánh giá đúng.",
        "Phân biệt rõ phần bạn trực tiếp làm và phần phối hợp với đội khác.",
        "Nếu có blog hoặc website cá nhân đã SEO, thêm link vào phần liên hệ.",
      ],
      pitfalls: [
        'Cam kết "lên top" mà không nói từ khoá, lĩnh vực hay thời gian.',
        "Chỉ liệt kê số bài viết đã đăng, không có kết quả.",
      ],
      sampleLines: [
        "Tăng truy cập tự nhiên cho website {{linh_vuc}} từ {{gia_tri_truoc}} lên {{gia_tri_sau}} trong {{thoi_gian}}.",
        "Xử lý {{van_de_ky_thuat}} cùng đội phát triển, giúp {{ket_qua}}.",
        "Lập bộ {{so_tu_khoa}} từ khoá theo {{so_nhom}} nhóm chủ đề cho {{website}}.",
      ],
      templates: ["marketing-kinh-doanh", "gon-gang", "junior-tinh-gon"],
    },
  },

  /* ---------------- Marketing ---------------- */
  {
    field: "marketing",
    slug: "chuyen-vien-marketing-thuong-hieu",
    name: "Chuyên viên Marketing thương hiệu",
    aliases: ["Brand Executive", "Brand Marketing Executive", "Nhân viên Marketing", "Marketing Executive"],
    summary:
      "Xây dựng và triển khai kế hoạch truyền thông thương hiệu, phối hợp agency và các bộ phận để thực hiện chiến dịch, theo dõi nhận biết và cảm nhận về thương hiệu.",
    levels: ["fresher", "junior", "middle", "senior", "manager"],
    keywords: ["brand", "thương hiệu", "marketing", "truyền thông", "campaign", "imc", "agency"],
    criteria: {
      summary:
        "Nhà tuyển dụng cần người hiểu người tiêu dùng, lên được kế hoạch chiến dịch tích hợp và quản lý triển khai đúng tiến độ, ngân sách.",
      keywords: ["brand", "marketing", "chiến dịch", "truyền thông"],
      items: [
        c(
          "Lập kế hoạch chiến dịch truyền thông",
          5,
          "must",
          "Từ mục tiêu kinh doanh đến thông điệp, kênh, ngân sách và lịch triển khai.",
          ["marketing plan", "campaign", "imc", "kế hoạch"],
          "Nêu chiến dịch đã tham gia lập kế hoạch: mục tiêu, kênh, vai trò của bạn.",
        ),
        c(
          "Hiểu người tiêu dùng và thị trường",
          4,
          "must",
          "Biết đọc nghiên cứu thị trường, chân dung khách hàng, phân tích đối thủ để rút ra insight.",
          ["insight", "consumer", "nghiên cứu thị trường", "đối thủ"],
          "Mô tả một insight bạn tìm ra và cách nó được dùng trong chiến dịch.",
        ),
        c(
          "Quản lý triển khai và phối hợp agency",
          4,
          "must",
          "Viết brief, theo dõi tiến độ, nghiệm thu sản phẩm sáng tạo, làm việc với nhiều bên.",
          ["brief", "agency", "quản lý dự án", "timeline"],
          "Nêu số dự án/chiến dịch phụ trách cùng lúc và cách bạn đảm bảo tiến độ.",
        ),
        c(
          "Đo lường hiệu quả thương hiệu",
          3,
          "nice",
          "Theo dõi chỉ số nhận biết, tương tác, thảo luận trên mạng xã hội, doanh số liên quan.",
          ["brand health", "social listening", "kpi", "đo lường"],
          "Ghi chỉ số dùng để đánh giá chiến dịch và kết quả đạt được.",
        ),
        c(
          "Kỹ năng viết và trình bày",
          3,
          "nice",
          "Viết thông điệp, kịch bản ngắn; trình bày kế hoạch thuyết phục trước quản lý.",
          ["copywriting", "thuyết trình", "storytelling"],
          "Đưa link sản phẩm truyền thông công khai đã tham gia (nếu có).",
        ),
        c(
          "Kiến thức digital marketing",
          3,
          "nice",
          "Hiểu cách các kênh trực tuyến hỗ trợ thương hiệu và đọc được báo cáo số liệu cơ bản.",
          ["digital", "social media", "ads"],
          "Ghi trong mục Kỹ năng và nêu kênh đã phối hợp triển khai.",
        ),
        REDFLAG_GENERIC,
      ],
    },
    guideline: {
      summary: "Trình bày theo chiến dịch: mục tiêu, vai trò, kết quả. Ứng viên từ 5 năm có thể dùng 2 trang.",
      pages: 1,
      sections: [
        { key: "summary", required: true, tips: "Nêu ngành hàng đã làm và thế mạnh (kế hoạch, triển khai, sáng tạo)." },
        { key: "experience", required: true, maxItems: 5 },
        { key: "projects", label: "Chiến dịch tiêu biểu", tips: "2-3 chiến dịch, mỗi chiến dịch 2-3 dòng." },
        { key: "skills", required: true },
        { key: "education" },
        { key: "languages" },
      ],
      tips: [
        "Ghi rõ ngành hàng (FMCG, bán lẻ, công nghệ...) vì nhà tuyển dụng rất quan tâm.",
        "Tách vai trò của bạn khỏi thành tích chung của cả đội.",
        "Nếu có portfolio chiến dịch, thêm link vào phần liên hệ.",
      ],
      pitfalls: [
        'Viết chung chung "tham gia các chiến dịch marketing".',
        "Kể quá nhiều chiến dịch nhỏ thay vì chọn chiến dịch tiêu biểu.",
      ],
      sampleLines: [
        "Lập kế hoạch và triển khai chiến dịch {{ten_chien_dich}} cho {{nganh_hang}}, đạt {{ket_qua}}.",
        "Phối hợp {{so_ben}} bên liên quan để ra mắt {{san_pham}} đúng tiến độ {{thoi_gian}}.",
        "Đề xuất insight {{insight}} làm nền cho thông điệp chiến dịch {{ten_chien_dich}}.",
      ],
      templates: ["marketing-kinh-doanh", "thanh-lich", "hien-dai", "junior-dai-mau"],
    },
  },

  /* ---------------- Content ---------------- */
  {
    field: "content",
    slug: "content-writer",
    name: "Content Writer",
    aliases: ["Nhân viên viết nội dung", "Copywriter", "Biên tập viên nội dung", "Content Marketing Executive"],
    summary:
      "Lên ý tưởng và viết nội dung cho website, mạng xã hội, email, quảng cáo theo giọng thương hiệu; phối hợp thiết kế và đội marketing để nội dung đạt mục tiêu.",
    levels: ["intern", "fresher", "junior", "middle", "senior"],
    keywords: ["content", "copywriting", "viết bài", "biên tập", "social media", "content marketing", "seo content"],
    criteria: {
      summary: "Nhà tuyển dụng đánh giá chủ yếu qua bài viết mẫu: văn phong phù hợp, đúng mục tiêu, không lỗi.",
      keywords: ["content", "viết", "biên tập", "portfolio"],
      items: [
        c(
          "Portfolio bài viết thực tế",
          5,
          "must",
          "Có bài viết đã đăng công khai hoặc bài mẫu thể hiện được nhiều dạng nội dung.",
          ["portfolio", "bài mẫu", "writing sample"],
          "Đặt link portfolio ở phần đầu CV; ghi rõ dạng bài và lĩnh vực.",
        ),
        c(
          "Viết đúng giọng thương hiệu và chân dung khách hàng",
          5,
          "must",
          "Điều chỉnh văn phong theo kênh, đối tượng và hướng dẫn thương hiệu.",
          ["tone of voice", "brand voice", "persona"],
          "Nêu các thương hiệu/ngành đã viết và cách bạn điều chỉnh văn phong.",
        ),
        c(
          "Chính tả, ngữ pháp, biên tập",
          4,
          "must",
          "Viết sạch lỗi, biết tự biên tập và biên tập bài của người khác.",
          ["biên tập", "chính tả", "editing", "proofreading"],
          "CV phải hoàn toàn không lỗi chính tả - đây là bằng chứng trực tiếp.",
        ),
        c(
          "Viết nội dung chuẩn SEO",
          3,
          "nice",
          "Hiểu từ khoá, cấu trúc bài, thẻ tiêu đề để bài viết lên được kết quả tìm kiếm.",
          ["seo content", "từ khoá", "onpage"],
          "Nêu bài viết đã có thứ hạng tốt hoặc lượng truy cập tăng (nếu đo được).",
        ),
        c(
          "Đo lường hiệu quả nội dung",
          3,
          "nice",
          "Theo dõi lượt đọc, tương tác, chuyển đổi để cải thiện nội dung.",
          ["engagement", "analytics", "ctr"],
          "Đưa ví dụ một nội dung được cải thiện dựa trên số liệu.",
        ),
        c(
          "Lên ý tưởng và lịch nội dung",
          3,
          "nice",
          "Chủ động đề xuất chủ đề, lập content calendar theo chiến dịch.",
          ["content plan", "content calendar", "ý tưởng"],
          "Mô tả kế hoạch nội dung bạn đã lập: kênh, tần suất, mục tiêu.",
        ),
        c(
          "Kỹ năng hỗ trợ: thiết kế đơn giản, quay dựng ngắn",
          2,
          "nice",
          "Biết dùng công cụ thiết kế/biên tập video cơ bản là điểm cộng ở đội nhỏ.",
          ["canva", "capcut", "video ngắn"],
          "Ghi trong mục Kỹ năng.",
        ),
        REDFLAG_TYPO,
      ],
    },
    guideline: {
      summary: "CV ngắn gọn, văn phong chỉn chu - bản thân CV là một bài mẫu. Link portfolio đặt ở đầu.",
      pages: 1,
      sections: [
        {
          key: "summary",
          required: true,
          tips: "Viết như một đoạn giới thiệu bản thân có giọng văn riêng nhưng chuyên nghiệp.",
        },
        { key: "experience", required: true, maxItems: 4 },
        { key: "projects", label: "Nội dung tiêu biểu", tips: "Chọn 3-5 bài/chiến dịch nội dung, kèm link." },
        { key: "skills", required: true },
        { key: "education" },
        { key: "activities", tips: "Câu lạc bộ viết, báo sinh viên, blog cá nhân đều có giá trị." },
      ],
      tips: [
        "Đặt link portfolio ngay dưới tên và thông tin liên hệ.",
        "Ghi rõ dạng nội dung đã viết: bài website, mạng xã hội, email, kịch bản video.",
        "Đọc lại CV thành tiếng để bắt lỗi diễn đạt.",
      ],
      pitfalls: [
        "Không có link bài viết nào để kiểm chứng.",
        'Lạm dụng tính từ sáo rỗng như "sáng tạo, năng động" mà không có ví dụ.',
        "Sai chính tả trong chính CV.",
      ],
      sampleLines: [
        "Viết {{dang_noi_dung}} cho {{kenh}} của {{nganh_hang}}, đạt {{ket_qua}}.",
        "Xây dựng lịch nội dung {{tan_suat}} cho {{kenh}}, phối hợp với {{bo_phan}}.",
        "Biên tập {{so_luong}} bài viết mỗi tháng theo hướng dẫn thương hiệu {{ten_thuong_hieu}}.",
      ],
      templates: ["toi-gian", "thanh-lich", "sang-tao", "junior-the-mem"],
    },
  },

  /* ---------------- IT ---------------- */
  {
    field: "it",
    slug: "lap-trinh-vien-backend",
    name: "Lập trình viên Backend",
    aliases: ["Backend Developer", "Backend Engineer", "Kỹ sư phần mềm Backend", "Server-side Developer"],
    summary:
      "Thiết kế và phát triển API, xử lý nghiệp vụ phía máy chủ, làm việc với cơ sở dữ liệu, đảm bảo hiệu năng, bảo mật và khả năng mở rộng của hệ thống.",
    levels: ["intern", "fresher", "junior", "middle", "senior", "lead"],
    keywords: ["backend", "api", "java", "node.js", "python", "go", "php", ".net", "sql", "microservices", "rest"],
    criteria: {
      summary:
        "Nhà tuyển dụng xem ngôn ngữ/framework chính, mức độ làm chủ cơ sở dữ liệu và kinh nghiệm với hệ thống chạy thật (quy mô, độ ổn định).",
      keywords: ["backend", "api", "database", "server"],
      items: [
        c(
          "Thành thạo một ngôn ngữ và framework backend",
          5,
          "must",
          "Ví dụ Java/Spring, Node.js/NestJS, Python/Django-FastAPI, Go, PHP/Laravel, C#/.NET - đúng với yêu cầu JD.",
          ["java", "spring boot", "node.js", "nestjs", "python", "golang", "php", "laravel", ".net"],
          "Ghi ngôn ngữ chính lên đầu mục Kỹ năng và nhắc lại trong từng dự án đã dùng.",
        ),
        c(
          "Thiết kế API và cơ sở dữ liệu",
          5,
          "must",
          "Thiết kế REST/GraphQL API, mô hình dữ liệu, chỉ mục, giao dịch; viết truy vấn hiệu quả.",
          ["rest api", "graphql", "postgresql", "mysql", "mongodb", "sql"],
          "Mô tả hệ thống đã thiết kế: thành phần chính, lựa chọn công nghệ và lý do.",
        ),
        c(
          "Kinh nghiệm hệ thống chạy thật",
          4,
          "must",
          "Đã đưa tính năng lên môi trường thật, xử lý sự cố, theo dõi log và hiệu năng.",
          ["production", "monitoring", "logging", "performance"],
          "Nêu quy mô hệ thống (người dùng, lượng yêu cầu) nếu được phép và vai trò của bạn.",
        ),
        c(
          "Cache, hàng đợi, kiến trúc phân tán",
          3,
          "nice",
          "Dùng Redis, message queue (Kafka, RabbitMQ), hiểu microservices khi phù hợp.",
          ["redis", "kafka", "rabbitmq", "microservices"],
          "Đưa vào dự án cụ thể: dùng để giải quyết vấn đề gì.",
        ),
        c(
          "Docker, CI/CD, cloud",
          3,
          "nice",
          "Đóng gói ứng dụng, viết pipeline triển khai, làm việc với AWS/GCP/Azure.",
          ["docker", "kubernetes", "ci/cd", "aws", "gcp", "azure"],
          "Ghi trong mục Kỹ năng và nêu phần việc đã tự làm.",
        ),
        c(
          "Viết test và review code",
          3,
          "nice",
          "Viết unit/integration test, tham gia review code, tuân thủ quy ước nhóm.",
          ["unit test", "integration test", "code review", "clean code"],
          "Nêu thói quen/quy trình chất lượng trong dự án.",
        ),
        c(
          "Đọc hiểu tài liệu tiếng Anh",
          3,
          "must",
          "Đọc tài liệu kỹ thuật, trao đổi bằng văn bản với đồng nghiệp/khách hàng nước ngoài.",
          ["tiếng anh", "english"],
          "Ghi trình độ thực tế trong mục Ngoại ngữ; chứng chỉ nếu có.",
        ),
        c(
          "Liệt kê công nghệ không giải thích được",
          4,
          "redflag",
          "Danh sách công nghệ dài nhưng không có dự án nào dùng tới - dễ bị hỏi vặn khi phỏng vấn.",
          ["buzzword"],
          "Chỉ ghi công nghệ đã thực sự dùng, gắn với dự án.",
        ),
      ],
    },
    guideline: {
      summary:
        "Ưu tiên kỹ năng và dự án. Mỗi dự án nêu công nghệ, vai trò, vấn đề kỹ thuật đã giải quyết. Kèm link GitHub nếu có.",
      pages: 1,
      sections: [
        { key: "summary", tips: "1-2 câu: số năm kinh nghiệm, ngôn ngữ chính, loại hệ thống đã làm." },
        { key: "skills", required: true, tips: "Nhóm: ngôn ngữ, framework, cơ sở dữ liệu, hạ tầng." },
        {
          key: "experience",
          required: true,
          maxItems: 4,
          tips: "Mỗi công việc: sản phẩm, công nghệ, đóng góp kỹ thuật.",
        },
        { key: "projects", tips: "Dự án cá nhân/mã nguồn mở có link kho mã." },
        { key: "education" },
        { key: "certificates" },
        { key: "languages" },
      ],
      tips: [
        "Đưa link GitHub/GitLab công khai lên phần liên hệ nếu có dự án đáng xem.",
        "Viết gạch đầu dòng theo dạng vấn đề - giải pháp - kết quả.",
        "Ghi phiên bản/biến thể công nghệ khi quan trọng (VD Java 17, Spring Boot 3).",
      ],
      pitfalls: [
        "CV 3-4 trang liệt kê mọi dự án nhỏ.",
        "Thanh kỹ năng dạng phần trăm hoặc thang sao tự chấm - không có ý nghĩa với nhà tuyển dụng.",
        "Thiếu mô tả vai trò cá nhân trong dự án nhóm.",
      ],
      sampleLines: [
        "Thiết kế và phát triển {{tinh_nang}} bằng {{cong_nghe}}, phục vụ {{quy_mo}}.",
        "Giảm {{chi_so_hieu_nang}} từ {{gia_tri_truoc}} xuống {{gia_tri_sau}} nhờ {{giai_phap}}.",
        "Xây dựng {{so_api}} API cho {{he_thong}}, tích hợp với {{he_thong_khac}}.",
      ],
      templates: ["ky-su-phan-mem", "us-ats", "junior-tinh-gon", "co-dien"],
    },
  },
  {
    field: "it",
    slug: "lap-trinh-vien-frontend",
    name: "Lập trình viên Frontend",
    aliases: ["Frontend Developer", "Front-end Engineer", "Web Developer", "React Developer"],
    summary:
      "Xây dựng giao diện web từ thiết kế, đảm bảo trải nghiệm mượt, đúng chuẩn truy cập và hiển thị tốt trên nhiều thiết bị; tích hợp API với backend.",
    levels: ["intern", "fresher", "junior", "middle", "senior", "lead"],
    keywords: ["frontend", "react", "vue", "angular", "next.js", "typescript", "javascript", "html", "css", "ui"],
    criteria: {
      summary:
        "Nhà tuyển dụng muốn thấy sản phẩm chạy được: link demo, kho mã, và khả năng biến thiết kế thành giao diện chính xác.",
      keywords: ["frontend", "react", "javascript", "ui"],
      items: [
        c(
          "JavaScript/TypeScript vững",
          5,
          "must",
          "Hiểu bất đồng bộ, phạm vi biến, kiểu dữ liệu; dùng TypeScript trong dự án thật.",
          ["javascript", "typescript", "es6"],
          "Ghi lên đầu mục Kỹ năng; dự án nêu rõ có dùng TypeScript.",
        ),
        c(
          "Thành thạo một framework hiện đại",
          5,
          "must",
          "React/Next.js, Vue/Nuxt hoặc Angular - quản lý trạng thái, định tuyến, tối ưu render.",
          ["react", "next.js", "vue", "nuxt", "angular", "redux"],
          "Mỗi dự án ghi framework, thư viện chính và phần bạn xây dựng.",
        ),
        c(
          "HTML/CSS, responsive, chính xác theo thiết kế",
          4,
          "must",
          "Dựng giao diện đúng thiết kế Figma, hiển thị tốt trên nhiều kích thước màn hình.",
          ["html", "css", "tailwind", "responsive", "figma"],
          "Đưa link demo hoặc ảnh chụp sản phẩm (trong portfolio).",
        ),
        c(
          "Hiệu năng và trải nghiệm",
          3,
          "nice",
          "Tối ưu tốc độ tải, Core Web Vitals, lazy-load, chia nhỏ gói mã.",
          ["performance", "core web vitals", "lighthouse", "ssr"],
          "Nêu cải thiện hiệu năng cụ thể đã làm.",
        ),
        c(
          "Khả năng truy cập (accessibility)",
          2,
          "nice",
          "Dùng đúng ngữ nghĩa HTML, ARIA, hỗ trợ bàn phím và trình đọc màn hình.",
          ["accessibility", "a11y", "wcag", "aria"],
          "Ghi trong mục Kỹ năng hoặc dự án nếu đã áp dụng.",
        ),
        c(
          "Test và công cụ build",
          3,
          "nice",
          "Viết test với Jest/Vitest/Testing Library, hiểu Vite/Webpack, Git flow.",
          ["jest", "vitest", "testing library", "vite", "webpack", "git"],
          "Liệt kê trong Kỹ năng; nêu trong dự án nếu có.",
        ),
        c(
          "Không có sản phẩm để xem",
          3,
          "redflag",
          "Với vị trí frontend, thiếu link demo/kho mã khiến nhà tuyển dụng khó đánh giá, nhất là ứng viên mới.",
          ["portfolio", "github", "demo"],
          "Thêm ít nhất 1-2 dự án có link xem được.",
        ),
      ],
    },
    guideline: {
      summary:
        "Kỹ năng và dự án có link demo đặt lên trước. Thiết kế CV gọn, dễ quét - chính CV cũng thể hiện con mắt giao diện.",
      pages: 1,
      sections: [
        { key: "summary" },
        { key: "skills", required: true, tips: "Nhóm: ngôn ngữ, framework, styling, công cụ." },
        { key: "experience", required: true, maxItems: 4 },
        {
          key: "projects",
          required: true,
          maxItems: 4,
          tips: "Mỗi dự án: link demo, link mã, công nghệ, phần bạn làm.",
        },
        { key: "education" },
        { key: "languages" },
      ],
      tips: [
        "Link demo nên mở được ngay, không cần đăng nhập.",
        "Nêu sản phẩm phục vụ ai, phần giao diện nào do bạn làm.",
        "Giữ CV một cột để hệ thống lọc hồ sơ đọc tốt.",
      ],
      pitfalls: ["Dự án theo hướng dẫn khoá học không chỉnh sửa gì thêm.", "Link demo hỏng hoặc kho mã để riêng tư."],
      sampleLines: [
        "Xây dựng {{man_hinh}} bằng {{cong_nghe}}, phục vụ {{doi_tuong_nguoi_dung}}.",
        "Cải thiện {{chi_so_hieu_nang}} từ {{gia_tri_truoc}} lên {{gia_tri_sau}} bằng {{giai_phap}}.",
        "Chuyển {{so_man_hinh}} màn hình từ thiết kế sang giao diện dùng chung với {{thu_vien}}.",
      ],
      templates: ["ky-su-phan-mem", "us-ats", "junior-tinh-gon", "hien-dai"],
    },
  },

  /* ---------------- Data ---------------- */
  {
    field: "data",
    slug: "chuyen-vien-phan-tich-du-lieu",
    name: "Chuyên viên Phân tích dữ liệu",
    aliases: ["Data Analyst", "Business Analyst (dữ liệu)", "BI Analyst", "Nhân viên phân tích dữ liệu"],
    summary:
      "Thu thập, làm sạch và phân tích dữ liệu kinh doanh; xây dựng báo cáo, dashboard; đưa ra nhận định giúp các bộ phận ra quyết định.",
    levels: ["intern", "fresher", "junior", "middle", "senior"],
    keywords: ["data analyst", "sql", "excel", "power bi", "tableau", "python", "dashboard", "phân tích dữ liệu"],
    criteria: {
      summary:
        "Ưu tiên người viết SQL tốt, trực quan hoá rõ ràng và quan trọng nhất là biến số liệu thành đề xuất kinh doanh.",
      keywords: ["data", "sql", "dashboard", "phân tích"],
      items: [
        c(
          "SQL thành thạo",
          5,
          "must",
          "Viết truy vấn nối bảng, gom nhóm, hàm cửa sổ; hiểu cấu trúc kho dữ liệu.",
          ["sql", "postgresql", "mysql", "bigquery", "window function"],
          "Ghi lên đầu mục Kỹ năng; nêu loại phân tích đã làm bằng SQL.",
        ),
        c(
          "Trực quan hoá và dashboard",
          5,
          "must",
          "Xây dashboard bằng Power BI, Tableau, Looker Studio; chọn biểu đồ phù hợp, dễ đọc.",
          ["power bi", "tableau", "looker studio", "dashboard", "visualization"],
          "Mô tả dashboard đã làm: ai dùng, theo dõi chỉ số gì, giúp quyết định gì.",
        ),
        c(
          "Tư duy kinh doanh, đặt câu hỏi đúng",
          5,
          "must",
          "Hiểu chỉ số kinh doanh của bộ phận được hỗ trợ, đặt giả thuyết và kiểm chứng bằng dữ liệu.",
          ["business insight", "kpi", "phân tích kinh doanh"],
          "Đưa ví dụ một phân tích dẫn tới hành động cụ thể.",
        ),
        c(
          "Excel/Google Sheets nâng cao",
          4,
          "must",
          "Pivot, hàm tra cứu, xử lý dữ liệu nhanh cho yêu cầu đột xuất.",
          ["excel", "google sheets", "pivot", "vlookup", "xlookup"],
          "Ghi trong mục Kỹ năng.",
        ),
        c(
          "Python/R cho phân tích",
          3,
          "nice",
          "Dùng pandas, thống kê cơ bản, tự động hoá xử lý dữ liệu.",
          ["python", "pandas", "r", "thống kê"],
          "Nêu dự án dùng Python, kèm link notebook nếu công khai được.",
        ),
        c(
          "Kiến thức thống kê và thử nghiệm",
          3,
          "nice",
          "Hiểu phân phối, ý nghĩa thống kê, thiết kế và đọc kết quả A/B test.",
          ["statistics", "a/b test", "hypothesis"],
          "Nêu thử nghiệm đã phân tích và kết luận.",
        ),
        c(
          "Kỹ năng trình bày kết quả",
          3,
          "nice",
          "Kể câu chuyện từ dữ liệu, trình bày ngắn gọn cho người không chuyên.",
          ["storytelling", "presentation", "báo cáo"],
          "Nêu đối tượng nhận báo cáo (ban giám đốc, phòng kinh doanh...).",
        ),
        c(
          "Chỉ liệt kê công cụ, không có câu chuyện kinh doanh",
          3,
          "redflag",
          "CV toàn tên công cụ nhưng không cho thấy phân tích đã giúp được gì.",
          ["insight"],
          "Mỗi gạch đầu dòng nên có: câu hỏi kinh doanh - cách phân tích - kết quả/đề xuất.",
        ),
      ],
    },
    guideline: {
      summary:
        "Làm nổi bật các phân tích có tác động và công cụ chính. Ứng viên mới nên có 2-3 dự án phân tích với dữ liệu công khai.",
      pages: 1,
      sections: [
        { key: "summary" },
        { key: "skills", required: true, tips: "Nhóm: truy vấn, trực quan hoá, lập trình, thống kê." },
        { key: "experience", required: true, maxItems: 4 },
        { key: "projects", tips: "Dự án phân tích: câu hỏi, dữ liệu, phương pháp, kết luận, link." },
        { key: "education" },
        { key: "certificates" },
      ],
      tips: [
        "Không đưa dữ liệu nội bộ thật của công ty cũ vào portfolio.",
        "Ưu tiên kết quả kinh doanh hơn mô tả kỹ thuật.",
        "Nếu có dashboard công khai, thêm link xem trực tiếp.",
      ],
      pitfalls: [
        'Viết "làm báo cáo hàng tuần" mà không nói báo cáo dùng để làm gì.',
        "Ghi kỹ năng học máy nâng cao khi vị trí chỉ cần phân tích mô tả.",
      ],
      sampleLines: [
        "Xây dựng dashboard {{chu_de}} trên {{cong_cu}} cho {{bo_phan}}, giúp {{ket_qua}}.",
        "Phân tích {{du_lieu}} để tìm nguyên nhân {{van_de}}, đề xuất {{giai_phap}}.",
        "Tự động hoá báo cáo {{ten_bao_cao}}, giảm thời gian từ {{gia_tri_truoc}} xuống {{gia_tri_sau}}.",
      ],
      templates: ["ky-su-phan-mem", "gon-gang", "us-ats", "junior-tinh-gon"],
    },
  },

  /* ---------------- Design ---------------- */
  {
    field: "design",
    slug: "nha-thiet-ke-ui-ux",
    name: "Nhà thiết kế UI/UX",
    aliases: ["UI/UX Designer", "Product Designer", "UX Designer", "UI Designer"],
    summary:
      "Nghiên cứu người dùng, thiết kế luồng trải nghiệm, wireframe, prototype và giao diện cho sản phẩm số; phối hợp với đội sản phẩm và lập trình.",
    levels: ["intern", "fresher", "junior", "middle", "senior", "lead"],
    keywords: ["ui", "ux", "figma", "product design", "prototype", "wireframe", "design system", "user research"],
    criteria: {
      summary:
        "Portfolio là yếu tố quyết định. Nhà tuyển dụng muốn thấy quá trình tư duy (vấn đề - nghiên cứu - giải pháp), không chỉ ảnh đẹp.",
      keywords: ["ui", "ux", "figma", "portfolio"],
      items: [
        c(
          "Portfolio có case study",
          5,
          "must",
          "Mỗi case study trình bày bối cảnh, vấn đề, quá trình, giải pháp và kết quả.",
          ["portfolio", "case study", "behance", "dribbble"],
          "Đặt link portfolio ở đầu CV, chọn 2-4 case study tốt nhất.",
        ),
        c(
          "Thành thạo Figma",
          5,
          "must",
          "Auto layout, component, variant, prototype; làm việc trên file chung với nhóm.",
          ["figma", "auto layout", "component", "prototype"],
          "Ghi lên đầu mục Kỹ năng.",
        ),
        c(
          "Nghiên cứu và kiểm thử người dùng",
          4,
          "must",
          "Phỏng vấn người dùng, kiểm thử khả dụng, phân tích hành vi để ra quyết định thiết kế.",
          ["user research", "usability testing", "persona", "user interview"],
          "Nêu phương pháp đã dùng và điều thay đổi trong thiết kế nhờ đó.",
        ),
        c(
          "Tư duy hệ thống thiết kế",
          3,
          "nice",
          "Xây dựng hoặc bảo trì design system, thư viện component nhất quán.",
          ["design system", "ui kit", "component library"],
          "Mô tả quy mô hệ thống và cách đội lập trình sử dụng.",
        ),
        c(
          "Phối hợp với lập trình viên",
          3,
          "nice",
          "Bàn giao thiết kế rõ ràng, hiểu giới hạn kỹ thuật, kiểm tra sản phẩm sau khi dựng.",
          ["handoff", "dev mode", "html css"],
          "Nêu cách bạn bàn giao và rà soát sau khi ra mắt.",
        ),
        c(
          "Kiến thức khả năng truy cập",
          2,
          "nice",
          "Độ tương phản màu, kích thước chạm, thiết kế cho nhiều nhóm người dùng.",
          ["accessibility", "wcag", "contrast"],
          "Ghi trong case study nếu đã áp dụng.",
        ),
        c(
          "Portfolio chỉ có ảnh, không giải thích",
          4,
          "redflag",
          "Chỉ đăng ảnh giao diện mà không nói vấn đề cần giải quyết hay vai trò của bạn.",
          ["portfolio"],
          "Thêm phần mô tả ngắn cho từng dự án: vai trò, quyết định chính.",
        ),
      ],
    },
    guideline: {
      summary:
        "CV ngắn, gọn, thẩm mỹ - đóng vai trò dẫn tới portfolio. Thiết kế CV phải dễ đọc, không lấn át nội dung.",
      pages: 1,
      sections: [
        { key: "summary", required: true },
        { key: "experience", required: true, maxItems: 4 },
        {
          key: "projects",
          label: "Dự án tiêu biểu",
          maxItems: 4,
          tips: "Mỗi dự án: loại sản phẩm, vai trò, link case study.",
        },
        { key: "skills", required: true },
        { key: "education" },
      ],
      tips: [
        "Link portfolio phải mở được và hiển thị tốt trên điện thoại.",
        "Dùng thống nhất một bộ phông, căn lề chuẩn - CV cũng là sản phẩm thiết kế.",
        "Gắn mỗi dự án với loại sản phẩm (ứng dụng di động, web, hệ thống nội bộ).",
      ],
      pitfalls: ["CV quá nhiều màu, hình trang trí khiến khó đọc.", "Không nêu vai trò khi dự án làm theo nhóm."],
      sampleLines: [
        "Thiết kế lại {{luong_trai_nghiem}} cho {{san_pham}}, giúp {{ket_qua}}.",
        "Thực hiện {{so_buoi}} buổi phỏng vấn người dùng để xác định {{van_de}}.",
        "Xây dựng thư viện {{so_component}} component dùng chung cho {{doi_ngu}}.",
      ],
      templates: ["sang-tao", "toi-gian", "junior-cot-trai", "hien-dai"],
    },
  },
  {
    field: "design",
    slug: "nhan-vien-thiet-ke-do-hoa",
    name: "Nhân viên Thiết kế đồ hoạ",
    aliases: ["Graphic Designer", "Designer", "Thiết kế đồ hoạ", "Visual Designer"],
    summary:
      "Thiết kế ấn phẩm truyền thông in ấn và trực tuyến (bài đăng mạng xã hội, banner, quảng cáo, nhận diện thương hiệu) theo yêu cầu của đội marketing.",
    levels: ["intern", "fresher", "junior", "middle", "senior"],
    keywords: [
      "graphic design",
      "photoshop",
      "illustrator",
      "thiết kế",
      "banner",
      "key visual",
      "nhận diện thương hiệu",
    ],
    criteria: {
      summary:
        "Nhà tuyển dụng đánh giá qua portfolio: thẩm mỹ, sự đa dạng ấn phẩm, tốc độ và mức độ tuân thủ nhận diện thương hiệu.",
      keywords: ["thiết kế", "graphic", "portfolio"],
      items: [
        c(
          "Portfolio đa dạng ấn phẩm",
          5,
          "must",
          "Có sản phẩm cho nhiều kênh: mạng xã hội, in ấn, quảng cáo, key visual chiến dịch.",
          ["portfolio", "behance", "key visual"],
          "Đặt link portfolio đầu CV, sắp theo loại ấn phẩm.",
        ),
        c(
          "Thành thạo bộ công cụ thiết kế",
          5,
          "must",
          "Photoshop, Illustrator; biết thêm InDesign, Figma hoặc công cụ dựng video ngắn là lợi thế.",
          ["photoshop", "illustrator", "indesign", "figma"],
          "Ghi trong mục Kỹ năng theo mức độ dùng thực tế.",
        ),
        c(
          "Nền tảng thẩm mỹ: bố cục, màu, chữ",
          4,
          "must",
          "Bố cục rõ, phối màu hài hoà, chọn và xử lý chữ tốt, đặc biệt chữ tiếng Việt có dấu.",
          ["typography", "layout", "color"],
          "Thể hiện qua portfolio và chính bố cục CV.",
        ),
        c(
          "Tuân thủ nhận diện thương hiệu",
          4,
          "must",
          "Làm việc với brand guideline, giữ nhất quán qua nhiều ấn phẩm.",
          ["brand guideline", "nhận diện thương hiệu", "ci"],
          "Nêu thương hiệu/ngành đã thiết kế theo guideline.",
        ),
        c(
          "Kiến thức in ấn",
          2,
          "nice",
          "Hiểu hệ màu, độ phân giải, bù xén, chất liệu khi xuất file in.",
          ["in ấn", "cmyk", "print"],
          "Ghi trong Kỹ năng nếu có kinh nghiệm thực tế.",
        ),
        c(
          "Chuyển động và video ngắn",
          3,
          "nice",
          "Làm ảnh động, video ngắn cho mạng xã hội bằng After Effects, Premiere hoặc CapCut.",
          ["after effects", "premiere", "motion", "video"],
          "Thêm vài sản phẩm chuyển động vào portfolio.",
        ),
        c(
          "Quản lý thời gian và tiếp nhận góp ý",
          3,
          "nice",
          "Xử lý nhiều yêu cầu cùng lúc, sửa theo góp ý đúng hạn.",
          ["deadline", "feedback"],
          "Nêu khối lượng công việc thường xử lý mỗi tuần nếu phù hợp.",
        ),
      ],
    },
    guideline: {
      summary: "CV ngắn, dẫn tới portfolio. Có thể dùng bố cục 2 cột nhưng vẫn ưu tiên dễ đọc.",
      pages: 1,
      sections: [
        { key: "summary" },
        { key: "experience", required: true, maxItems: 4 },
        { key: "projects", label: "Ấn phẩm tiêu biểu", maxItems: 5 },
        { key: "skills", required: true },
        { key: "education" },
      ],
      tips: [
        "Chọn lọc sản phẩm tốt nhất thay vì đưa tất cả.",
        "Ghi rõ phần bạn tự thiết kế và phần làm theo mẫu có sẵn.",
      ],
      pitfalls: [
        "Dùng sản phẩm của người khác hoặc mẫu tải về trong portfolio.",
        "CV dùng quá nhiều phông chữ khác nhau.",
      ],
      sampleLines: [
        "Thiết kế {{loai_an_pham}} cho chiến dịch {{ten_chien_dich}} trên {{kenh}}.",
        "Thực hiện {{so_luong}} ấn phẩm mỗi tháng theo nhận diện thương hiệu {{ten_thuong_hieu}}.",
      ],
      templates: ["sang-tao", "junior-cot-trai", "thanh-lich"],
    },
  },

  /* ---------------- Sales ---------------- */
  {
    field: "sales",
    slug: "nhan-vien-kinh-doanh-b2b",
    name: "Nhân viên Kinh doanh B2B",
    aliases: [
      "B2B Sales Executive",
      "Account Executive",
      "Nhân viên kinh doanh doanh nghiệp",
      "Business Development Executive",
    ],
    summary:
      "Tìm kiếm và phát triển khách hàng doanh nghiệp, tư vấn giải pháp, đàm phán hợp đồng và chăm sóc quan hệ khách hàng lâu dài để đạt chỉ tiêu doanh số.",
    levels: ["fresher", "junior", "middle", "senior", "manager"],
    keywords: [
      "sales b2b",
      "kinh doanh",
      "account executive",
      "business development",
      "khách hàng doanh nghiệp",
      "crm",
      "đàm phán",
    ],
    criteria: {
      summary:
        "Nhà tuyển dụng nhìn vào thành tích doanh số so với chỉ tiêu, loại khách hàng đã bán và chu kỳ bán hàng đã xử lý.",
      keywords: ["sales", "b2b", "doanh số", "khách hàng"],
      items: [
        c(
          "Thành tích đạt chỉ tiêu doanh số",
          5,
          "must",
          "Có kết quả so với chỉ tiêu được giao trong các kỳ gần nhất.",
          ["doanh số", "kpi", "quota", "chỉ tiêu"],
          "Ghi tỷ lệ đạt chỉ tiêu theo kỳ hoặc thứ hạng trong đội nếu được phép chia sẻ.",
        ),
        c(
          "Tìm kiếm và phát triển khách hàng mới",
          5,
          "must",
          "Chủ động tìm nguồn khách (gọi điện, email, mạng lưới, sự kiện), đặt lịch gặp.",
          ["prospecting", "lead generation", "cold call", "telesales", "hunting"],
          "Mô tả kênh tìm khách hiệu quả nhất và kết quả.",
        ),
        c(
          "Tư vấn giải pháp và đàm phán",
          4,
          "must",
          "Hiểu nhu cầu doanh nghiệp, trình bày giải pháp, xử lý phản đối, chốt hợp đồng.",
          ["tư vấn giải pháp", "đàm phán", "chốt sale", "solution selling"],
          "Nêu loại sản phẩm/dịch vụ đã bán và quy mô hợp đồng điển hình.",
        ),
        c(
          "Quản lý quan hệ khách hàng",
          4,
          "must",
          "Chăm sóc sau bán, bán thêm, gia hạn; quản lý danh sách khách trên CRM.",
          ["crm", "account management", "upsell", "chăm sóc khách hàng"],
          "Nêu số khách hàng phụ trách và tỷ lệ gia hạn nếu có.",
        ),
        c(
          "Hiểu ngành hàng của khách",
          3,
          "nice",
          "Kinh nghiệm bán cho cùng nhóm ngành giúp rút ngắn thời gian làm quen.",
          ["ngành hàng", "domain"],
          "Ghi rõ ngành của khách hàng đã phục vụ.",
        ),
        c(
          "Kỹ năng trình bày và soạn đề xuất",
          3,
          "nice",
          "Soạn báo giá, đề xuất, thuyết trình trước nhóm ra quyết định của khách.",
          ["proposal", "thuyết trình", "báo giá"],
          "Nêu ví dụ một thương vụ có nhiều người ra quyết định.",
        ),
        c(
          "Không có con số kết quả",
          4,
          "redflag",
          "CV kinh doanh không có bất kỳ kết quả đo được nào khiến nhà tuyển dụng nghi ngờ năng lực.",
          ["kết quả"],
          "Ít nhất mỗi vị trí nên có một kết quả đo được (tương đối nếu không được tiết lộ số tuyệt đối).",
        ),
      ],
    },
    guideline: {
      summary: "Đặt thành tích doanh số lên đầu. Mỗi vị trí ghi sản phẩm, đối tượng khách hàng, kết quả.",
      pages: 1,
      sections: [
        { key: "summary", required: true, tips: "Ngành hàng, loại khách hàng, thành tích nổi bật nhất." },
        {
          key: "experience",
          required: true,
          maxItems: 4,
          tips: "Gạch đầu dòng đầu tiên luôn là kết quả so với chỉ tiêu.",
        },
        { key: "skills", required: true },
        { key: "certificates" },
        { key: "education" },
        { key: "languages" },
      ],
      tips: [
        "Dùng số tương đối (phần trăm đạt chỉ tiêu, thứ hạng) khi không được tiết lộ doanh số thật.",
        "Ghi rõ chu kỳ bán hàng (ngắn/dài) và giá trị hợp đồng điển hình.",
      ],
      pitfalls: [
        'Chỉ viết "tìm kiếm khách hàng, chăm sóc khách hàng" mà không có kết quả.',
        "Đưa tên khách hàng doanh nghiệp khi chưa được phép.",
      ],
      sampleLines: [
        "Đạt {{ty_le_chi_tieu}} chỉ tiêu doanh số {{ky}}, xếp {{thu_hang}} trong {{doi_nhom}}.",
        "Phát triển {{so_khach_hang}} khách hàng mới thuộc nhóm {{nganh_khach_hang}}.",
        "Đàm phán và ký hợp đồng {{loai_hop_dong}} với chu kỳ bán hàng {{thoi_gian}}.",
      ],
      templates: ["marketing-kinh-doanh", "gon-gang", "junior-trang-trong"],
    },
  },

  /* ---------------- Customer service ---------------- */
  {
    field: "customer-service",
    slug: "nhan-vien-cham-soc-khach-hang",
    name: "Nhân viên Chăm sóc khách hàng",
    aliases: ["Customer Service Executive", "CSKH", "Customer Support", "Nhân viên tư vấn khách hàng"],
    summary:
      "Tiếp nhận và giải đáp yêu cầu, khiếu nại của khách hàng qua điện thoại, chat, email, mạng xã hội; ghi nhận phản hồi và phối hợp bộ phận liên quan xử lý.",
    levels: ["intern", "fresher", "junior", "middle", "lead"],
    keywords: [
      "chăm sóc khách hàng",
      "cskh",
      "customer service",
      "call center",
      "tổng đài",
      "hỗ trợ khách hàng",
      "khiếu nại",
    ],
    criteria: {
      summary:
        "Nhà tuyển dụng cần người giao tiếp tốt, kiên nhẫn, xử lý tình huống khó và tuân thủ quy trình, chỉ số chất lượng.",
      keywords: ["cskh", "khách hàng", "hỗ trợ"],
      items: [
        c(
          "Giao tiếp rõ ràng, lịch sự",
          5,
          "must",
          "Nói và viết mạch lạc, đúng mực; giọng nói dễ nghe với vị trí tổng đài.",
          ["giao tiếp", "communication"],
          "Thể hiện qua kinh nghiệm phục vụ khách và cách viết CV gọn gàng.",
        ),
        c(
          "Xử lý khiếu nại và tình huống khó",
          5,
          "must",
          "Lắng nghe, giữ bình tĩnh, đưa giải pháp trong phạm vi quyền hạn, biết khi nào chuyển cấp.",
          ["xử lý khiếu nại", "complaint handling", "giải quyết vấn đề"],
          "Mô tả một tình huống khó đã xử lý và kết quả.",
        ),
        c(
          "Đạt chỉ số chất lượng dịch vụ",
          4,
          "must",
          "Quen với chỉ số mức hài lòng (CSAT), thời gian phản hồi, tỷ lệ giải quyết ngay lần đầu.",
          ["csat", "nps", "sla", "first contact resolution"],
          "Ghi chỉ số chất lượng đã đạt so với mục tiêu nếu được phép chia sẻ.",
        ),
        c(
          "Sử dụng hệ thống CRM, ticket",
          3,
          "must",
          "Ghi nhận, phân loại, theo dõi yêu cầu trên hệ thống; tra cứu thông tin nhanh.",
          ["crm", "ticket", "zendesk", "freshdesk", "hệ thống tổng đài"],
          "Ghi trong Kỹ năng loại hệ thống đã dùng.",
        ),
        c(
          "Hiểu sản phẩm/dịch vụ",
          3,
          "nice",
          "Nắm nhanh thông tin sản phẩm, chính sách để tư vấn chính xác.",
          ["kiến thức sản phẩm", "tư vấn"],
          "Nêu lĩnh vực sản phẩm đã hỗ trợ (ngân hàng, viễn thông, thương mại điện tử...).",
        ),
        c(
          "Bán thêm trong lúc hỗ trợ",
          2,
          "nice",
          "Phát hiện nhu cầu và giới thiệu sản phẩm phù hợp khi được yêu cầu.",
          ["upsell", "cross-sell"],
          "Nêu kết quả nếu vị trí cũ có chỉ tiêu bán thêm.",
        ),
        c(
          "Làm việc theo ca",
          2,
          "nice",
          "Sẵn sàng làm ca, cuối tuần với các trung tâm hỗ trợ dài giờ.",
          ["làm ca", "shift"],
          "Có thể ghi ngắn trong phần tóm tắt nếu JD yêu cầu.",
        ),
      ],
    },
    guideline: {
      summary: "CV 1 trang, nhấn mạnh kênh hỗ trợ đã làm, lĩnh vực sản phẩm và chỉ số chất lượng.",
      pages: 1,
      sections: [
        { key: "summary", required: true },
        { key: "experience", required: true, maxItems: 4 },
        {
          key: "skills",
          required: true,
          tips: "Giao tiếp, xử lý tình huống, hệ thống đã dùng, tốc độ gõ nếu nổi bật.",
        },
        { key: "languages", tips: "Quan trọng nếu hỗ trợ khách nước ngoài." },
        { key: "education" },
        { key: "activities" },
      ],
      tips: [
        "Ghi rõ kênh hỗ trợ: điện thoại, chat, email, mạng xã hội.",
        "Ứng viên mới có thể dùng kinh nghiệm bán hàng, phục vụ, tình nguyện để chứng minh kỹ năng giao tiếp.",
      ],
      pitfalls: [
        'Chỉ viết "nghe và trả lời điện thoại khách hàng".',
        "Bỏ qua chỉ số chất lượng khi vị trí cũ có đo lường.",
      ],
      sampleLines: [
        "Hỗ trợ khách hàng qua {{kenh_ho_tro}} cho sản phẩm {{linh_vuc_san_pham}}, đạt {{chi_so_chat_luong}}.",
        "Xử lý {{so_yeu_cau}} yêu cầu mỗi ngày, giải quyết ngay lần đầu {{ty_le}}.",
      ],
      templates: ["gon-gang", "junior-tinh-gon", "thanh-lich"],
    },
  },

  /* ---------------- HR ---------------- */
  {
    field: "hr",
    slug: "chuyen-vien-tuyen-dung",
    name: "Chuyên viên Tuyển dụng",
    aliases: ["Recruiter", "Talent Acquisition Specialist", "Nhân viên tuyển dụng", "TA Executive"],
    summary:
      "Phối hợp với các bộ phận xác định nhu cầu, đăng tin, tìm nguồn ứng viên, sàng lọc, phỏng vấn và theo dõi đến khi ứng viên nhận việc; xây dựng thương hiệu nhà tuyển dụng.",
    levels: ["intern", "fresher", "junior", "middle", "senior", "lead"],
    keywords: ["tuyển dụng", "recruiter", "talent acquisition", "headhunt", "sourcing", "phỏng vấn", "ats"],
    criteria: {
      summary:
        "Nhà tuyển dụng quan tâm loại vị trí bạn đã tuyển, kênh tìm nguồn, khối lượng và chất lượng tuyển (thời gian tuyển, tỷ lệ giữ chân).",
      keywords: ["tuyển dụng", "recruitment", "sourcing"],
      items: [
        c(
          "Kinh nghiệm tuyển đúng mảng vị trí",
          5,
          "must",
          "Đã tuyển nhóm vị trí tương tự (khối văn phòng, kỹ thuật/IT, sản xuất, bán lẻ...).",
          ["tuyển dụng it", "tuyển dụng khối văn phòng", "mass hiring"],
          "Ghi rõ nhóm vị trí và cấp bậc đã tuyển.",
        ),
        c(
          "Tìm nguồn ứng viên chủ động",
          5,
          "must",
          "Dùng nhiều kênh: trang tuyển dụng, LinkedIn, mạng lưới giới thiệu, cộng đồng chuyên môn.",
          ["sourcing", "linkedin", "headhunt", "referral"],
          "Nêu kênh hiệu quả nhất và cách bạn tiếp cận ứng viên thụ động.",
        ),
        c(
          "Sàng lọc và phỏng vấn",
          4,
          "must",
          "Đọc CV đúng tiêu chí, phỏng vấn sơ bộ, phối hợp quản lý trực tiếp đánh giá.",
          ["phỏng vấn", "screening", "đánh giá ứng viên", "competency"],
          "Mô tả quy trình tuyển bạn phụ trách từ đầu đến cuối.",
        ),
        c(
          "Theo dõi chỉ số tuyển dụng",
          4,
          "must",
          "Thời gian tuyển, chi phí mỗi tuyển dụng, tỷ lệ chuyển đổi qua các vòng, tỷ lệ qua thử việc.",
          ["time to hire", "cost per hire", "báo cáo tuyển dụng"],
          "Ghi số vị trí đã tuyển trong một khoảng thời gian và chỉ số chính.",
        ),
        c(
          "Thương hiệu nhà tuyển dụng",
          3,
          "nice",
          "Viết tin tuyển dụng hấp dẫn, tham gia ngày hội việc làm, nội dung trên mạng xã hội.",
          ["employer branding", "job description", "ngày hội việc làm"],
          "Nêu hoạt động đã tổ chức và kết quả.",
        ),
        c(
          "Dùng hệ thống quản lý tuyển dụng (ATS)",
          3,
          "nice",
          "Quản lý hồ sơ, lịch phỏng vấn và trạng thái ứng viên trên hệ thống.",
          ["ats", "hris", "phần mềm tuyển dụng"],
          "Ghi trong Kỹ năng.",
        ),
        c(
          "Hiểu luật lao động cơ bản",
          2,
          "nice",
          "Nắm quy định về thử việc, hợp đồng lao động khi làm thư mời nhận việc.",
          ["luật lao động", "hợp đồng lao động"],
          "Nêu nếu đã soạn thư mời nhận việc, hợp đồng.",
        ),
      ],
    },
    guideline: {
      summary:
        "Trình bày theo khối lượng và loại vị trí đã tuyển, kênh tìm nguồn và chỉ số. 1 trang với dưới 5 năm kinh nghiệm.",
      pages: 1,
      sections: [
        { key: "summary", required: true },
        { key: "experience", required: true, maxItems: 4 },
        { key: "skills", required: true },
        { key: "certificates" },
        { key: "education" },
        { key: "languages" },
      ],
      tips: [
        "Ghi rõ in-house hay agency/headhunt vì cách làm khác nhau.",
        "Ứng viên mới có thể dùng hoạt động tuyển thành viên câu lạc bộ, tổ chức sự kiện.",
      ],
      pitfalls: ["Chỉ liệt kê các bước quy trình tuyển dụng mà không có khối lượng, kết quả."],
      sampleLines: [
        "Tuyển {{so_vi_tri}} vị trí {{nhom_vi_tri}} trong {{thoi_gian}}, thời gian tuyển trung bình {{so_ngay}}.",
        "Xây dựng nguồn ứng viên {{nhom_vi_tri}} qua {{kenh}}, giúp {{ket_qua}}.",
      ],
      templates: ["gon-gang", "thanh-lich", "junior-trang-trong"],
    },
  },

  /* ---------------- Finance ---------------- */
  {
    field: "finance",
    slug: "ke-toan-tong-hop",
    name: "Kế toán tổng hợp",
    aliases: ["General Accountant", "Kế toán viên tổng hợp", "Chief Accountant Assistant"],
    summary:
      "Hạch toán, kiểm tra chứng từ, đối chiếu sổ sách, lập báo cáo tài chính và báo cáo thuế định kỳ; phối hợp kiểm toán và quản lý công nợ.",
    levels: ["fresher", "junior", "middle", "senior", "lead"],
    keywords: ["kế toán tổng hợp", "báo cáo tài chính", "thuế", "misa", "hạch toán", "quyết toán", "vas", "công nợ"],
    criteria: {
      summary:
        "Nhà tuyển dụng ưu tiên người đã tự lập báo cáo tài chính, quyết toán thuế, thành thạo phần mềm kế toán và cẩn thận, trung thực.",
      keywords: ["kế toán", "thuế", "báo cáo tài chính"],
      items: [
        c(
          "Lập báo cáo tài chính và quyết toán thuế",
          5,
          "must",
          "Tự lập báo cáo tài chính năm, tờ khai thuế GTGT, TNDN, TNCN theo quy định hiện hành.",
          ["báo cáo tài chính", "quyết toán thuế", "thuế gtgt", "thuế tndn", "thuế tncn"],
          "Ghi rõ loại báo cáo, tờ khai đã trực tiếp lập và loại hình doanh nghiệp.",
        ),
        c(
          "Nắm chuẩn mực và chế độ kế toán Việt Nam",
          5,
          "must",
          "Hiểu chuẩn mực kế toán Việt Nam và chế độ kế toán áp dụng cho doanh nghiệp.",
          ["vas", "chuẩn mực kế toán", "thông tư 200", "thông tư 133"],
          "Ghi chế độ kế toán đã áp dụng trong phần kinh nghiệm.",
        ),
        c(
          "Thành thạo phần mềm kế toán và Excel",
          4,
          "must",
          "MISA, Fast, Bravo hoặc ERP; Excel để đối chiếu, tổng hợp số liệu.",
          ["misa", "fast", "bravo", "erp", "excel"],
          "Ghi trong Kỹ năng phần mềm đã dùng thực tế.",
        ),
        c(
          "Kiểm soát chứng từ, đối chiếu công nợ",
          4,
          "must",
          "Kiểm tra tính hợp lệ của hoá đơn, chứng từ; đối chiếu công nợ, ngân hàng, kho.",
          ["chứng từ", "hoá đơn điện tử", "công nợ", "đối chiếu"],
          "Nêu quy mô giao dịch hoặc số đầu mối công nợ phụ trách.",
        ),
        c(
          "Làm việc với kiểm toán, cơ quan thuế",
          3,
          "nice",
          "Chuẩn bị hồ sơ, giải trình số liệu khi kiểm toán hoặc thanh tra, kiểm tra thuế.",
          ["kiểm toán", "thanh tra thuế", "giải trình"],
          "Nêu các đợt đã tham gia và vai trò.",
        ),
        c(
          "Chứng chỉ chuyên môn",
          3,
          "nice",
          "Chứng chỉ kế toán trưởng, ACCA, CPA là lợi thế khi lên vị trí cao hơn.",
          ["acca", "cpa", "kế toán trưởng"],
          "Ghi vào mục Chứng chỉ, nêu tiến độ nếu đang học.",
        ),
        c(
          "Kế toán quản trị",
          2,
          "nice",
          "Lập báo cáo quản trị, phân tích chi phí, hỗ trợ lập ngân sách.",
          ["kế toán quản trị", "ngân sách", "phân tích chi phí"],
          "Nêu báo cáo quản trị đã làm và người sử dụng.",
        ),
        REDFLAG_TYPO,
      ],
    },
    guideline: {
      summary: "CV trang trọng, rõ ràng. Nêu loại hình doanh nghiệp, phần hành phụ trách và báo cáo đã tự lập.",
      pages: 1,
      sections: [
        { key: "summary", required: true },
        {
          key: "experience",
          required: true,
          maxItems: 4,
          tips: "Mỗi công ty: loại hình, quy mô, phần hành phụ trách.",
        },
        { key: "skills", required: true },
        { key: "certificates", required: true },
        { key: "education", required: true },
      ],
      tips: [
        "Ghi rõ loại hình doanh nghiệp (thương mại, sản xuất, dịch vụ) vì nghiệp vụ khác nhau.",
        "Liệt kê phần mềm kế toán đã dùng thực tế.",
      ],
      pitfalls: [
        "Thiết kế CV quá màu mè với ngành cần sự chỉn chu.",
        "Không nêu rõ đã tự lập hay chỉ hỗ trợ lập báo cáo.",
      ],
      sampleLines: [
        "Lập báo cáo tài chính và quyết toán thuế {{ky}} cho doanh nghiệp {{loai_hinh}}.",
        "Phụ trách phần hành {{phan_hanh}}, đối chiếu {{so_doi_tuong}} đầu mối công nợ mỗi tháng.",
        "Phối hợp {{don_vi_kiem_toan}} hoàn thành kiểm toán năm {{nam_tai_chinh}}.",
      ],
      templates: ["co-dien", "gon-gang", "junior-trang-trong"],
    },
  },

  /* ---------------- E-commerce ---------------- */
  {
    field: "ecommerce",
    slug: "nhan-vien-van-hanh-san-tmdt",
    name: "Nhân viên Vận hành sàn TMĐT",
    aliases: [
      "E-commerce Executive",
      "Nhân viên vận hành Shopee",
      "Ecommerce Operation",
      "Nhân viên quản lý gian hàng",
    ],
    summary:
      "Quản lý gian hàng trên các sàn thương mại điện tử (đăng sản phẩm, giá, tồn kho, khuyến mãi), theo dõi đơn hàng, chỉ số vận hành và phối hợp chạy chương trình của sàn.",
    levels: ["intern", "fresher", "junior", "middle", "senior"],
    keywords: [
      "thương mại điện tử",
      "shopee",
      "lazada",
      "tiktok shop",
      "tiki",
      "vận hành sàn",
      "ecommerce",
      "gian hàng",
    ],
    criteria: {
      summary:
        "Nhà tuyển dụng cần người đã trực tiếp vận hành gian hàng, hiểu quy định từng sàn và tối ưu được doanh số, chỉ số vận hành.",
      keywords: ["ecommerce", "sàn", "gian hàng", "vận hành"],
      items: [
        c(
          "Kinh nghiệm vận hành gian hàng trên sàn",
          5,
          "must",
          "Trực tiếp quản lý gian hàng trên Shopee, Lazada, TikTok Shop, Tiki: sản phẩm, giá, tồn kho, đơn hàng.",
          ["shopee", "lazada", "tiktok shop", "tiki", "seller center"],
          "Ghi sàn, ngành hàng, quy mô gian hàng (số mã sản phẩm, lượng đơn) nếu được phép.",
        ),
        c(
          "Triển khai chương trình khuyến mãi của sàn",
          4,
          "must",
          "Đăng ký và chuẩn bị cho các ngày hội mua sắm, flash sale, mã giảm giá, combo.",
          ["campaign sàn", "flash sale", "voucher", "mega sale"],
          "Mô tả một đợt khuyến mãi lớn đã chuẩn bị và kết quả.",
        ),
        c(
          "Theo dõi chỉ số và báo cáo",
          4,
          "must",
          "Đọc báo cáo của sàn: lượt xem, tỷ lệ chuyển đổi, đánh giá, tỷ lệ huỷ/giao trễ.",
          ["báo cáo sàn", "conversion", "excel", "chỉ số vận hành"],
          "Nêu chỉ số đã cải thiện và cách làm.",
        ),
        c(
          "Tối ưu trang sản phẩm",
          3,
          "must",
          "Tối ưu tiêu đề, hình ảnh, mô tả, từ khoá tìm kiếm trên sàn.",
          ["seo sàn", "listing", "tối ưu sản phẩm"],
          "Nêu cách tối ưu và thay đổi ghi nhận được.",
        ),
        c(
          "Quảng cáo nội sàn",
          3,
          "nice",
          "Chạy quảng cáo tìm kiếm/khám phá trong sàn, quản lý ngân sách theo hiệu quả.",
          ["shopee ads", "quảng cáo sàn", "roas"],
          "Ghi nền tảng và cách đo hiệu quả.",
        ),
        c(
          "Phối hợp kho, giao vận, chăm sóc khách",
          3,
          "nice",
          "Xử lý đơn lỗi, hoàn trả, đánh giá xấu; phối hợp kho để đảm bảo giao đúng hạn.",
          ["fulfillment", "hoàn trả", "đánh giá"],
          "Nêu quy trình đã chuẩn hoá nếu có.",
        ),
        c(
          "Livestream bán hàng",
          2,
          "nice",
          "Lên kịch bản, phối hợp hoặc trực tiếp livestream trên sàn/mạng xã hội.",
          ["livestream", "tiktok live"],
          "Nêu vai trò trong các buổi livestream.",
        ),
      ],
    },
    guideline: {
      summary: "Nêu rõ sàn, ngành hàng và kết quả vận hành. 1 trang là đủ.",
      pages: 1,
      sections: [
        { key: "summary", required: true },
        { key: "experience", required: true, maxItems: 4 },
        { key: "skills", required: true, tips: "Sàn đã vận hành, công cụ báo cáo, quảng cáo nội sàn." },
        { key: "projects", label: "Chương trình tiêu biểu" },
        { key: "education" },
      ],
      tips: [
        "Ghi rõ bạn vận hành gian hàng chính hãng hay gian hàng thường - yêu cầu khác nhau.",
        "Ứng viên mới có thể nêu gian hàng tự kinh doanh nhỏ nếu có.",
      ],
      pitfalls: ['Chỉ ghi "đăng sản phẩm lên Shopee".', "Không nêu ngành hàng đã làm."],
      sampleLines: [
        "Vận hành gian hàng {{ten_san}} ngành {{nganh_hang}} với {{so_ma_san_pham}} mã sản phẩm.",
        "Chuẩn bị chương trình {{ten_chuong_trinh}}, đạt {{ket_qua}} so với ngày thường.",
        "Cải thiện {{chi_so_van_hanh}} từ {{gia_tri_truoc}} lên {{gia_tri_sau}} bằng {{giai_phap}}.",
      ],
      templates: ["marketing-kinh-doanh", "gon-gang", "junior-dai-mau"],
    },
  },

  /* ---------------- Automation ---------------- */
  {
    field: "automation",
    slug: "chuyen-vien-tu-dong-hoa-quy-trinh",
    name: "Chuyên viên Tự động hoá quy trình",
    aliases: [
      "Automation Specialist",
      "Workflow Automation Specialist",
      "No-code Automation Developer",
      "RPA Developer",
    ],
    summary:
      "Phân tích quy trình làm việc thủ công, thiết kế và vận hành luồng tự động bằng công cụ no-code/low-code hoặc script, tích hợp các hệ thống qua API.",
    levels: ["fresher", "junior", "middle", "senior"],
    keywords: ["automation", "tự động hoá", "n8n", "zapier", "make", "workflow", "api", "rpa", "low-code"],
    criteria: {
      summary:
        "Nhà tuyển dụng muốn thấy các luồng tự động đã chạy thật: quy trình gì, công cụ gì, tiết kiệm được gì và độ ổn định.",
      keywords: ["automation", "workflow", "tích hợp"],
      items: [
        c(
          "Xây luồng tự động bằng công cụ no-code/low-code",
          5,
          "must",
          "Thành thạo ít nhất một công cụ như n8n, Make, Zapier, Power Automate.",
          ["n8n", "make", "zapier", "power automate"],
          "Nêu luồng tiêu biểu: hệ thống kết nối, số bước, tần suất chạy.",
        ),
        c(
          "Tích hợp qua API và webhook",
          5,
          "must",
          "Đọc tài liệu API, xác thực, xử lý dữ liệu JSON, nhận/gửi webhook.",
          ["api", "webhook", "json", "rest", "oauth"],
          "Liệt kê hệ thống đã tích hợp (CRM, Google Workspace, sàn TMĐT...).",
        ),
        c(
          "Phân tích và chuẩn hoá quy trình",
          4,
          "must",
          "Làm việc với người dùng để vẽ lại quy trình, tìm điểm có thể tự động hoá.",
          ["process mapping", "quy trình", "bpmn"],
          "Mô tả quy trình trước và sau khi tự động hoá.",
        ),
        c(
          "Xử lý lỗi và giám sát",
          4,
          "must",
          "Thiết kế xử lý lỗi, thử lại, cảnh báo; ghi nhật ký để luồng chạy ổn định.",
          ["error handling", "monitoring", "logging"],
          "Nêu cách bạn đảm bảo luồng không mất dữ liệu khi lỗi.",
        ),
        c(
          "Lập trình script cơ bản",
          3,
          "nice",
          "Viết JavaScript/Python cho bước xử lý dữ liệu phức tạp; dùng Google Apps Script.",
          ["javascript", "python", "apps script"],
          "Ghi trong Kỹ năng và nêu tình huống cần dùng.",
        ),
        c(
          "Tích hợp AI vào quy trình",
          3,
          "nice",
          "Dùng mô hình ngôn ngữ cho phân loại, tóm tắt, trích xuất trong luồng tự động.",
          ["ai", "llm", "openai", "chatbot"],
          "Nêu ứng dụng cụ thể và cách kiểm soát chất lượng đầu ra.",
        ),
        c(
          "Ý thức bảo mật dữ liệu",
          3,
          "must",
          "Quản lý khoá API, phân quyền, không đưa dữ liệu nhạy cảm qua dịch vụ không được phép.",
          ["bảo mật", "api key", "phân quyền"],
          "Nêu nguyên tắc bảo mật đã áp dụng.",
        ),
      ],
    },
    guideline: {
      summary:
        "Trình bày theo luồng tự động đã xây: vấn đề, giải pháp, công cụ, kết quả. Có thể kèm sơ đồ trong portfolio.",
      pages: 1,
      sections: [
        { key: "summary", required: true },
        { key: "projects", label: "Luồng tự động tiêu biểu", required: true, maxItems: 5 },
        { key: "experience", required: true, maxItems: 4 },
        { key: "skills", required: true },
        { key: "certificates" },
        { key: "education" },
      ],
      tips: [
        "Định lượng thời gian tiết kiệm hoặc lỗi giảm được nếu đo được.",
        "Không chụp màn hình luồng có chứa dữ liệu thật của khách hàng.",
      ],
      pitfalls: [
        "Liệt kê tên công cụ mà không có luồng nào chạy thật.",
        "Đưa khoá API hoặc thông tin nội bộ vào portfolio.",
      ],
      sampleLines: [
        "Tự động hoá quy trình {{ten_quy_trinh}} bằng {{cong_cu}}, tiết kiệm {{thoi_gian_tiet_kiem}} mỗi tuần.",
        "Tích hợp {{he_thong_a}} với {{he_thong_b}} qua {{phuong_thuc}}, đồng bộ {{loai_du_lieu}}.",
      ],
      templates: ["ky-su-phan-mem", "gon-gang", "junior-tinh-gon"],
    },
  },
];

/* ---------------- Bố cục mặc định cho thực tập/fresher theo ngành ---------------- */

type FieldDefault = { field: string; label: string; projectsTip: string; extraTips: string[]; templates: string[] };

const FRESHER_DEFAULTS: FieldDefault[] = [
  {
    field: "it",
    label: "IT - Phần mềm",
    projectsTip: "Dự án cá nhân, đồ án môn học có link kho mã; nêu công nghệ và phần bạn làm.",
    extraTips: ["Đặt link GitHub ở phần liên hệ, kho mã có README rõ ràng."],
    templates: ["sinh-vien", "intern-tinh-gon", "ky-su-phan-mem"],
  },
  {
    field: "data",
    label: "Dữ liệu - Phân tích",
    projectsTip: "Phân tích với dữ liệu công khai: câu hỏi, công cụ, kết luận, link notebook/dashboard.",
    extraTips: ["Ưu tiên 2-3 dự án hoàn chỉnh hơn nhiều dự án dang dở."],
    templates: ["sinh-vien", "intern-tinh-gon", "intern-trang-trong"],
  },
  {
    field: "design",
    label: "Thiết kế",
    projectsTip: "Sản phẩm thiết kế tiêu biểu kèm link portfolio, nêu rõ bài tập hay dự án thật.",
    extraTips: ["Link portfolio là bắt buộc, đặt ngay dưới tên."],
    templates: ["sang-tao", "intern-cot-trai", "intern-the-mem"],
  },
  {
    field: "digital-marketing",
    label: "Digital Marketing",
    projectsTip: "Chiến dịch cho câu lạc bộ, dự án môn học hoặc trang cá nhân: mục tiêu, kênh, kết quả.",
    extraTips: ["Chứng chỉ của nền tảng quảng cáo giúp bù cho kinh nghiệm còn ít."],
    templates: ["sinh-vien", "intern-dai-mau", "marketing-kinh-doanh"],
  },
  {
    field: "marketing",
    label: "Marketing",
    projectsTip: "Cuộc thi marketing, dự án môn học, sự kiện câu lạc bộ: vai trò và kết quả.",
    extraTips: ["Nêu giải thưởng cuộc thi chuyên ngành nếu có."],
    templates: ["sinh-vien", "intern-dai-mau", "intern-tinh-gon"],
  },
  {
    field: "content",
    label: "Content - Sáng tạo nội dung",
    projectsTip: "Bài viết đã đăng (báo sinh viên, blog, fanpage) kèm link.",
    extraTips: ["CV phải sạch lỗi chính tả - đây là bài kiểm tra đầu tiên."],
    templates: ["sinh-vien", "intern-the-mem", "toi-gian"],
  },
  {
    field: "sales",
    label: "Kinh doanh - Bán hàng",
    projectsTip: "Kinh nghiệm bán hàng bán thời gian, kinh doanh nhỏ, gây quỹ: kết quả cụ thể.",
    extraTips: ["Mọi trải nghiệm giao tiếp với khách hàng đều có giá trị, kể cả việc làm thêm."],
    templates: ["sinh-vien", "intern-tinh-gon", "intern-trang-trong"],
  },
  {
    field: "finance",
    label: "Tài chính - Kế toán",
    projectsTip: "Đồ án, bài tập lớn về phân tích báo cáo tài chính, thực tập kế toán.",
    extraTips: ["Ghi điểm trung bình nếu khá trở lên; nêu tiến độ chứng chỉ đang học."],
    templates: ["sinh-vien", "intern-trang-trong", "co-dien"],
  },
  {
    field: "hr",
    label: "Nhân sự",
    projectsTip: "Hoạt động tuyển thành viên, tổ chức sự kiện, đào tạo nội bộ ở câu lạc bộ.",
    extraTips: ["Nêu vai trò tổ chức và quy mô hoạt động."],
    templates: ["sinh-vien", "intern-tinh-gon", "thanh-lich"],
  },
  {
    field: "ecommerce",
    label: "Thương mại điện tử",
    projectsTip: "Gian hàng tự kinh doanh, dự án môn học về thương mại điện tử: sàn, ngành hàng, kết quả.",
    extraTips: ["Nêu sàn đã dùng và việc bạn trực tiếp làm."],
    templates: ["sinh-vien", "intern-dai-mau", "intern-tinh-gon"],
  },
];

function fresherGuideline(d: FieldDefault) {
  return {
    title: `Bố cục CV thực tập sinh / fresher ngành ${d.label}`,
    summary:
      "Chưa có nhiều kinh nghiệm: đưa học vấn, dự án và hoạt động lên trước, chứng minh kỹ năng bằng sản phẩm cụ thể. Giữ 1 trang.",
    pages: 1,
    sections: [
      {
        key: "summary",
        required: true,
        tips: "2-3 câu: chuyên ngành, mục tiêu nghề nghiệp, kỹ năng nổi bật liên quan tới vị trí.",
      },
      {
        key: "education",
        required: true,
        tips: "Trường, chuyên ngành, thời gian; điểm trung bình nếu khá trở lên; môn học liên quan.",
      },
      { key: "projects", required: true, maxItems: 4, tips: d.projectsTip },
      {
        key: "experience",
        label: "Kinh nghiệm thực tập",
        maxItems: 3,
        tips: "Thực tập, việc làm thêm liên quan; nêu việc đã làm và học được gì.",
      },
      {
        key: "activities",
        maxItems: 3,
        tips: "Câu lạc bộ, tình nguyện, cuộc thi - chọn hoạt động thể hiện kỹ năng liên quan.",
      },
      { key: "skills", required: true },
      { key: "certificates" },
      { key: "languages" },
    ] as S[],
    tips: [
      "Mỗi dự án, hoạt động nên có kết quả hoặc sản phẩm cụ thể.",
      "Điều chỉnh phần tóm tắt theo từng vị trí ứng tuyển.",
      ...d.extraTips,
    ],
    pitfalls: [
      'Kê khai kỹ năng mềm chung chung ("năng động, chăm chỉ") mà không có ví dụ.',
      "CV dài 2 trang với nội dung không liên quan tới vị trí.",
      "Ảnh đại diện không phù hợp môi trường công sở (nếu có dùng ảnh).",
    ],
    sampleLines: [
      "Thực hiện {{ten_du_an}} trong môn {{ten_mon_hoc}}, phụ trách {{phan_viec}}, đạt {{ket_qua}}.",
      "Tham gia {{ten_hoat_dong}} với vai trò {{vai_tro}}, đóng góp {{dong_gop}}.",
      "Thực tập tại {{bo_phan}}, hỗ trợ {{cong_viec}} và học được {{ky_nang}}.",
    ],
    templates: d.templates,
  };
}

/* ---------------- Chạy seed ---------------- */

function sections(list: S[]) {
  return list.map((s) => ({ label: "", required: false, tips: "", maxItems: 0, ...s }));
}

export async function seedKnowledge(db: PrismaClient) {
  const [fields, templates] = await Promise.all([
    db.fieldCategory.findMany({ select: { id: true, slug: true } }),
    db.cvTemplate.findMany({ select: { slug: true } }),
  ]);
  const fieldId = new Map(fields.map((f) => [f.slug, f.id]));
  const templateSlugs = new Set(templates.map((t) => t.slug));
  const knownTemplates = (list: string[]) => list.filter((s) => templateSlugs.has(s));
  const created = { roles: 0, criteria: 0, guidelines: 0 };

  for (const r of ROLES) {
    const fid = fieldId.get(r.field);
    if (!fid) {
      console.warn(`Tri thức: bỏ qua "${r.name}" - chưa có ngành ${r.field}`);
      continue;
    }
    const role = roleDataSchema.parse({ ...r, fieldId: fid });
    const existed = await db.jobRole.findUnique({ where: { slug: r.slug }, select: { id: true } });
    const row = await db.jobRole.upsert({
      where: { slug: r.slug },
      create: {
        fieldId: fid,
        name: role.name,
        slug: r.slug,
        aliases: role.aliases,
        summary: role.summary ?? null,
        levels: role.levels,
        keywords: role.keywords,
        status: "DRAFT",
        updatedBy: SEED_ACTOR,
      },
      update: {},
      select: { id: true },
    });
    if (!existed) created.roles++;

    // Bộ tiêu chí khởi tạo: ngành + vị trí, không gắn công ty, Toàn quốc (provinceId = null), mọi cấp bậc.
    const hasCriteria = await db.hiringCriteria.findFirst({
      where: { roleId: row.id, companyId: null, provinceId: null, seniority: null },
      select: { id: true },
    });
    if (!hasCriteria) {
      const d = criteriaDataSchema.parse({
        fieldId: fid,
        roleId: row.id,
        companyId: null,
        provinceId: null,
        seniority: null,
        title: `Tiêu chí tuyển ${r.name}`,
        summary: r.criteria.summary,
        items: r.criteria.items,
        keywords: r.criteria.keywords,
      });
      await db.hiringCriteria.create({
        data: {
          scope: criteriaScopeOf(d),
          fieldId: fid,
          roleId: row.id,
          provinceId: null,
          seniority: null,
          title: d.title,
          summary: d.summary ?? null,
          items: d.items as Prisma.InputJsonValue,
          keywords: d.keywords,
          status: "DRAFT",
          updatedBy: SEED_ACTOR,
        },
      });
      created.criteria++;
    }

    const hasGuideline = await db.cvGuideline.findFirst({
      where: { roleId: row.id, seniority: null },
      select: { id: true },
    });
    if (!hasGuideline) {
      const g = guidelineDataSchema.parse({
        fieldId: fid,
        roleId: row.id,
        seniority: null,
        title: `Bố cục CV ${r.name}`,
        summary: r.guideline.summary,
        pages: r.guideline.pages,
        sections: sections(r.guideline.sections),
        tips: r.guideline.tips,
        pitfalls: r.guideline.pitfalls,
        sampleLines: r.guideline.sampleLines,
        templateSlugs: knownTemplates(r.guideline.templates),
      });
      await db.cvGuideline.create({ data: guidelineRow(g, fid, row.id) });
      created.guidelines++;
    }
  }

  for (const d of FRESHER_DEFAULTS) {
    const fid = fieldId.get(d.field);
    if (!fid) continue;
    const exists = await db.cvGuideline.findFirst({
      where: { fieldId: fid, roleId: null, seniority: "fresher" },
      select: { id: true },
    });
    if (exists) continue;
    const base = fresherGuideline(d);
    const g = guidelineDataSchema.parse({
      ...base,
      fieldId: fid,
      roleId: null,
      seniority: "fresher",
      sections: sections(base.sections),
      templateSlugs: knownTemplates(base.templates),
    });
    await db.cvGuideline.create({ data: guidelineRow(g, fid, null) });
    created.guidelines++;
  }

  if (created.roles || created.criteria || created.guidelines)
    console.log(
      `Tri thức (bản nháp): +${created.roles} vị trí, +${created.criteria} bộ tiêu chí, +${created.guidelines} bố cục CV`,
    );
}

function guidelineRow(
  g: ReturnType<typeof guidelineDataSchema.parse>,
  fieldId: string,
  roleId: string | null,
): Prisma.CvGuidelineUncheckedCreateInput {
  return {
    fieldId,
    roleId,
    seniority: g.seniority ?? null,
    title: g.title,
    summary: g.summary ?? null,
    pages: g.pages,
    sections: g.sections as Prisma.InputJsonValue,
    tips: g.tips,
    pitfalls: g.pitfalls,
    sampleLines: g.sampleLines,
    templateSlugs: g.templateSlugs,
    status: "DRAFT",
    updatedBy: SEED_ACTOR,
  };
}
