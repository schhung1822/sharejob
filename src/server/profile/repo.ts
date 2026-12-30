import "server-only";
import { db } from "@/lib/db";
import {
  currentKeyVersion,
  decryptJson,
  decryptOptional,
  encrypt,
  encryptJson,
  nameTokens,
  phoneHash,
  emailHash,
  normalizePhone,
} from "@/lib/crypto";
import type { StoredClassification } from "@/lib/cv-classify";
import { profileCompleteness, yearsOfExperience, type Profile, type ProfileData } from "./schema";

/**
 * Đọc/ghi hồ sơ ứng viên (mã hoá). Module này KHÔNG được import từ src/server/ai/**.
 */

export type LoadedProfile = Profile & {
  id: string;
  avatar: string | null;
  completeness: number;
  isComplete: boolean;
  updatedAt: Date;
  fields: Array<{ id: string; name: string; slug: string }>;
};

export async function getProfile(userId: string): Promise<LoadedProfile | null> {
  const p = await db.candidateProfile.findUnique({
    where: { userId },
    include: { fields: { include: { field: true } } },
  });
  if (!p) return null;
  const data = decryptJson<ProfileData>(p.dataEnc) ?? {
    targetTitle: "",
    links: { linkedin: "", portfolio: "", github: "" },
    education: [],
    experience: [],
    projects: [],
    skills: [],
    languages: [],
    certificates: [],
    activities: [],
  };
  return {
    ...data,
    id: p.id,
    fullName: decryptOptional(p.fullNameEnc) ?? "",
    workEmail: decryptOptional(p.workEmailEnc) ?? "",
    phone: decryptOptional(p.phoneEnc) ?? "",
    city: p.city ?? "",
    birthYear: p.birthYear,
    fieldIds: p.fields.map((f) => f.fieldId),
    fields: p.fields.map((f) => ({ id: f.field.id, name: f.field.name, slug: f.field.slug })),
    avatar: decryptOptional(p.avatarEnc),
    completeness: p.completeness,
    isComplete: p.isComplete,
    updatedAt: p.updatedAt,
  };
}

/**
 * `klass`: nhãn phân loại tính bằng quy tắc lúc lưu (src/lib/cv-classify.ts). Không truyền thì giữ nguyên nhãn đang có
 * (khi việc phân loại chưa mở).
 */
export async function saveProfile(
  userId: string,
  profile: Profile,
  avatar?: string | null,
  klass?: StoredClassification,
) {
  const { fullName, workEmail, phone, city, birthYear, fieldIds, ...rest } = profile;
  const data: ProfileData = rest;
  const completeness = profileCompleteness(profile);
  const schoolIds = Array.from(
    new Set(profile.education.map((e) => e.schoolId).filter((x): x is string => Boolean(x))),
  );
  const validFields = await db.fieldCategory.findMany({ where: { id: { in: fieldIds } }, select: { id: true } });
  // Chỉ liên kết trường ACTIVE hoặc mục chờ duyệt do chính người dùng đề xuất (bỏ qua mục bị từ chối / của người khác).
  const validSchools = await db.school.findMany({
    where: { id: { in: schoolIds }, OR: [{ status: "ACTIVE" }, { status: "PENDING", suggestedBy: userId }] },
    select: { id: true },
  });
  const common = {
    fullNameEnc: encrypt(fullName),
    nameTokens: nameTokens(fullName),
    workEmailEnc: encrypt(workEmail),
    workEmailHash: emailHash(workEmail),
    phoneEnc: encrypt(normalizePhone(phone)),
    phoneHash: phoneHash(phone),
    city: city || null,
    birthYear,
    dataEnc: encryptJson(data),
    completeness,
    isComplete: true,
    yearsExperience: yearsOfExperience(profile.experience),
    keyVersion: currentKeyVersion(),
    ...(avatar !== undefined ? { avatarEnc: avatar ? encrypt(avatar) : null } : {}),
    ...(klass
      ? {
          level: klass.level,
          levelSelf: klass.levelSelf,
          segment: klass.segment,
          segmentSelf: klass.segmentSelf,
          classifyOff: klass.off,
          classifiedAt: new Date(),
        }
      : {}),
  };
  return db.$transaction(async (tx) => {
    const p = await tx.candidateProfile.upsert({
      where: { userId },
      create: { userId, ...common },
      update: common,
    });
    await tx.candidateField.deleteMany({ where: { profileId: p.id } });
    if (validFields.length)
      await tx.candidateField.createMany({ data: validFields.map((f) => ({ profileId: p.id, fieldId: f.id })) });
    await tx.candidateSchool.deleteMany({ where: { profileId: p.id } });
    if (validSchools.length)
      await tx.candidateSchool.createMany({ data: validSchools.map((s) => ({ profileId: p.id, schoolId: s.id })) });
    return p;
  });
}

/** Thông tin liên hệ để gửi tin (giải mã) - chỉ dùng trong module messaging. */
export async function getContact(
  userId: string,
): Promise<{ email: string | null; phone: string | null; name: string | null }> {
  const u = await db.user.findUnique({ where: { id: userId }, include: { profile: true } });
  if (!u) return { email: null, phone: null, name: null };
  return {
    email: decryptOptional(u.profile?.workEmailEnc) ?? decryptOptional(u.emailEnc),
    phone: decryptOptional(u.profile?.phoneEnc),
    name: decryptOptional(u.profile?.fullNameEnc) ?? decryptOptional(u.nameEnc),
  };
}
