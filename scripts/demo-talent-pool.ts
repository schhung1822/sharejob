/**
 * Ứng viên mẫu để thử Kho ứng viên. CHỈ chạy với cơ sở dữ liệu trên máy (localhost).
 *
 *   pnpm demo:pool            tạo 7 ứng viên giả (5 người đã ở trong kho, 1 người có hồ sơ nhưng chưa tham gia, 1 người chưa có hồ sơ)
 *   pnpm demo:pool --remove   xoá các ứng viên đó
 *
 * Kho ứng viên phải đang mở (Admin › Cài đặt › Kho ứng viên đã bật, Điều khoản và Chính sách bảo mật đã công bố bản nêu
 * việc này) vì mỗi dòng trong kho ghi phiên bản văn bản và mã băm câu đồng ý đang dùng. Mọi tài khoản tạo ra có email đuôi
 * @kho.demo.invalid, đăng nhập bằng "Đăng nhập thử" (AUTH_DEV_LOGIN=true). Script không đổi Cài đặt, không công bố văn bản.
 */
import { emailHash, encrypt, subjectRef } from "@/lib/crypto";
import { classifyProfile } from "@/lib/cv-classify";
import { db } from "@/lib/db";
import { poolExpiry, TALENT_POOL_SCOPE } from "@/lib/talent-pool";
import { loadCvImportGate } from "@/server/cv/import-gate";
import { saveProfile } from "@/server/profile/repo";
import { profileSchema, yearsOfExperience } from "@/server/profile/schema";
import { loadTalentPoolGate } from "@/server/talentpool/gate";

const DOMAIN = "kho.demo.invalid";
const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

type Person = {
  key: string;
  name: string;
  city: string;
  birthYear: number;
  title: string;
  /** Slug lĩnh vực trong danh mục hồ sơ */
  fields: string[];
  major: string;
  jobs: Array<{ company: string; title: string; from: string; to: string; bullets: string[]; skills: string[] }>;
  skills: Array<[string, number]>;
  language: string;
  certificate?: string;
  /** Không có = có hồ sơ nhưng chưa tham gia kho */
  pool?: {
    seeking: "ACTIVE" | "OPEN";
    fields: string[];
    provinces: string[];
    joinedDaysAgo: number;
    /** Có = lần đồng ý chỉ còn ngần này ngày, để thử trạng thái sắp hết hạn */
    expiresInDays?: number;
  };
};

