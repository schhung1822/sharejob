"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { emailHash, encryptOptional } from "@/lib/crypto";
import { db } from "@/lib/db";
import { buildFeeSchedule } from "@/lib/fee-schedule";
import { checkScreeningQuestion } from "@/lib/hiring";
import { normalizeTaxCode, parsePostingInput, type JobPostingInput } from "@/lib/job-posting";
import { onBehalfSchema } from "@/lib/recruiting";
import { ID_NUMBER_MESSAGE, findIdNumberPath } from "@/lib/sensitive-id";
import { normalizeVnPhone } from "@/lib/employer-verify";
import { audit } from "@/server/audit";
import { assertAdmin } from "@/server/auth/session";
import { loadHiringGate } from "@/server/jobapply/hiring";
import { getJobCatalog } from "@/server/jobboard";
import { readLogoChange } from "@/server/jobposting/logo";
import { disableSampleJobs, publishPosting } from "@/server/jobposting/publish";
import { savePosting } from "@/server/jobposting/repo";
import { notifyPoster } from "@/server/jobposting/notify";
import { getSetting } from "@/server/settings";
import { loadRecruitingGate } from "./gate";
import { notifyServiceOwner } from "./notify";
import { ensurePlatformOwner, notPlatformUser } from "./platform";

/**
 * Quản trị viên đăng tin tuyển hộ theo đề nghị của doanh nghiệp.
 *
 * - Doanh nghiệp đã có tài khoản: tin gắn vào tài khoản đó, họ tự xem hồ sơ. Chưa xác minh thì tin vẫn chờ, doanh nghiệp
 *   tự gửi hồ sơ xác minh (cam kết là của họ). Không ghi `ConsentRecord` nhân danh họ - chỉ nhật ký "đăng hộ".
 * - Chưa có tài khoản: tin gắn vào tài khoản hệ thống (`Employer.managed`), quản trị viên có quyền `applications.handle`
 *   nhận hồ sơ rồi chuyển cho người liên hệ của doanh nghiệp.
 */

const CLOSED =
  "Chức năng đăng tin hộ chưa mở: bật ở Admin › Cài đặt › Tuyển hộ, công bố văn bản pháp lý bản mới và điền email hỗ trợ.";
const MAX_FORM_JSON = 100_000;
const MANAGED_PENDING_LIMIT = 10_000;
const URL_FIELDS = new Set(["companyWebsite", "sourceUrl", "taxCode"]);

async function assertOnBehalf() {
  const admin = await assertAdmin("jobs.moderate");
  await assertAdmin("referrals.manage");
  if (!(await loadRecruitingGate()).onBehalfOpen) throw new ActionError(CLOSED);
  return admin;
}

const readJson = (fd: FormData, key: string): unknown => {
  const raw = fd.get(key);
  try {
    if (typeof raw !== "string" || raw.length > MAX_FORM_JSON) throw new Error("form");
    return JSON.parse(raw);
  } catch {
    throw new ActionError("Dữ liệu gửi lên chưa đúng. Bạn tải lại trang rồi thử lại nhé.");
  }
};

async function findBusinessAccount(email: string) {
  return db.user.findFirst({
    where: { emailHash: emailHash(email), status: "ACTIVE", ...{ AND: [notPlatformUser()] } },
    select: { id: true, admin: { select: { id: true } }, roles: { select: { role: true } } },
  });
}

/** Tài khoản nhận tin được: đã chọn vai trò Doanh nghiệp (hoặc là quản trị viên). */
function accountProblem(user: Awaited<ReturnType<typeof findBusinessAccount>>): string | null {
  if (!user) return "Không có tài khoản nào đăng nhập bằng email này.";
  if (user.admin || user.roles.some((r) => r.role === "EMPLOYER")) return null;
  if (user.roles.length) return "Tài khoản này đang dùng vai trò khác, không phải Doanh nghiệp.";
  return "Tài khoản này chưa chọn vai trò. Nhờ doanh nghiệp đăng nhập và chọn vai trò Doanh nghiệp trước.";
}

export type BusinessLookup = {
  companies: Array<{ name: string; taxCode: string; legalName: string; website: string; verified: boolean }>;
  /** Số hộ kinh doanh của tài khoản: không đăng tin hộ được (số CCCD chỉ chủ hộ tự nhập) */
  households: number;
};

