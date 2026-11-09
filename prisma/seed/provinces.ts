import type { PrismaClient, Region } from "@prisma/client";

/**
 * 34 tỉnh/thành phố sau sắp xếp đơn vị hành chính (hiệu lực 01/07/2025) + "Làm việc từ xa".
 * "Toàn quốc" không phải bản ghi: là giá trị rỗng (provinceId = null).
 * aliases: tên tỉnh cũ đã sáp nhập + cách viết tắt phổ biến - để nhận diện khu vực người dùng nói qua MCP / JD.
 * Admin sửa trong Admin › Danh mục › Tỉnh/thành. Seed chỉ chạy khi bảng Province còn trống (không tạo lại tỉnh admin đã xoá, không ghi đè chỉnh sửa).
 */
export const PROVINCES: Array<{ slug: string; name: string; region: Region | null; aliases: string[]; isRemote?: boolean }> = [
  // Thành phố trực thuộc trung ương
  { slug: "ha-noi", name: "Hà Nội", region: "NORTH", aliases: ["HN", "Hanoi", "Thủ đô"] },
  {
    slug: "ho-chi-minh",
    name: "TP. Hồ Chí Minh",
    region: "SOUTH",
    aliases: ["HCM", "TPHCM", "TP HCM", "Hồ Chí Minh", "Sài Gòn", "Saigon", "Bình Dương", "Bà Rịa - Vũng Tàu", "Vũng Tàu"],
  },
  { slug: "hai-phong", name: "Hải Phòng", region: "NORTH", aliases: ["HP", "Hải Dương"] },
  { slug: "da-nang", name: "Đà Nẵng", region: "CENTRAL", aliases: ["ĐN", "Danang", "Quảng Nam"] },
  { slug: "hue", name: "Huế", region: "CENTRAL", aliases: ["Thừa Thiên Huế", "TT Huế"] },
  { slug: "can-tho", name: "Cần Thơ", region: "SOUTH", aliases: ["Hậu Giang", "Sóc Trăng"] },
  // Tỉnh - miền Bắc
  { slug: "tuyen-quang", name: "Tuyên Quang", region: "NORTH", aliases: ["Hà Giang"] },
  { slug: "cao-bang", name: "Cao Bằng", region: "NORTH", aliases: [] },
  { slug: "lai-chau", name: "Lai Châu", region: "NORTH", aliases: [] },
  { slug: "lao-cai", name: "Lào Cai", region: "NORTH", aliases: ["Yên Bái"] },
  { slug: "thai-nguyen", name: "Thái Nguyên", region: "NORTH", aliases: ["Bắc Kạn"] },
  { slug: "dien-bien", name: "Điện Biên", region: "NORTH", aliases: [] },
  { slug: "lang-son", name: "Lạng Sơn", region: "NORTH", aliases: [] },
  { slug: "son-la", name: "Sơn La", region: "NORTH", aliases: [] },
  { slug: "phu-tho", name: "Phú Thọ", region: "NORTH", aliases: ["Vĩnh Phúc", "Hòa Bình"] },
  { slug: "bac-ninh", name: "Bắc Ninh", region: "NORTH", aliases: ["Bắc Giang"] },
  { slug: "quang-ninh", name: "Quảng Ninh", region: "NORTH", aliases: ["Hạ Long"] },
  { slug: "hung-yen", name: "Hưng Yên", region: "NORTH", aliases: ["Thái Bình"] },
  { slug: "ninh-binh", name: "Ninh Bình", region: "NORTH", aliases: ["Hà Nam", "Nam Định"] },
  // Tỉnh - miền Trung & Tây Nguyên
  { slug: "thanh-hoa", name: "Thanh Hóa", region: "CENTRAL", aliases: [] },
  { slug: "nghe-an", name: "Nghệ An", region: "CENTRAL", aliases: ["Vinh"] },
  { slug: "ha-tinh", name: "Hà Tĩnh", region: "CENTRAL", aliases: [] },
  { slug: "quang-tri", name: "Quảng Trị", region: "CENTRAL", aliases: ["Quảng Bình"] },
  { slug: "quang-ngai", name: "Quảng Ngãi", region: "CENTRAL", aliases: ["Kon Tum"] },
  { slug: "gia-lai", name: "Gia Lai", region: "CENTRAL", aliases: ["Bình Định", "Quy Nhơn"] },
  { slug: "khanh-hoa", name: "Khánh Hòa", region: "CENTRAL", aliases: ["Ninh Thuận", "Nha Trang"] },
  { slug: "lam-dong", name: "Lâm Đồng", region: "CENTRAL", aliases: ["Đắk Nông", "Bình Thuận", "Đà Lạt"] },
  { slug: "dak-lak", name: "Đắk Lắk", region: "CENTRAL", aliases: ["Phú Yên", "Buôn Ma Thuột"] },
  // Tỉnh - miền Nam
  { slug: "dong-nai", name: "Đồng Nai", region: "SOUTH", aliases: ["Bình Phước", "Biên Hòa"] },
  { slug: "tay-ninh", name: "Tây Ninh", region: "SOUTH", aliases: ["Long An"] },
  { slug: "vinh-long", name: "Vĩnh Long", region: "SOUTH", aliases: ["Bến Tre", "Trà Vinh"] },
  { slug: "dong-thap", name: "Đồng Tháp", region: "SOUTH", aliases: ["Tiền Giang"] },
  { slug: "ca-mau", name: "Cà Mau", region: "SOUTH", aliases: ["Bạc Liêu"] },
  { slug: "an-giang", name: "An Giang", region: "SOUTH", aliases: ["Kiên Giang", "Phú Quốc"] },
  // Đặc biệt
  { slug: "lam-viec-tu-xa", name: "Làm việc từ xa", region: null, aliases: ["Remote", "Từ xa", "WFH", "Work from home"], isRemote: true },
];

export async function seedProvinces(db: PrismaClient) {
  // Chỉ seed khi danh mục còn trống: tỉnh admin đã xoá/đổi không bị tạo lại mỗi lần cập nhật hệ thống.
  if (await db.province.count()) return;
  for (const [i, p] of PROVINCES.entries()) {
    await db.province.upsert({
      where: { slug: p.slug },
      create: { slug: p.slug, name: p.name, region: p.region, aliases: p.aliases, isRemote: p.isRemote ?? false, order: i + 1 },
      update: {},
    });
  }
}
