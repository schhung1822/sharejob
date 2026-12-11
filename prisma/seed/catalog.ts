import type { PrismaClient } from "@prisma/client";

export const FIELDS: Array<{ name: string; slug: string; keywords: string[] }> = [
  { name: "Marketing", slug: "marketing", keywords: ["marketing", "thương hiệu", "brand", "truyền thông"] },
  {
    name: "Digital Marketing",
    slug: "digital-marketing",
    keywords: ["digital", "ads", "seo", "sem", "social", "performance"],
  },
  {
    name: "Automation",
    slug: "automation",
    keywords: ["automation", "tự động hoá", "zapier", "n8n", "make", "workflow"],
  },
  { name: "AI Agent", slug: "ai-agent", keywords: ["ai", "agent", "llm", "prompt", "rag", "chatbot"] },
  { name: "IT - Phần mềm", slug: "it", keywords: ["lập trình", "developer", "software", "backend", "frontend"] },
  { name: "Dữ liệu - Phân tích", slug: "data", keywords: ["data", "phân tích", "sql", "bi", "analytics"] },
  {
    name: "Content - Sáng tạo nội dung",
    slug: "content",
    keywords: ["content", "copywriting", "biên tập", "nội dung"],
  },
  { name: "Thiết kế", slug: "design", keywords: ["thiết kế", "design", "ui", "ux", "graphic"] },
  { name: "Kinh doanh - Bán hàng", slug: "sales", keywords: ["sales", "kinh doanh", "bán hàng", "b2b"] },
  { name: "Chăm sóc khách hàng", slug: "customer-service", keywords: ["cskh", "customer", "support", "chăm sóc"] },
  { name: "Nhân sự", slug: "hr", keywords: ["nhân sự", "hr", "tuyển dụng", "c&b"] },
  { name: "Tài chính - Kế toán", slug: "finance", keywords: ["kế toán", "tài chính", "finance", "accounting"] },
  { name: "Vận hành - Hành chính", slug: "operations", keywords: ["vận hành", "operations", "hành chính", "admin"] },
  { name: "Thương mại điện tử", slug: "ecommerce", keywords: ["ecommerce", "shopee", "tiktok shop", "lazada", "sàn"] },
  { name: "Giáo dục - Đào tạo", slug: "education", keywords: ["giáo dục", "đào tạo", "training", "giảng dạy"] },
  {
    name: "Kỹ thuật - Sản xuất",
    slug: "engineering",
    keywords: ["cơ khí", "điện tử", "cơ điện tử", "bán dẫn", "sản xuất", "fpga"],
  },
];

