import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { isCandidateSegment, isCareerLevel, type CandidateSegment, type CareerLevel } from "@/lib/cv-classify";
import { startOfVnDay } from "@/lib/format";
import { poolState, TALENT_POOL_SCOPE, type PoolFilter, type PoolState, type SeekingKey } from "@/lib/talent-pool";

/**
 * Đọc dữ liệu kho ứng viên. Module nội bộ: không hàm nào tự kiểm tra quyền, nơi gọi phải kiểm tra. Danh sách cho quản trị
 * viên chỉ có lựa chọn không định danh; phần nghề nghiệp ra qua `previewTalentProfileAction` (không họ tên, liên hệ; chỉ có
 * hạn mức chống quét), họ tên và liên hệ chỉ ra qua `openTalentProfileAction` (ghi nhật ký trước khi giải mã). Dữ liệu này không dùng cho AI, MCP, chiến dịch gửi tin, nhà tuyển dụng hay cộng tác viên
 * (`tests/unit/talent-pool-isolation.test.ts` canh).
 */

export type OwnTalentPool = {
  seeking: SeekingKey;
  fields: string[];
  provinces: string[];
  state: PoolState;
  joinedAt: Date;
  confirmedAt: Date;
  expiresAt: Date;
  /** Số lần chuyên viên tuyển dụng đã xem họ tên và liên hệ, và lần gần nhất */
  views: number;
  lastViewAt: Date | null;
};

/** Tình trạng tham gia của chính người dùng (trang Kho ứng viên, Chấm CV, Quyền dữ liệu). */
export async function loadOwnTalentPool(userId: string, now: Date = new Date()): Promise<OwnTalentPool | null> {
  const row = await db.talentPoolEntry.findUnique({
    where: { userId },
    select: {
      seeking: true,
      fieldSlugs: true,
      provinceSlugs: true,
      scope: true,
      createdAt: true,
      confirmedAt: true,
      expiresAt: true,
      _count: { select: { views: true } },
      views: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
    },
  });
  if (!row) return null;
  return {
    seeking: row.seeking,
    fields: row.fieldSlugs,
    provinces: row.provinceSlugs,
    state: poolState(row, now),
    joinedAt: row.createdAt,
    confirmedAt: row.confirmedAt,
    expiresAt: row.expiresAt,
    views: row._count.views,
    lastViewAt: row.views[0]?.createdAt ?? null,
  };
}

/**
 * Điều kiện để một dòng được chuyên viên tuyển dụng nhìn thấy và mở: còn hạn, đồng ý đúng phạm vi hiện tại, tài khoản đang
 * hoạt động, còn vai trò ứng viên và còn hồ sơ đã lưu đủ. Danh sách, xem phần nghề nghiệp và xem liên hệ dùng chung điều kiện này.
 */
export function poolVisibleWhere(now: Date): Prisma.TalentPoolEntryWhereInput {
  return {
    expiresAt: { gt: now },
    scope: TALENT_POOL_SCOPE,
    user: { status: "ACTIVE", roles: { some: { role: "CANDIDATE" } }, profile: { is: { isComplete: true } } },
  };
}

export type PoolRow = {
  id: string;
  seeking: SeekingKey;
  fields: string[];
  provinces: string[];
  years: number;
  /** Nhãn phân loại bằng quy tắc của hồ sơ (null: hồ sơ chưa được phân loại) */
  level: CareerLevel | null;
  levelSelf: boolean;
  segment: CandidateSegment | null;
  segmentSelf: boolean;
  joinedAt: string;
  confirmedAt: string;
  expiresAt: string;
  profileUpdatedAt: string | null;
  views: number;
  /** Người đang xem đã từng xem họ tên và liên hệ của hồ sơ này */
  openedByMe: boolean;
};

export const POOL_PAGE_SIZE = 20;

/**
 * Mốc thời gian đưa sang danh sách chỉ chính xác tới ngày (giờ Việt Nam): mốc tới mili giây trùng với thời điểm lưu hồ sơ
 * hay bản ghi đồng ý, ghép được với nguồn khác để đoán ra người trước khi mở hồ sơ.
 */
const day = (d: Date) => startOfVnDay(d).toISOString();

