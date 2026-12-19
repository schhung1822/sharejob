/**
 * Dữ liệu thử để trình bày chương trình cộng tác viên. CHỈ chạy với cơ sở dữ liệu trên máy (localhost).
 *
 *   pnpm demo:ctv --email <email cộng tác viên> [--employer <email tài khoản Doanh nghiệp>]
 *   pnpm demo:ctv --remove
 *
 * Tài khoản cộng tác viên phải đã đăng ký chương trình và được duyệt (làm trên web). Script tạo một doanh nghiệp "demo"
 * đứng tên tài khoản --employer (hoặc một tài khoản giả), hai tin tuyển hộ, vài ứng viên giả và lịch hoa hồng ở đủ ba
 * trạng thái đang chờ / khả dụng / đã chi. Mọi thứ tạo ra đều nhận ra được bằng chữ "demo" và xoá được bằng --remove.
 * Không đổi Cài đặt, không công bố văn bản.
 */
import { randomInt } from "node:crypto";
import { buildMilestones, withholdingVnd } from "@/lib/collaborator";
import { emailHash, encrypt } from "@/lib/crypto";
import { db } from "@/lib/db";
import { buildFeeSchedule, type PlanId } from "@/lib/fee-schedule";
import { getSetting } from "@/server/settings";

const DOMAIN = "demo.invalid";
const SLUG_PREFIX = "demo-";
const CREATED_BY = "demo-script";
const COMPANY = "Công ty Demo (dữ liệu thử)";
const DAY = 86_400_000;

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);
const code = () => Array.from({ length: 8 }, () => "abcdefghjkmnpqrstuvwxyz23456789"[randomInt(31)]).join("");

/** PDF một trang tối thiểu để doanh nghiệp bấm "Xem CV" không gặp lỗi. */
function demoPdf(): Buffer {
  const stream = "BT /F1 18 Tf 72 760 Td (CV demo - du lieu thu) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((o, i) => {
    const at = body.length;
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

function assertLocalDatabase() {
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://missing/").hostname;
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host))
    throw new Error("Lệnh này chỉ chạy với cơ sở dữ liệu trên máy (localhost), không chạy trên máy chủ thật.");
}

async function demoUser(key: string, name: string, role: "CANDIDATE" | "EMPLOYER") {
  const email = `${key}@${DOMAIN}`;
  return db.user.upsert({
    where: { emailHash: emailHash(email) },
    update: {},
    create: {
      emailHash: emailHash(email),
      emailEnc: encrypt(email),
      nameEnc: encrypt(name),
      activeRole: role,
      roles: { create: { role } },
    },
    select: { id: true },
  });
}

async function accountId(email: string, role: "COLLABORATOR" | "EMPLOYER") {
  const user = await db.user.findFirst({
    where: { emailHash: emailHash(email), status: "ACTIVE", roles: { some: { role } } },
    select: { id: true },
  });
  if (!user)
    throw new Error(
      `Không thấy tài khoản có vai trò ${role === "EMPLOYER" ? "Doanh nghiệp" : "Cộng tác viên"} với email đã nhập.`,
    );
  return user.id;
}

async function remove() {
  const placements = await db.placement.deleteMany({ where: { createdById: CREATED_BY } });
  const employers = await db.employer.deleteMany({ where: { slug: { startsWith: SLUG_PREFIX }, name: COMPANY } });
  let users = 0;
  for (const key of ["uv1", "uv2", "uv3", "uv4", "uv5", "dn"]) {
    const res = await db.user.deleteMany({ where: { emailHash: emailHash(`${key}@${DOMAIN}`) } });
    users += res.count;
  }
  console.log(`Đã xoá ${placements.count} lượt đi làm, ${employers.count} doanh nghiệp demo, ${users} tài khoản giả.`);
}