const PEOPLE: Person[] = [
  {
    key: "thuha",
    name: "Nguyễn Thu Hà (mẫu)",
    city: "Hà Nội",
    birthYear: 1996,
    title: "Chuyên viên Marketing",
    fields: ["marketing", "digital-marketing"],
    major: "Marketing",
    jobs: [
      {
        company: "Công ty Mẫu Bình Minh Số",
        title: "Chuyên viên Marketing",
        from: "03/2022",
        to: "",
        bullets: [
          "Lập kế hoạch nội dung hằng tháng cho 3 kênh mạng xã hội",
          "Theo dõi số liệu quảng cáo hằng tuần và đề xuất điều chỉnh ngân sách",
        ],
        skills: ["Facebook Ads", "GA4"],
      },
      {
        company: "Công ty Mẫu An Phát",
        title: "Nhân viên Marketing",
        from: "07/2019",
        to: "02/2022",
        bullets: ["Viết bài cho website và bản tin email", "Phối hợp tổ chức 6 sự kiện khách hàng"],
        skills: ["Content", "Email marketing"],
      },
    ],
    skills: [
      ["Facebook Ads", 4],
      ["Google Ads", 3],
      ["Google Analytics", 3],
      ["SEO", 3],
      ["Excel", 4],
    ],
    language: "Tiếng Anh",
    certificate: "Google Ads Search",
    pool: { seeking: "ACTIVE", fields: ["marketing", "digital-marketing"], provinces: ["ha-noi"], joinedDaysAgo: 2 },
  },
  {
    key: "minhquan",
    name: "Trần Minh Quân (mẫu)",
    city: "TP. Hồ Chí Minh",
    birthYear: 1994,
    title: "Lập trình viên Frontend",
    fields: ["it"],
    major: "Công nghệ thông tin",
    jobs: [
      {
        company: "Công ty Mẫu Phần Mềm Sao Việt",
        title: "Lập trình viên Frontend",
        from: "05/2020",
        to: "",
        bullets: [
          "Xây giao diện quản trị bằng React và TypeScript cho 4 sản phẩm nội bộ",
          "Rút thời gian tải trang chính từ 4 giây còn 1,5 giây",
        ],
        skills: ["React", "TypeScript", "Next.js"],
      },
      {
        company: "Công ty Mẫu Giải Pháp Web",
        title: "Lập trình viên Web",
        from: "08/2017",
        to: "04/2020",
        bullets: ["Dựng website cho 20 khách hàng doanh nghiệp nhỏ", "Bảo trì và sửa lỗi theo yêu cầu khách hàng"],
        skills: ["HTML", "CSS", "JavaScript"],
      },
    ],
    skills: [
      ["React", 5],
      ["TypeScript", 4],
      ["Next.js", 4],
      ["Tailwind CSS", 4],
      ["Git", 4],
    ],
    language: "Tiếng Anh",
    pool: {
      seeking: "OPEN",
      fields: ["it"],
      provinces: ["ho-chi-minh", "lam-viec-tu-xa"],
      joinedDaysAgo: 20,
    },
  },
  {
    key: "hoanganh",
    name: "Lê Hoàng Anh (mẫu)",
    city: "Đà Nẵng",
    birthYear: 1992,
    title: "Kế toán tổng hợp",
    fields: ["finance"],
    major: "Kế toán",
    jobs: [
      {
        company: "Công ty Mẫu Thương Mại Miền Trung",
        title: "Kế toán tổng hợp",
        from: "01/2019",
        to: "",
        bullets: ["Lập báo cáo tài chính quý và năm", "Đối chiếu công nợ với 80 nhà cung cấp mỗi tháng"],
        skills: ["MISA", "Excel"],
      },
      {
        company: "Công ty Mẫu Dịch Vụ Sông Hàn",
        title: "Kế toán viên",
        from: "06/2015",
        to: "12/2018",
        bullets: ["Hạch toán chứng từ hằng ngày", "Kê khai thuế giá trị gia tăng hằng quý"],
        skills: ["Kê khai thuế"],
      },
    ],
    skills: [
      ["MISA", 5],
      ["Excel", 5],
      ["Báo cáo tài chính", 4],
      ["Kê khai thuế", 4],
    ],
    language: "Tiếng Anh",
    certificate: "Chứng chỉ Kế toán trưởng",
    pool: { seeking: "ACTIVE", fields: ["finance"], provinces: ["da-nang", "hue"], joinedDaysAgo: 9 },
  },
  {
    key: "ngocmai",
    name: "Phạm Ngọc Mai (mẫu)",
    city: "Bắc Ninh",
    birthYear: 1995,
    title: "Chuyên viên Nhân sự",
    fields: ["hr"],
    major: "Quản trị nhân lực",
    jobs: [
      {
        company: "Công ty Mẫu Điện Tử Kinh Bắc",
        title: "Chuyên viên Tuyển dụng",
        from: "04/2021",
        to: "",
        bullets: ["Tuyển 150 công nhân và 20 kỹ thuật viên mỗi quý", "Xây quy trình đón nhân viên mới trong tuần đầu"],
        skills: ["Tuyển dụng", "Phỏng vấn"],
      },
    ],
    skills: [
      ["Tuyển dụng", 4],
      ["Phỏng vấn", 4],
      ["C&B", 3],
      ["Excel", 3],
    ],
    language: "Tiếng Anh",
    pool: {
      seeking: "OPEN",
      fields: ["hr", "operations"],
      provinces: ["bac-ninh", "ha-noi"],
      joinedDaysAgo: 0,
      expiresInDays: 5,
    },
  },
  {
    key: "duclong",
    name: "Vũ Đức Long (mẫu)",
    city: "Hải Phòng",
    birthYear: 1990,
    title: "Trưởng nhóm Kinh doanh",
    fields: ["sales"],
    major: "Quản trị kinh doanh",
    jobs: [
      {
        company: "Công ty Mẫu Vật Liệu Cảng Biển",
        title: "Trưởng nhóm Kinh doanh",
        from: "02/2020",
        to: "",
        bullets: ["Quản lý nhóm 8 nhân viên kinh doanh", "Đạt 115% chỉ tiêu doanh số năm 2025"],
        skills: ["B2B", "CRM"],
      },
      {
        company: "Công ty Mẫu Phân Phối Đông Bắc",
        title: "Nhân viên Kinh doanh",
        from: "09/2014",
        to: "01/2020",
        bullets: ["Chăm sóc 120 đại lý ở 3 tỉnh", "Mở mới 30 đại lý trong 2 năm"],
        skills: ["Bán hàng", "Đàm phán"],
      },
    ],
    skills: [
      ["Bán hàng B2B", 5],
      ["Đàm phán", 4],
      ["CRM", 3],
      ["Quản lý nhóm", 4],
    ],
    language: "Tiếng Anh",
    pool: {
      seeking: "ACTIVE",
      fields: ["sales", "customer-service"],
      provinces: ["hai-phong", "quang-ninh", "ha-noi"],
      joinedDaysAgo: 35,
    },
  },
  {
    key: "khanhlinh",
    name: "Đỗ Khánh Linh (mẫu)",
    city: "TP. Hồ Chí Minh",
    birthYear: 1999,
    title: "Thiết kế đồ hoạ",
    fields: ["design"],
    major: "Thiết kế đồ hoạ",
    jobs: [
      {
        company: "Công ty Mẫu Sáng Tạo Sài Gòn",
        title: "Thiết kế đồ hoạ",
        from: "06/2022",
        to: "",
        bullets: ["Thiết kế bộ nhận diện cho 12 thương hiệu", "Làm ảnh quảng cáo cho các chiến dịch hằng tháng"],
        skills: ["Figma", "Illustrator"],
      },
    ],
    skills: [
      ["Figma", 4],
      ["Illustrator", 5],
      ["Photoshop", 4],
    ],
    language: "Tiếng Anh",
  },
];