/** Danh sách cho Admin › Kho ứng viên: mới đồng ý hoặc gia hạn trước. Không có tên, liên hệ hay nội dung hồ sơ. */
export async function listTalentPool(
  filter: PoolFilter,
  page: number,
  viewerId: string,
  /** Phân loại hồ sơ đang bật (loadCvImportGate().classify): tắt thì không lọc theo nhãn và không trả nhãn ra */
  labels: boolean,
  now: Date = new Date(),
): Promise<{ rows: PoolRow[]; total: number }> {
  const level = labels ? filter.level : null;
  const segment = labels ? filter.segment : null;
  const where: Prisma.TalentPoolEntryWhereInput = {
    ...poolVisibleWhere(now),
    ...(filter.seeking ? { seeking: filter.seeking } : {}),
    ...(filter.field ? { fieldSlugs: { has: filter.field } } : {}),
    // Người để trống nơi làm việc là "đâu cũng được" nên khớp mọi tỉnh
    ...(filter.province
      ? { OR: [{ provinceSlugs: { has: filter.province } }, { provinceSlugs: { isEmpty: true } }] }
      : {}),
  };
  if (level || segment) {
    // Ghép thêm điều kiện nhãn phân loại vào điều kiện "còn hồ sơ đầy đủ" của poolVisibleWhere
    const visible = poolVisibleWhere(now).user as Prisma.UserWhereInput;
    where.user = {
      ...visible,
      profile: {
        is: {
          isComplete: true,
          ...(level ? { level } : {}),
          ...(segment ? { segment } : {}),
          // Người đã chọn không phân loại thì không có nhãn nào để lọc
          classifyOff: false,
        },
      },
    };
  }
  const [rows, total] = await Promise.all([
    db.talentPoolEntry.findMany({
      where,
      orderBy: [{ confirmedAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * POOL_PAGE_SIZE,
      take: POOL_PAGE_SIZE,
      select: {
        id: true,
        seeking: true,
        fieldSlugs: true,
        provinceSlugs: true,
        createdAt: true,
        confirmedAt: true,
        expiresAt: true,
        user: {
          select: {
            profile: {
              select: {
                yearsExperience: true,
                updatedAt: true,
                level: true,
                levelSelf: true,
                segment: true,
                segmentSelf: true,
                classifyOff: true,
              },
            },
          },
        },
        _count: { select: { views: true } },
        views: { where: { viewerId }, take: 1, select: { id: true } },
      },
    }),
    db.talentPoolEntry.count({ where }),
  ]);
  return {
    total,
    rows: rows.map((r) => {
      const p = r.user.profile;
      const shown = labels && p && !p.classifyOff;
      return {
        id: r.id,
        seeking: r.seeking,
        fields: r.fieldSlugs,
        provinces: r.provinceSlugs,
        years: r.user.profile?.yearsExperience ?? 0,
        level: shown && isCareerLevel(p.level) ? p.level : null,
        levelSelf: shown ? p.levelSelf : false,
        segment: shown && isCandidateSegment(p.segment) ? p.segment : null,
        segmentSelf: shown ? p.segmentSelf : false,
        joinedAt: day(r.createdAt),
        confirmedAt: day(r.confirmedAt),
        expiresAt: day(r.expiresAt),
        profileUpdatedAt: r.user.profile ? day(r.user.profile.updatedAt) : null,
        views: r._count.views,
        openedByMe: r.views.length > 0,
      };
    }),
  };
}

/** Mã hành động của nhật ký kiểm toán khi xem họ tên và liên hệ của một hồ sơ trong kho (giữ mã cũ "profile.open"). */
export const POOL_OPEN_ACTION = "talentpool.profile.open";

/**
 * Số lượt một quản trị viên đã xem họ tên và liên hệ hôm nay (giờ Việt Nam), để so với hạn mức ngày; truyền `action` khác để
 * đếm loại nhật ký khác của kho. Đếm trên nhật ký kiểm toán chứ không trên `TalentPoolAccess`: dòng đó bị xoá cùng mục khi ứng viên rời kho, đếm ở đó thì lượt đã dùng được trả lại.
 */
export async function poolViewsToday(
  viewerId: string,
  now: Date = new Date(),
  client: Pick<Prisma.TransactionClient, "auditLog"> = db,
  action: string = POOL_OPEN_ACTION,
): Promise<number> {
  return client.auditLog.count({
    where: { actorId: viewerId, action, createdAt: { gte: startOfVnDay(now) } },
  });
}

/**
 * Mã nhật ký kiểm toán khi đọc phần nghề nghiệp của một hồ sơ (chưa có họ tên, liên hệ). Chỉ là nhật ký nội bộ: không tính
 * vào hạn mức xem liên hệ và không hiện cho ứng viên; hạn mức chống quét của bước này đếm trên chính nhật ký đó.
 */
export const POOL_PREVIEW_ACTION = "talentpool.profile.preview";