export const SCHOOLS: Array<{ name: string; shortName?: string; city: string }> = [
  { name: "Đại học Bách khoa Hà Nội", shortName: "HUST", city: "Hà Nội" },
  { name: "Đại học Kinh tế Quốc dân", shortName: "NEU", city: "Hà Nội" },
  { name: "Đại học Ngoại thương", shortName: "FTU", city: "Hà Nội" },
  { name: "Học viện Tài chính", shortName: "AOF", city: "Hà Nội" },
  { name: "Học viện Ngân hàng", shortName: "BA", city: "Hà Nội" },
  { name: "Học viện Báo chí và Tuyên truyền", shortName: "AJC", city: "Hà Nội" },
  { name: "Học viện Công nghệ Bưu chính Viễn thông", shortName: "PTIT", city: "Hà Nội" },
  { name: "Đại học Thương mại", shortName: "TMU", city: "Hà Nội" },
  { name: "Đại học Quốc gia Hà Nội - Trường Đại học Công nghệ", shortName: "UET", city: "Hà Nội" },
  { name: "Đại học Quốc gia Hà Nội - Trường Đại học Kinh tế", shortName: "UEB", city: "Hà Nội" },
  { name: "Đại học Quốc gia Hà Nội - Trường Đại học Khoa học Xã hội và Nhân văn", shortName: "USSH", city: "Hà Nội" },
  { name: "Đại học Quốc gia Hà Nội - Trường Đại học Ngoại ngữ", shortName: "ULIS", city: "Hà Nội" },
  { name: "Đại học Quốc gia Hà Nội - Trường Đại học Khoa học Tự nhiên", shortName: "HUS", city: "Hà Nội" },
  { name: "Đại học Hà Nội", shortName: "HANU", city: "Hà Nội" },
  { name: "Đại học FPT", shortName: "FPTU", city: "Hà Nội" },
  { name: "Đại học RMIT Việt Nam", shortName: "RMIT", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Kinh tế TP. Hồ Chí Minh", shortName: "UEH", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Bách khoa - ĐHQG TP. Hồ Chí Minh", shortName: "HCMUT", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Khoa học Tự nhiên - ĐHQG TP. Hồ Chí Minh", shortName: "HCMUS", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Công nghệ Thông tin - ĐHQG TP. Hồ Chí Minh", shortName: "UIT", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Kinh tế - Luật - ĐHQG TP. Hồ Chí Minh", shortName: "UEL", city: "TP. Hồ Chí Minh" },
  {
    name: "Đại học Khoa học Xã hội và Nhân văn - ĐHQG TP. Hồ Chí Minh",
    shortName: "USSH-HCM",
    city: "TP. Hồ Chí Minh",
  },
  { name: "Đại học Quốc tế - ĐHQG TP. Hồ Chí Minh", shortName: "IU", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Ngân hàng TP. Hồ Chí Minh", shortName: "HUB", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Tài chính - Marketing", shortName: "UFM", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Tôn Đức Thắng", shortName: "TDTU", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Sư phạm Kỹ thuật TP. Hồ Chí Minh", shortName: "HCMUTE", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Văn Lang", shortName: "VLU", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Hoa Sen", shortName: "HSU", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Mở TP. Hồ Chí Minh", shortName: "OU", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Công nghiệp TP. Hồ Chí Minh", shortName: "IUH", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Fulbright Việt Nam", shortName: "FUV", city: "TP. Hồ Chí Minh" },
  { name: "Đại học Bách khoa - Đại học Đà Nẵng", shortName: "DUT", city: "Đà Nẵng" },
  { name: "Đại học Kinh tế - Đại học Đà Nẵng", shortName: "DUE", city: "Đà Nẵng" },
  { name: "Đại học Duy Tân", shortName: "DTU", city: "Đà Nẵng" },
  { name: "Đại học Cần Thơ", shortName: "CTU", city: "Cần Thơ" },
  { name: "Đại học Huế", shortName: "HUE", city: "Huế" },
  { name: "Đại học Vinh", shortName: "VinhUni", city: "Nghệ An" },
  { name: "Đại học Thái Nguyên", shortName: "TNU", city: "Thái Nguyên" },
  { name: "Đại học VinUni", shortName: "VinUni", city: "Hà Nội" },
  { name: "Đại học Phenikaa", shortName: "PKA", city: "Hà Nội" },
  { name: "Đại học Thủy lợi", shortName: "TLU", city: "Hà Nội" },
  { name: "Đại học Giao thông Vận tải", shortName: "UTC", city: "Hà Nội" },
  { name: "Đại học Xây dựng Hà Nội", shortName: "HUCE", city: "Hà Nội" },
  { name: "Đại học Mở Hà Nội", shortName: "HOU", city: "Hà Nội" },
  { name: "Đại học Lao động - Xã hội", shortName: "ULSA", city: "Hà Nội" },
  { name: "Đại học Luật Hà Nội", shortName: "HLU", city: "Hà Nội" },
  { name: "Đại học Luật TP. Hồ Chí Minh", shortName: "ULAW", city: "TP. Hồ Chí Minh" },
  { name: "Cao đẳng FPT Polytechnic", shortName: "FPoly", city: "Toàn quốc" },
];

export const SKILLS: Array<{ name: string; field?: string }> = [
  { name: "Facebook Ads", field: "digital-marketing" },
  { name: "Google Ads", field: "digital-marketing" },
  { name: "TikTok Ads", field: "digital-marketing" },
  { name: "SEO", field: "digital-marketing" },
  { name: "Google Analytics 4", field: "digital-marketing" },
  { name: "Looker Studio", field: "data" },
  { name: "Content Marketing", field: "content" },
  { name: "Copywriting", field: "content" },
  { name: "Email Marketing", field: "marketing" },
  { name: "CRM", field: "marketing" },
  { name: "n8n", field: "automation" },
  { name: "Zapier", field: "automation" },
  { name: "Make (Integromat)", field: "automation" },
  { name: "Prompt Engineering", field: "ai-agent" },
  { name: "LangChain", field: "ai-agent" },
  { name: "RAG", field: "ai-agent" },
  { name: "Python", field: "it" },
  { name: "JavaScript", field: "it" },
  { name: "TypeScript", field: "it" },
  { name: "SQL", field: "data" },
  { name: "Excel", field: "data" },
  { name: "Power BI", field: "data" },
  { name: "Figma", field: "design" },
  { name: "Photoshop", field: "design" },
  { name: "Canva", field: "design" },
  { name: "Tiếng Anh", field: undefined },
];

export async function seedCatalog(db: PrismaClient) {
  for (const [i, f] of FIELDS.entries()) {
    await db.fieldCategory.upsert({
      where: { slug: f.slug },
      create: { ...f, order: i, status: "ACTIVE" },
      update: {},
    });
  }
  const schoolCount = await db.school.count();
  if (schoolCount === 0)
    await db.school.createMany({ data: SCHOOLS.map((s) => ({ ...s, status: "ACTIVE" as const })) });
  const fields = await db.fieldCategory.findMany();
  for (const s of SKILLS) {
    await db.skillCatalog.upsert({
      where: { name: s.name },
      create: { name: s.name, fieldId: fields.find((f) => f.slug === s.field)?.id ?? null },
      update: {},
    });
  }
}