async function main() {
  assertLocalDatabase();
  if (process.argv.includes("--remove")) return remove();

  const email = arg("--email");
  if (!email) throw new Error("Thiếu --email <email cộng tác viên>.");
  const ctvId = await accountId(email, "COLLABORATOR");
  const ctv = await db.collaborator.findUnique({ where: { userId: ctvId }, select: { status: true } });
  if (ctv?.status !== "ACTIVE")
    throw new Error("Đăng ký chương trình ở khu Cộng tác viên và duyệt ở Admin › Cộng tác viên trước.");
  if (await db.employer.findFirst({ where: { name: COMPANY, slug: { startsWith: SLUG_PREFIX } } }))
    throw new Error("Đã có dữ liệu demo. Chạy pnpm demo:ctv --remove trước.");

  const employerEmail = arg("--employer");
  const ownerId = employerEmail
    ? await accountId(employerEmail, "EMPLOYER")
    : (await demoUser("dn", "Người đăng demo", "EMPLOYER")).id;
  if (ownerId === ctvId) throw new Error("Tài khoản doanh nghiệp phải khác tài khoản cộng tác viên.");

  const employer = await db.employer.create({
    data: {
      ownerId,
      name: COMPANY,
      slug: `${SLUG_PREFIX}cong-ty`,
      verifiedAt: new Date(),
      verifyStatus: "VERIFIED",
      taxCode: "0100000000",
      legalName: COMPANY,
    },
  });

  const [partner, cfg] = await Promise.all([getSetting("partner"), getSetting("collaborator")]);
  const schedule = buildFeeSchedule(partner);
  const jobs: { id: string; title: string; plan: PlanId; feeVnd: number; linkIds: string[] }[] = [];
  for (const spec of [
    { slug: "ke-toan-truong", title: "Kế toán trưởng", field: "finance", plan: "pro", fee: 30, min: 16, max: 18 },
    { slug: "kinh-doanh", title: "Nhân viên kinh doanh", field: "sales", plan: "early", fee: 5, min: 9, max: 12 },
  ] as const) {
    const posting = await db.jobPosting.create({
      data: {
        employerId: employer.id,
        slug: `${SLUG_PREFIX}${spec.slug}`,
        status: "PUBLISHED",
        title: spec.title,
        companyWebsite: "",
        headcount: 2,
        salaryMin: spec.min,
        salaryMax: spec.max,
        fieldSlug: spec.field,
        provinceSlugs: ["ha-noi"],
        level: spec.plan === "pro" ? "manager" : "fresher",
        type: "full-time",
        description: "Tin dữ liệu thử để trình bày chương trình cộng tác viên, không tuyển thật.",
        requirements: "Không nộp hồ sơ thật vào tin này.",
        skills: [],
        confirmedAt: new Date(),
        publishedAt: daysAgo(80),
        deadline: new Date(Date.now() + 30 * DAY),
        acceptApplications: true,
        referralJob: {
          create: {
            plan: spec.plan,
            feeVnd: spec.fee * 1_000_000,
            agreedBy: "EMAIL",
            openedById: CREATED_BY,
            openedAt: daysAgo(80),
          },
        },
      },
      select: { id: true },
    });
    const linkIds: string[] = [];
    for (const [label, clicks] of [
      ["Zalo lớp cũ", 34],
      ["Nhóm nghề nghiệp", 12],
    ] as const) {
      const link = await db.referralLink.create({
        data: { code: code(), collaboratorId: ctvId, postingId: posting.id, label, clicks },
        select: { id: true },
      });
      linkIds.push(link.id);
    }
    jobs.push({ id: posting.id, title: spec.title, plan: spec.plan, feeVnd: spec.fee * 1_000_000, linkIds });
  }

  const [accounting, sales] = jobs as [(typeof jobs)[number], (typeof jobs)[number]];
  const fileEnc = encrypt(demoPdf().toString("base64"));

  /** `placed`: số ngày kể từ ngày đi làm; `collected`/`paid`: số đợt đầu đã thu / đã chi. */
  const people = [
    { key: "uv1", name: "Trần Minh Demo", job: sales, status: "SUBMITTED", applied: 2 },
    { key: "uv2", name: "Lê Thu Demo", job: accounting, status: "INTERVIEW", applied: 9 },
    { key: "uv3", name: "Phạm Hoà Demo", job: sales, status: "HIRED", applied: 20 },
    { key: "uv4", name: "Đỗ Quang Demo", job: accounting, status: "HIRED", applied: 50, placed: 35, collected: 1 },
    {
      key: "uv5",
      name: "Vũ Lan Demo",
      job: accounting,
      status: "HIRED",
      applied: 80,
      placed: 65,
      collected: 3,
      paid: 1,
    },
  ] as const;

  for (const [i, p] of people.entries()) {
    const user = await demoUser(p.key, p.name, "CANDIDATE");
    const at = daysAgo(p.applied);
    const application = await db.jobApplication.create({
      data: {
        postingId: p.job.id,
        applicantId: user.id,
        cvTitle: "CV demo",
        postingTitle: p.job.title,
        companyName: COMPANY,
        recipientId: ownerId,
        applicantNameEnc: encrypt(p.name),
        status: p.status,
        statusAt: daysAgo(Math.max(0, p.applied - 5)),
        consentAt: at,
        createdAt: at,
        file: { create: { dataEnc: fileEnc } },
      },
      select: { id: true },
    });
    const referral = await db.referral.create({
      data: {
        applicationId: application.id,
        collaboratorId: ctvId,
        linkId: p.job.linkIds[i % p.job.linkIds.length]!,
        stage: p.status,
        consentHash: "demo",
        consentAt: at,
      },
      select: { id: true },
    });
    if (!("placed" in p)) continue;
    const ratePct = partner.commissionBronze;
    const paid = "paid" in p ? p.paid : 0;
    await db.placement.create({
      data: {
        referralId: referral.id,
        collaboratorId: ctvId,
        postingTitle: p.job.title,
        companyName: COMPANY,
        plan: p.job.plan,
        feeVnd: p.job.feeVnd,
        tier: "DONG",
        ratePct,
        startDate: daysAgo(p.placed),
        createdById: CREATED_BY,
        milestones: {
          create: buildMilestones(
            schedule.find((s) => s.id === p.job.plan)!,
            p.job.feeVnd,
            ratePct,
          ).map((m, n) => ({
            ...m,
            collectedAt: n < p.collected ? daysAgo(Math.max(1, p.placed - m.day - 1)) : null,
            paidAt: n < paid ? daysAgo(Math.max(1, p.placed - m.day - 3)) : null,
            paidById: n < paid ? CREATED_BY : null,
            taxVnd: n < paid ? withholdingVnd(m.payoutVnd, cfg) : null,
          })),
        },
      },
    });
  }

  console.log("Đã tạo dữ liệu demo: 2 tin tuyển hộ, 5 ứng viên giả, 2 lượt đi làm.");
  if (!cfg.enabled) console.log("Nhớ bật Admin › Cài đặt › Cộng tác viên (sau khi công bố văn bản từ bản 1.8.0).");
  console.log("Xoá dữ liệu demo: pnpm demo:ctv --remove");
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
