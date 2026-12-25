import "server-only";
import { cache } from "react";
import {
  PERK_LABELS,
  SOCIALS,
  WORK_MODEL_LABELS,
  companyImageUrl,
  readCompanyContent,
  type CompanyContent,
  type PerkType,
  type SocialKey,
} from "@/lib/company-page";
import { db } from "@/lib/db";
import { employerSizeLabel } from "@/lib/employer-verify";
import { hasDatabase } from "@/lib/runtime";
import { getJobCatalog } from "@/server/jobboard";

/** Trang công ty đã dựng sẵn để hiển thị (khách, bản xem trước của người đăng và của người duyệt dùng chung). */
export type CompanyProfileData = {
  name: string;
  slug: string;
  tagline: string;
  about: string;
  culture: string;
  values: CompanyContent["values"];
  perks: Array<{ type: PerkType; label: string; text: string }>;
  steps: CompanyContent["steps"];
  facts: {
    field: string;
    size: string;
    founded: string;
    provinces: string[];
    office: string;
    time: string;
    model: string;
  };
  website: string;
  socials: Array<{ key: SocialKey; label: string; href: string }>;
  logo: string | null;
  cover: string | null;
  photos: Array<{ id: string; url: string; caption: string; width: number; height: number }>;
};

/**
 * Điều kiện để phần giới thiệu hiện công khai: có bản đã duyệt, doanh nghiệp đang được xác minh, tài khoản người đăng
 * đang hoạt động. Mất xác minh thì phần giới thiệu ẩn ngay (trang chỉ còn danh sách tin). Route ảnh dùng cùng điều kiện.
 */
export const LIVE_PROFILE = {
  liveAt: { not: null },
  employer: { managed: false, verifiedAt: { not: null }, owner: { status: "ACTIVE" } },
} as const;

/** Dựng dữ liệu hiển thị từ một bản nội dung (bản đã duyệt hoặc bản nháp để xem trước). */
export async function buildCompanyProfile(
  employer: { id: string; name: string; slug: string },
  content: CompanyContent,
): Promise<CompanyProfileData> {
  const ids = content.photos.map((p) => p.id);
  const [catalog, sizes] = await Promise.all([
    getJobCatalog(),
    ids.length
      ? db.companyImage.findMany({
          where: { employerId: employer.id, id: { in: ids } },
          select: { id: true, width: true, height: true },
        })
      : [],
  ]);
  const sizeOf = new Map(sizes.map((s) => [s.id, s]));
  return {
    name: employer.name,
    slug: employer.slug,
    tagline: content.tagline,
    about: content.about,
    culture: content.culture,
    values: content.values,
    perks: content.perks.map((p) => ({ type: p.type, label: PERK_LABELS[p.type], text: p.text })),
    steps: content.steps,
    facts: {
      field: catalog.fields.find((f) => f.slug === content.fieldSlug)?.name ?? "",
      size: employerSizeLabel(content.sizeBand) ?? "",
      founded: content.foundedYear ? String(content.foundedYear) : "",
      provinces: content.provinceSlugs.flatMap((s) => catalog.provinces.find((p) => p.slug === s)?.name ?? []),
      office: content.office,
      time: content.workingTime,
      model: content.workModel ? WORK_MODEL_LABELS[content.workModel] : "",
    },
    website: content.website,
    socials: SOCIALS.flatMap((s) => (content[s.key] ? [{ key: s.key, label: s.label, href: content[s.key] }] : [])),
    logo: content.logoId ? companyImageUrl(content.logoId) : null,
    cover: content.coverId ? companyImageUrl(content.coverId) : null,
    photos: content.photos.flatMap((p) => {
      const size = sizeOf.get(p.id);
      return size ? [{ ...p, url: companyImageUrl(p.id), width: size.width, height: size.height }] : [];
    }),
  };
}

const findLive = cache(async (slug: string) => {
  if (!hasDatabase() || !/^[a-z0-9-]{1,100}$/.test(slug)) return null;
  const row = await db.companyProfile.findFirst({
    where: { ...LIVE_PROFILE, employer: { ...LIVE_PROFILE.employer, slug } },
    select: { live: true, employer: { select: { id: true, name: true, slug: true } } },
  });
  const content = readCompanyContent(row?.live);
  return row && content ? { employer: row.employer, content } : null;
});

/** Phần giới thiệu đã duyệt của công ty; null khi chưa có (trang chỉ hiện tin đang tuyển). */
export const getLiveCompanyProfile = cache(async (slug: string): Promise<CompanyProfileData | null> => {
  const live = await findLive(slug);
  return live ? buildCompanyProfile(live.employer, live.content) : null;
});

/** Câu giới thiệu ngắn cho thẻ công ty ở trang tin; null khi công ty chưa có trang giới thiệu. */
export async function getCompanyTeaser(slug: string): Promise<{ tagline: string } | null> {
  const live = await findLive(slug);
  return live ? { tagline: live.content.tagline } : null;
}

/** Trang giới thiệu đang hiển thị, để đưa vào sitemap. */
export async function listLiveCompanySlugs(): Promise<string[]> {
  if (!hasDatabase()) return [];
  const rows = await db.companyProfile.findMany({
    where: LIVE_PROFILE,
    select: { employer: { select: { slug: true } } },
    take: 5000,
  });
  return rows.map((r) => r.employer.slug);
}