export async function lookupBusinessAccountAction(email: string) {
  return runAction(async (): Promise<BusinessLookup> => {
    await assertOnBehalf();
    const value = z.email("Email chưa đúng.").max(120).parse(email.trim());
    const user = await findBusinessAccount(value);
    const problem = accountProblem(user);
    if (problem || !user) throw new ActionError(problem ?? "Không tìm thấy tài khoản.", { accountEmail: problem ?? "" });
    const rows = await db.employer.findMany({
      where: { ownerId: user.id },
      orderBy: { createdAt: "asc" },
      select: { name: true, taxCode: true, legalName: true, website: true, verifiedAt: true, businessType: true },
      take: 50,
    });
    const companies = rows.filter((r) => r.businessType !== "HOUSEHOLD");
    return {
      households: rows.length - companies.length,
      companies: companies.map((r) => ({
        name: r.name,
        taxCode: r.taxCode ?? "",
        legalName: r.legalName ?? "",
        website: r.website ?? "",
        verified: r.verifiedAt !== null,
      })),
    };
  });
}

/** Nội dung tin: các ô cam kết của người đăng không áp dụng cho quản trị viên nên máy chủ tự đặt. */
async function parsePosting(input: unknown): Promise<JobPostingInput> {
  const base = typeof input === "object" && input !== null ? input : {};
  const { descriptionMinChars } = await getSetting("jobs");
  const value = parsePostingInput(
    {
      ...base,
      businessType: "COMPANY",
      confirmed: true,
      publicConsent: true,
      receiverDuty: true,
    },
    descriptionMinChars,
  );
  const hit = findIdNumberPath(value, URL_FIELDS);
  if (hit !== null) throw new ActionError(ID_NUMBER_MESSAGE, { [hit.split(".")[0]]: ID_NUMBER_MESSAGE });
  const catalog = await getJobCatalog();
  if (!catalog.fields.some((f) => f.slug === value.fieldSlug))
    throw new ActionError("Ngành này không còn trong danh mục.", { fieldSlug: "Chọn lại ngành." });
  if (!value.provinceSlugs.every((s) => catalog.provinces.some((p) => p.slug === s)))
    throw new ActionError("Nơi làm việc không còn trong danh mục.", { provinceSlugs: "Chọn lại nơi làm việc." });
  const { screeningMax } = await loadHiringGate();
  if (screeningMax > 0) {
    if (value.screeningQuestions.length > screeningMax)
      throw new ActionError(`Mỗi tin tối đa ${screeningMax} câu hỏi sàng lọc.`, { screeningQuestions: "Bớt câu hỏi." });
    for (const [i, q] of value.screeningQuestions.entries()) {
      const problem = checkScreeningQuestion(q);
      if (problem) throw new ActionError(`Câu hỏi ${i + 1}: ${problem}`, { screeningQuestions: problem });
    }
  }
  return value;
}

/** Tin của doanh nghiệp chưa có tài khoản đang sửa; không phải loại đó thì không sửa được từ màn này. */
async function managedPosting(id: string) {
  const posting = await db.jobPosting.findFirst({
    where: { id, employer: { managed: true } },
    select: { id: true, employerId: true },
  });
  if (!posting) throw new ActionError("Chỉ sửa được tin sharejob.vn đăng cho doanh nghiệp chưa có tài khoản.");
  return posting;
}

/**
 * Người liên hệ của doanh nghiệp chưa có tài khoản yêu cầu xoá thông tin: xoá, đóng các tin còn mở và đóng tuyển hộ vì
 * không còn ai để gửi hồ sơ. Luôn làm được, không phụ thuộc công tắc.
 */
export async function eraseManagedContactAction(employerId: string) {
  return runAction(async () => {
    const admin = await assertAdmin("jobs.moderate");
    await assertAdmin("applications.handle");
    const target = z.string().regex(/^[a-z0-9]{10,40}$/i).parse(employerId);
    const found = await db.employer.updateMany({ where: { id: target, managed: true }, data: { contactEnc: null } });
    if (!found.count) throw new ActionError("Không tìm thấy doanh nghiệp này.");
    await db.referralJob.updateMany({
      where: { posting: { employerId: target }, closedAt: null },
      data: { closedAt: new Date() },
    });
    await db.jobPosting.updateMany({
      where: { employerId: target, status: { in: ["PENDING", "PUBLISHED"] } },
      data: { status: "CLOSED" },
    });
    await audit({ actorId: admin.id, action: "recruit.contact_erase", targetType: "employer", targetId: target });
    revalidatePath("/admin/tin-tuyen-dung");
    revalidatePath("/viec-lam");
  }, "Đã xoá thông tin người liên hệ và đóng các tin của doanh nghiệp này.");
}

