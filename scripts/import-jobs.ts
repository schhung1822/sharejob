/**
 * Đưa các tin trong prisma/seed/iconnex-jobs.ts vào cơ sở dữ liệu để hiển thị ngay:
 *   pnpm jobs:import [email-tài-khoản-đứng-tên-tin]
 * Không ghi email thì tin thuộc chủ sở hữu đầu tiên; chưa có quản trị viên mà cơ sở dữ liệu chỉ có một tài khoản
 * (máy mới cài) thì thuộc tài khoản đó. Tin được quản lý như mọi tin khác.
 * Chạy lại không tạo trùng và không ghi đè tin đã có. Tin đã quá hạn được lưu ở trạng thái "Đã đóng".
 * Đồng thời tắt tin minh hoạ.
 */
import { db } from "@/lib/db";
import { emailHash, encryptOptional } from "@/lib/crypto";
import { slugify } from "@/lib/utils";
import { audit } from "@/server/audit";
import { importedJobSlug } from "@/server/jobboard/imported";
import { getSetting, setSetting } from "@/server/settings";
import { FIELDS } from "../prisma/seed/catalog";
import { IMPORTED_JOBS } from "../prisma/seed/iconnex-jobs";

async function employerId(ownerId: string, name: string): Promise<string> {
  const found = await db.employer.findUnique({ where: { ownerId_name: { ownerId, name } } });
  if (found) return found.id;
  const base = slugify(name) || "cong-ty";
  const taken = await db.employer.findUnique({ where: { slug: base }, select: { id: true } });
  const created = await db.employer.create({ data: { ownerId, name, slug: taken ? `${base}-ic` : base } });
  return created.id;
}

async function findOwnerId(email: string | undefined): Promise<string | null> {
  if (email) {
    const user = await db.user.findFirst({
      where: { emailHash: emailHash(email), status: "ACTIVE" },
      select: { id: true },
    });
    return user?.id ?? null;
  }
  const owner = await db.adminMember.findFirst({
    where: { role: "OWNER", user: { status: "ACTIVE" } },
    orderBy: { createdAt: "asc" },
    select: { userId: true },
  });
  if (owner) return owner.userId;
  const users = await db.user.findMany({ where: { status: "ACTIVE" }, select: { id: true }, take: 2 });
  return users.length === 1 ? users[0]!.id : null;
}

/** Ngành mà tin dùng nhưng cơ sở dữ liệu đã seed từ trước chưa có. */
async function addMissingFields() {
  const used = new Set(IMPORTED_JOBS.map((j) => j.fieldSlug));
  for (const [order, f] of FIELDS.entries()) {
    if (!used.has(f.slug)) continue;
    await db.fieldCategory.upsert({
      where: { slug: f.slug },
      create: { slug: f.slug, name: f.name, keywords: f.keywords, order },
      update: {},
    });
  }
}

(async () => {
  const ownerId = await findOwnerId(process.argv[2]?.trim().toLowerCase());
  if (!ownerId) {
    console.error("Chưa xác định được tài khoản đứng tên tin. Chạy: pnpm jobs:import <email tài khoản đã đăng nhập>");
    process.exit(1);
  }
  await addMissingFields();

  const now = new Date();
  const done = { published: 0, closed: 0, skipped: 0 };
  for (const j of IMPORTED_JOBS) {
    const slug = importedJobSlug(j);
    if (await db.jobPosting.findUnique({ where: { slug }, select: { id: true } })) {
      done.skipped++;
      continue;
    }
    const open = new Date(j.deadline) > now;
    await db.jobPosting.create({
      data: {
        employerId: await employerId(ownerId, j.company),
        slug,
        status: open ? "PUBLISHED" : "CLOSED",
        title: j.title,
        companyWebsite: j.companyWebsite,
        headcount: j.headcount,
        salaryMin: j.salaryMin,
        salaryMax: j.salaryMax,
        fieldSlug: j.fieldSlug,
        provinceSlugs: j.provinceSlugs,
        address: j.address,
        level: j.level,
        type: j.type,
        experienceYears: j.experienceYears,
        requirements: j.requirements.join("\n"),
        description: j.description.join("\n"),
        benefits: j.benefits.join("\n"),
        workingTime: j.workingTime,
        skills: j.skills,
        sourceUrl: j.sourceUrl,
        applyEmailEnc: encryptOptional(j.applyEmail || null),
        applyUrl: j.applyUrl || null,
        lat: j.location?.lat ?? null,
        lng: j.location?.lng ?? null,
        confirmedAt: now,
        reviewedById: ownerId,
        reviewedAt: now,
        publishedAt: new Date(j.postedAt),
        deadline: new Date(j.deadline),
      },
    });
    done[open ? "published" : "closed"]++;
  }

  const jobs = await getSetting("jobs");
  if (jobs.sampleWhenEmpty) await setSetting("jobs", { ...jobs, sampleWhenEmpty: false }, ownerId);
  await audit({ actorId: ownerId, action: "jobposting.import", targetType: "jobPosting", meta: done, ip: null });

  console.log(`Đang hiển thị: ${done.published} · Đã đóng (quá hạn): ${done.closed} · Đã có từ trước: ${done.skipped}`);
  await db.$disconnect();
})();