/** Tài khoản ứng viên chưa lưu hồ sơ: thử lời nhắc "lưu hồ sơ trước". */
const NO_PROFILE = { key: "giahuy", name: "Bùi Gia Huy (mẫu)" };

const emailOf = (key: string) => `${key}@${DOMAIN}`;
const allKeys = [...PEOPLE.map((p) => p.key), NO_PROFILE.key];

function assertLocalDatabase() {
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://missing/").hostname;
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host))
    throw new Error("Lệnh này chỉ chạy với cơ sở dữ liệu trên máy (localhost), không chạy trên máy chủ thật.");
}

async function remove() {
  const users = await db.user.findMany({
    where: { emailHash: { in: allKeys.map((k) => emailHash(emailOf(k))) } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  // Người giả nên xoá luôn bằng chứng đồng ý của họ, không để lại dòng mồ côi
  await db.consentRecord.deleteMany({ where: { userId: { in: ids } } });
  const res = await db.user.deleteMany({ where: { id: { in: ids } } });
  console.log(`Đã xoá ${res.count} ứng viên mẫu (kèm hồ sơ và dòng trong kho ứng viên).`);
}

async function main() {
  assertLocalDatabase();
  if (process.argv.includes("--remove")) return remove();

  const gate = await loadTalentPoolGate();
  const cv = await loadCvImportGate();
  if (!gate.open)
    throw new Error(
      gate.reason === "disabled"
        ? "Kho ứng viên đang tắt. Bật ở Admin › Cài đặt › Kho ứng viên rồi chạy lại."
        : gate.reason === "docs"
          ? "Chưa công bố Điều khoản và Chính sách bảo mật bản có Kho ứng viên (Admin › Chính sách)."
          : "Chưa điền tên pháp nhân ở Admin › Cài đặt.",
    );
  if (await db.user.findFirst({ where: { emailHash: emailHash(emailOf(PEOPLE[0]!.key)) }, select: { id: true } }))
    throw new Error("Đã có ứng viên mẫu. Chạy pnpm demo:pool --remove trước.");

  const [fields, school] = await Promise.all([
    db.fieldCategory.findMany({ select: { id: true, slug: true } }),
    db.school.findFirst({ select: { id: true, name: true } }),
  ]);
  const fieldIds = (slugs: string[]) => {
    const ids = slugs.flatMap((s) => fields.find((f) => f.slug === s)?.id ?? []);
    if (!ids.length) throw new Error("Chưa có danh mục lĩnh vực. Chạy pnpm db:seed trước.");
    return ids;
  };

  const createUser = async (key: string, name: string, joinedDaysAgo: number) => {
    const email = emailOf(key);
    const at = daysAgo(joinedDaysAgo);
    const user = await db.user.create({
      data: {
        emailHash: emailHash(email),
        emailEnc: encrypt(email),
        nameEnc: encrypt(name),
        activeRole: "CANDIDATE",
        roles: { create: { role: "CANDIDATE" } },
        createdAt: at,
      },
      select: { id: true },
    });
    // Đã đồng ý bản văn bản đang công bố, để đăng nhập thử không bị hỏi lại
    await db.consentRecord.createMany({
      data: [
        { type: "TERMS" as const, documentVersion: gate.termsVersion },
        { type: "PRIVACY" as const, documentVersion: gate.privacyVersion },
        { type: "AGE_16" as const, documentVersion: null },
      ].map((c) => ({ ...c, userId: user.id, subjectRef: subjectRef(user.id), granted: true })),
    });
    return user.id;
  };

  for (const [i, p] of PEOPLE.entries()) {
    const userId = await createUser(p.key, p.name, 60);
    const profile = profileSchema.parse({
      fullName: p.name,
      workEmail: emailOf(p.key),
      phone: `090000000${i + 1}`,
      city: p.city,
      birthYear: p.birthYear,
      targetTitle: p.title,
      fieldIds: fieldIds(p.fields),
      links: { linkedin: "", portfolio: "", github: "" },
      education: [
        {
          schoolId: school?.id ?? null,
          schoolName: school?.name ?? "Trường Đại học Mẫu",
          major: p.major,
          degree: "Cử nhân",
          startYear: p.birthYear + 18,
          endYear: p.birthYear + 22,
          gpa: "",
          honors: "",
        },
      ],
      experience: p.jobs.map((j) => ({
        company: j.company,
        title: j.title,
        startDate: j.from,
        endDate: j.to,
        isCurrent: j.to === "",
        location: p.city,
        bullets: j.bullets,
        skills: j.skills,
      })),
      projects: [],
      skills: p.skills.map(([name, level]) => ({ name, level })),
      languages: [{ name: p.language, level: "Giao tiếp" }],
      certificates: p.certificate ? [{ name: p.certificate, issuer: "", year: 2024 }] : [],
      activities: [],
    });
    // Nhãn phân loại (cấp bậc, nhóm ứng viên) tính như lúc ứng viên tự lưu hồ sơ, để thử bộ lọc của kho
    await saveProfile(
      userId,
      profile,
      undefined,
      cv.classify ? classifyProfile(profile, yearsOfExperience(profile.experience), cv.rules) : undefined,
    );
    if (!p.pool) continue;

    let confirmedAt = daysAgo(p.pool.joinedDaysAgo);
    let expiresAt = poolExpiry(confirmedAt, gate.months);
    if (p.pool.expiresInDays !== undefined) {
      // Sắp hết hạn: lùi lúc đồng ý về đúng số tháng hiệu lực trước ngày hết hạn
      expiresAt = new Date(Date.now() + p.pool.expiresInDays * DAY);
      confirmedAt = new Date(expiresAt);
      confirmedAt.setMonth(confirmedAt.getMonth() - gate.months);
    }
    await db.talentPoolEntry.create({
      data: {
        userId,
        seeking: p.pool.seeking,
        fieldSlugs: p.pool.fields,
        provinceSlugs: p.pool.provinces,
        consentHash: gate.consent.hash,
        termsVersion: gate.termsVersion,
        privacyVersion: gate.privacyVersion,
        scope: TALENT_POOL_SCOPE,
        confirmedAt,
        expiresAt,
        createdAt: confirmedAt,
      },
    });
    await db.consentRecord.create({
      data: {
        userId,
        subjectRef: subjectRef(userId),
        type: "TALENT_POOL",
        granted: true,
        documentVersion: gate.privacyVersion,
        contentHash: gate.consent.hash,
        refId: "talent-pool",
        createdAt: confirmedAt,
      },
    });
  }
  await createUser(NO_PROFILE.key, NO_PROFILE.name, 3);

  const inPool = PEOPLE.filter((p) => p.pool).length;
  console.log(`Đã tạo ${PEOPLE.length + 1} ứng viên mẫu, ${inPool} người đang ở trong kho ứng viên.`);
  console.log(`Đăng nhập thử bằng email <tên>@${DOMAIN}: ${allKeys.join(", ")}.`);
  console.log("Xoá bằng: pnpm demo:pool --remove");
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