/** `data` = JSON nội dung tin, `behalf` = JSON phần đăng hộ, `id` khi sửa tin của doanh nghiệp chưa có tài khoản, logo như form thường. */
export async function saveOnBehalfPostingAction(fd: FormData) {
  let message = "";
  const result = await runAction(async () => {
    const admin = await assertOnBehalf();
    const behalf = onBehalfSchema.parse(readJson(fd, "behalf"));
    const external = behalf.mode === "external";
    if (external) await assertAdmin("applications.handle");
    const value = await parsePosting(readJson(fd, "data"));
    const rawId = fd.get("id");
    const id = typeof rawId === "string" && rawId ? z.string().min(1).max(40).parse(rawId) : undefined;
    if (id && !external)
      throw new ActionError("Tin của doanh nghiệp đã có tài khoản do doanh nghiệp tự sửa trong khu của họ.");
    const editing = id ? await managedPosting(id) : null;
    const taxCode = normalizeTaxCode(value.taxCode);

    let ownerId: string;
    if (external) {
      ownerId = await ensurePlatformOwner();
      // Một tên trong danh sách nhận hộ chỉ gắn với một mã số thuế, để hai công ty trùng tên không trộn hồ sơ của nhau
      const same = await db.employer.findUnique({
        where: { ownerId_name: { ownerId, name: value.companyName } },
        select: { id: true, taxCode: true, _count: { select: { postings: true } } },
      });
      const others = same ? same._count.postings - (editing?.employerId === same.id ? 1 : 0) : 0;
      if (same?.taxCode && same.taxCode !== taxCode && others > 0)
        throw new ActionError("Đã có doanh nghiệp tên này với mã số thuế khác.", {
          companyName: "Thêm phần phân biệt vào tên công ty (ví dụ địa phương).",
        });
    } else {
      const user = await findBusinessAccount(behalf.accountEmail);
      const problem = accountProblem(user);
      if (problem || !user) throw new ActionError(problem ?? "Không tìm thấy tài khoản.", { accountEmail: problem ?? "" });
      ownerId = user.id;
      // Không gỡ xác minh của doanh nghiệp chỉ vì quản trị viên gõ khác thông tin đã đối chiếu
      const same = await db.employer.findUnique({
        where: { ownerId_name: { ownerId, name: value.companyName } },
        select: { taxCode: true, legalName: true, verifiedAt: true, businessType: true },
      });
      // Đăng hộ ghi loại hình doanh nghiệp: ghi đè lên hộ kinh doanh sẽ xoá số CCCD chủ hộ đã đồng ý cho lưu
      if (same?.businessType === "HOUSEHOLD")
        throw new ActionError("Tên này là hộ kinh doanh của tài khoản. Chưa đăng tin hộ cho hộ kinh doanh được.", {
          companyName: "Hộ kinh doanh tự đăng tin trong khu của họ.",
        });
      if (same?.verifiedAt && (same.taxCode !== taxCode || (same.legalName ?? "") !== value.legalName))
        throw new ActionError("Mã số thuế hoặc tên pháp lý khác với hồ sơ đã xác minh của doanh nghiệp này.", {
          taxCode: "Dùng đúng thông tin đã xác minh (bấm Tìm tài khoản rồi chọn công ty).",
        });
    }

    const { screeningMax } = await loadHiringGate();
    const logo = await readLogoChange(fd);
    const saved = await savePosting(ownerId, value, id, MANAGED_PENDING_LIMIT, logo, screeningMax > 0);
    const posting = await db.jobPosting.update({
      where: { id: saved.id },
      data: { createdByAdminId: admin.id },
      select: { employerId: true, employer: { select: { verifiedAt: true } } },
    });
    const now = new Date();
    let verified = posting.employer.verifiedAt !== null;
    if (external) {
      const contact = {
        name: behalf.contactName,
        title: behalf.contactTitle,
        email: behalf.contactEmail.toLowerCase(),
        phone: behalf.contactPhone ? normalizeVnPhone(behalf.contactPhone) : "",
        // Bằng chứng người liên hệ đã đồng ý: tham chiếu văn bản / email, lúc ghi và ai ghi
        consent: { ref: behalf.consentRef, at: now.toISOString(), by: admin.id },
      };
      await db.employer.update({
        where: { id: posting.employerId },
        data: {
          managed: true,
          website: value.companyWebsite || null,
          contactEnc: encryptOptional(JSON.stringify(contact)),
          verifyStatus: "VERIFIED",
          verifiedAt: now,
          verifiedById: admin.id,
          verifyMethod: behalf.method,
          reviewedAt: now,
          submittedAt: now,
          verifyNote: null,
        },
      });
      verified = true;
    }
    await audit({
      actorId: admin.id,
      action: "jobposting.submit_on_behalf",
      targetType: "jobPosting",
      targetId: saved.id,
      meta: {
        mode: behalf.mode,
        agreedBy: behalf.agreedBy,
        ...(external ? { method: behalf.method, contactConsent: true } : {}),
      },
    });

    const published = verified && (await publishPosting({ id: saved.id, adminId: admin.id }));
    const schedule = buildFeeSchedule(await getSetting("partner")).find((p) => p.id === behalf.plan);
    if (!schedule) throw new ActionError("Nhóm phí không còn hợp lệ. Bạn tải lại trang.", { plan: "Chọn lại." });
    const feeVnd = Math.round(behalf.feeMillion * 1_000_000);

    if (external) {
      // Sửa tin không được đổi thoả thuận cũ: bảng mốc chỉ đổi khi nhóm phí hoặc mức phí đổi, và không tự mở lại
      const current = await db.referralJob.findUnique({
        where: { postingId: saved.id },
        select: { plan: true, feeVnd: true, closedAt: true },
      });
      const changed = !current || current.plan !== behalf.plan || current.feeVnd !== feeVnd;
      if (published && changed) {
        const terms = { plan: behalf.plan, schedule, feeVnd, agreedBy: behalf.agreedBy, openedById: admin.id };
        await db.referralJob.upsert({
          where: { postingId: saved.id },
          create: { postingId: saved.id, ...terms, openedAt: now },
          update: terms,
        });
        await audit({
          actorId: admin.id,
          action: "referraljob.open",
          targetType: "jobPosting",
          targetId: saved.id,
          meta: { plan: behalf.plan, feeVnd, agreedBy: behalf.agreedBy },
        });
      }
      message = !published
        ? "Đã lưu tin nhưng chưa hiển thị được. Bạn duyệt tin ở tab Chờ duyệt."
        : current?.closedAt
          ? "Đã đăng tin. Tuyển hộ của tin đang đóng, mở lại ở Admin › Cộng tác viên nếu cần."
          : "Đã đăng tin và mở tuyển hộ.";
    } else {
      // Doanh nghiệp có tài khoản: không tính phí theo mức họ chưa đọc - họ tự tích đồng ý thì tuyển hộ mới mở
      const request = {
        status: "CONFIRM" as const,
        plan: behalf.plan,
        schedule,
        agreedFeeVnd: 0,
        quotedFeeVnd: feeVnd,
        note: null,
        consentText: null,
        requestedById: ownerId,
        decidedById: admin.id,
        decidedAt: now,
      };
      await db.referralRequest.upsert({
        where: { postingId: saved.id },
        create: { postingId: saved.id, ...request },
        update: request,
      });
      await audit({
        actorId: admin.id,
        action: "recruit.quote",
        targetType: "jobPosting",
        targetId: saved.id,
        meta: { plan: behalf.plan, feeVnd, requestedVia: behalf.agreedBy },
      });
      if (published) {
        await notifyPoster(saved.id, { kind: "approved" });
        await notifyServiceOwner(saved.id, "confirm");
        message = "Đã đăng tin. Tuyển hộ mở khi doanh nghiệp đồng ý mức phí.";
      } else {
        await notifyServiceOwner(saved.id, "needs_verification");
        message = "Đã lưu tin, chờ doanh nghiệp xác minh rồi duyệt tin. Tuyển hộ mở khi họ đồng ý mức phí.";
      }
    }
    if (published) await disableSampleJobs(admin.id);

    revalidatePath("/admin/tin-tuyen-dung");
    revalidatePath("/admin/cong-tac-vien");
    revalidatePath("/viec-lam");
    revalidatePath("/app/tin-tuyen-dung");
    revalidatePath("/app/cong-tac-vien", "layout");
    return { id: saved.id, published };
  });
  if (result.ok) result.message = message;
  return result;
}
