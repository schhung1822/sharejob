import "server-only";
import type { Prisma } from "@prisma/client";
import type { AccountRole, RoleResetMethod } from "@/lib/account-role";
import { ActionError } from "@/lib/action";
import { db } from "@/lib/db";
import { subjectRef } from "@/lib/crypto";
import { audit } from "@/server/audit";
import { dropJobAlert } from "@/server/collaborator/job-alert-core";
import { dropTalentPool } from "@/server/talentpool/core";
import { removePayee } from "@/server/collaborator/payout-core";
import { releaseOrphanedApplications } from "@/server/collaborator/release";

/**
 * Quản trị viên cho phép tài khoản đổi vai trò (tài khoản chỉ có một vai trò, người dùng phải liên hệ quản trị viên).
 * Cách làm: **gỡ vai trò hiện có**, người dùng tự chọn lại ở `/chon-vai-tro` như lần đầu - nhờ vậy quản trị viên không
 * chọn thay được vai trò mới, và các điều kiện của vai trò mới (xác nhận đủ 18 tuổi của cộng tác viên, văn bản đã công
 * bố, xác minh số điện thoại, khảo sát) vẫn do chính người dùng thực hiện.
 */

export type RoleResetCheck = {
  roles: AccountRole[];
  /** Lý do chưa gỡ được; rỗng = gỡ được */
  blockers: string[];
};

type Client = Prisma.TransactionClient;

export async function checkRoleReset(userId: string, client: Client = db): Promise<RoleResetCheck> {
  const roles = (
    await client.userRole.findMany({ where: { userId }, select: { role: true }, orderBy: { createdAt: "asc" } })
  ).map((r) => r.role);
  const blockers: string[] = [];
  if (roles.includes("EMPLOYER")) {
    // Tin đang hiển thị hoặc chờ duyệt thì người đăng phải còn là doanh nghiệp để sửa, đóng và nhận hồ sơ
    const live = await client.jobPosting.count({
      where: { employer: { ownerId: userId }, status: { in: ["PENDING", "PUBLISHED"] } },
    });
    if (live)
      blockers.push(
        `Còn ${live} tin đang chờ duyệt hoặc đang hiển thị. Gỡ hoặc đóng các tin đó ở Tin tuyển dụng trước.`,
      );
  }
  if (roles.includes("CANDIDATE")) {
    // Rút hồ sơ làm ở khu ứng viên; đổi vai trò xong người dùng không còn vào đó được nên phải rút trước
    const open = await client.jobApplication.count({ where: { applicantId: userId, status: { not: "WITHDRAWN" } } });
    if (open)
      blockers.push(
        `Còn ${open} hồ sơ ứng tuyển chưa rút. Nhờ người dùng rút các hồ sơ đó ở mục Việc đã ứng tuyển trước (sau khi đổi vai trò họ không còn vào mục đó).`,
      );
  }
  if (roles.includes("COLLABORATOR")) {
    // Còn hoa hồng chưa chi thì gỡ vai trò sẽ làm người này không còn thấy khoản của mình
    const owed = await client.placementMilestone.count({
      where: { placement: { collaboratorId: userId }, paidAt: null, cancelledAt: null, payoutVnd: { gt: 0 } },
    });
    if (owed) blockers.push(`Còn ${owed} khoản hoa hồng cộng tác viên chưa chi. Xử lý ở Cộng tác viên trước.`);
  }
  return { roles, blockers };
}

/**
 * Gỡ mọi vai trò của tài khoản. Kiểm tra lại điều kiện trong giao dịch. Với doanh nghiệp của người này: hồ sơ chưa có tin
 * thì xoá (kèm bản rút cam kết nếu đã từng gửi xác minh), hồ sơ còn tin cũ (đã đóng / bị từ chối, chờ hết hạn lưu) thì
 * thu hồi xác minh để người này không còn xem được hồ sơ ứng viên gắn với các tin đó.
 */
export async function resetRoles(input: {
  userId: string;
  actorId: string;
  method: RoleResetMethod;
}): Promise<{ removed: AccountRole[] }> {
  const { userId, actorId, method } = input;
  const removed = await db.$transaction(async (tx) => {
    // Khoá hàng người dùng: một yêu cầu chọn vai trò đang chạy song song phải chờ xong rồi mới bị gỡ
    await tx.user.update({ where: { id: userId }, data: { activeRole: null } });
    const check = await checkRoleReset(userId, tx);
    if (!check.roles.length) throw new ActionError("Tài khoản này chưa có vai trò nào để gỡ.");
    if (check.blockers.length) throw new ActionError(check.blockers[0]);
    if (check.roles.includes("EMPLOYER")) {
      // Trang giới thiệu công ty (chữ, ảnh công khai) xoá hết, mỗi trang từng gửi duyệt được ghi một bản rút đồng ý
      const pages = await tx.companyProfile.findMany({
        where: { employer: { ownerId: userId } },
        select: { employerId: true, submittedAt: true },
      });
      await tx.companyProfile.deleteMany({ where: { employer: { ownerId: userId } } });
      for (const p of pages)
        if (p.submittedAt)
          await tx.consentRecord.create({
            data: {
              userId,
              subjectRef: subjectRef(userId),
              type: "COMPANY_PAGE_PUBLIC",
              granted: false,
              refId: p.employerId,
              channel: "admin",
            },
          });
      const empty = await tx.employer.findMany({
        where: { ownerId: userId, postings: { none: {} } },
        select: { id: true, submittedAt: true, idSubmittedAt: true, idCheckedAt: true },
      });
      for (const e of empty) {
        await tx.employer.delete({ where: { id: e.id } });
        // Hộ kinh doanh có số CCCD: xoá cùng hồ sơ, ghi rút đồng ý riêng cho số đó
        if (e.idSubmittedAt || e.idCheckedAt)
          await tx.consentRecord.create({
            data: {
              userId,
              subjectRef: subjectRef(userId),
              type: "HOUSEHOLD_ID",
              granted: false,
              refId: e.id,
              channel: "admin",
            },
          });
        // Bản rút cam kết do quản trị viên thực hiện: kênh "admin", không ghi IP / trình duyệt của quản trị viên vào bằng chứng của người dùng
        if (e.submittedAt)
          await tx.consentRecord.create({
            data: {
              userId,
              subjectRef: subjectRef(userId),
              type: "EMPLOYER_COMMITMENT",
              granted: false,
              refId: e.id,
              channel: "admin",
            },
          });
      }
      // Hồ sơ còn tin: dữ liệu CCCD (số, mã băm, dấu vết) cũng xoá, mỗi hồ sơ có dữ liệu được ghi một bản rút đồng ý
      const withId = await tx.employer.findMany({
        where: {
          ownerId: userId,
          OR: [{ idNumberEnc: { not: null } }, { idHash: { not: null } }, { idSubmittedAt: { not: null } }],
        },
        select: { id: true },
      });
      for (const e of withId)
        await tx.consentRecord.create({
          data: {
            userId,
            subjectRef: subjectRef(userId),
            type: "HOUSEHOLD_ID",
            granted: false,
            refId: e.id,
            channel: "admin",
          },
        });
      await tx.employer.updateMany({
        where: { ownerId: userId },
        // Người này không còn là doanh nghiệp để được đối chiếu: mất xác minh, số CCCD của chủ hộ và mã băm xoá hết
        data: {
          verifyStatus: "DRAFT",
          verifiedAt: null,
          verifiedById: null,
          verifyMethod: null,
          reviewedAt: null,
          idNumberEnc: null,
          idHash: null,
          idSubmittedAt: null,
          idCheckedAt: null,
          idExpiresAt: null,
        },
      });
    }
    // Việc đã lưu chỉ dùng ở khu ứng viên: gỡ vai trò thì người này không còn vào đó để bỏ lưu, nên xoá luôn
    if (check.roles.includes("CANDIDATE")) {
      await tx.savedJob.deleteMany({ where: { userId } });
      // Kho ứng viên chỉ dành cho vai trò ứng viên: ra khỏi kho và ghi bản rút đồng ý (kênh "admin")
      await dropTalentPool(tx, userId, "admin");
    }
    if (check.roles.includes("COLLABORATOR")) {
      // Tài khoản ngân hàng nhận hoa hồng: không còn mục đích giữ, xoá và ghi bản rút đồng ý (kênh "admin")
      await removePayee(tx, userId, "admin");
      // Tiêu chí theo dõi việc: xoá trước hồ sơ chương trình để ghi được bản rút đồng ý nhận email
      await dropJobAlert(tx, userId, "admin");
      // Rời chương trình cộng tác viên: xoá hồ sơ chương trình, link và các lượt giới thiệu (khoản đã chốt vẫn giữ)
      const program = await tx.collaborator.deleteMany({ where: { userId } });
      if (program.count)
        await tx.consentRecord.create({
          data: {
            userId,
            subjectRef: subjectRef(userId),
            type: "COLLABORATOR_PROGRAM",
            granted: false,
            channel: "admin",
            refId: "program",
          },
        });
      // Danh tính cộng tác viên (họ tên + số CCCD) xoá ngay khi gỡ vai trò: không còn mục đích giữ
      const res = await tx.collaboratorIdentity.deleteMany({ where: { userId } });
      if (res.count)
        await tx.consentRecord.create({
          data: {
            userId,
            subjectRef: subjectRef(userId),
            type: "COLLABORATOR_ID",
            granted: false,
            refId: "collaborator",
            channel: "admin",
          },
        });
    }
    await tx.userRole.deleteMany({ where: { userId } });
    // Vai trò đã mở thêm mà chưa xác nhận cũng bỏ: người dùng chọn lại từ đầu như tài khoản mới
    await tx.user.update({ where: { id: userId }, data: { grantedRoles: [] } });
    return check.roles;
  });
  // Hồ sơ tuyển hộ đang chờ duyệt không còn người giới thiệu thì chuyển cho nhà tuyển dụng
  if (removed.includes("COLLABORATOR")) await releaseOrphanedApplications();
  // Nhật ký chỉ ghi vai trò đã gỡ và cách xác nhận, không có lời nhắn hay thông tin liên hệ
  await audit({
    actorId,
    action: "user.role.reset",
    targetType: "user",
    targetId: userId,
    meta: { removed, method },
  });
  return { removed };
}
