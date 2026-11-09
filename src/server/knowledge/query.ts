import "server-only";
import { db } from "@/lib/db";
import { listActiveTemplates } from "@/server/cv/templates-repo";
import { mcpRedis, redisCall } from "@/server/mcp/redis";
import { matchProvince, normalizePhrase, type ProvinceMatch } from "./jd-match";
import {
  companySourceSchema,
  criteriaScopeOf,
  criterionItemSchema,
  guidelineSectionSchema,
  SECTION_KEYS,
  SECTION_LABELS_VI,
  SENIORITIES,
  SENIORITY_LABELS,
  type CriterionItem,
  type GuidelineSection,
  type Seniority,
} from "./schema";

/**
 * Lớp đọc kho tri thức cho MCP. CHỈ đọc bản `PUBLISHED` (ngành: FieldCategory `ACTIVE`).
 * Không đọc bất kỳ dữ liệu ứng viên nào.
 * Danh sách được cache trong tiến trình 60 giây. invalidateKnowledgeCache() xoá cache tiến trình hiện tại và
 * tăng số phiên bản trong Redis → tiến trình khác (web nhiều instance, worker tự xuất bản) thấy thay đổi
 * trong ~1 giây. Không có Redis → tối đa 60 giây.
 */

const CACHE_TTL_MS = 60_000;

export type IndustryRow = { id: string; name: string; slug: string; description: string | null; keywords: string[] };
/** Tỉnh/thành (34 + "Làm việc từ xa") - chỉ bản đang bật. */
export type ProvinceRow = {
  id: string;
  slug: string;
  name: string;
  region: "NORTH" | "CENTRAL" | "SOUTH" | null;
  aliases: string[];
  isRemote: boolean;
};
export type RoleRow = {
  id: string;
  name: string;
  slug: string;
  aliases: string[];
  summary: string | null;
  levels: Seniority[];
  keywords: string[];
  fieldId: string;
  /** Có = soạn từ nhập liệu AI (KnowledgeSource). */
  sourceId: string | null;
  updatedAt: Date;
};
export type CompanyRow = {
  id: string;
  name: string;
  slug: string;
  aliases: string[];
  fieldId: string | null;
  website: string | null;
  size: string | null;
  overview: string | null;
  /** Nơi làm việc (id Province đang bật). Rỗng = chưa rõ. */
  provinceIds: string[];
  sourceId: string | null;
  updatedAt: Date;
};
export type CriteriaScope = "FIELD" | "ROLE" | "COMPANY";
export type CriteriaRow = {
  id: string;
  scope: CriteriaScope;
  fieldId: string | null;
  roleId: string | null;
  companyId: string | null;
  /** Nơi làm việc áp dụng - null = Toàn quốc. */
  provinceId: string | null;
  seniority: Seniority | null;
  title: string;
  summary: string | null;
  items: CriterionItem[];
  keywords: string[];
  sourceId: string | null;
  updatedAt: Date;
};
export type GuidelineRow = {
  id: string;
  fieldId: string | null;
  roleId: string | null;
  seniority: Seniority | null;
  title: string;
  summary: string | null;
  pages: number;
  sections: GuidelineSection[];
  tips: string[];
  pitfalls: string[];
  sampleLines: string[];
  templateSlugs: string[];
  sourceId: string | null;
  updatedAt: Date;
};

type Snapshot = {
  fields: IndustryRow[];
  provinces: ProvinceRow[];
  roles: RoleRow[];
  companies: CompanyRow[];
  criteria: CriteriaRow[];
  guidelines: GuidelineRow[];
};

/* ---------------- cache ---------------- */

type CacheEntry<T> = { at: number; value: Promise<T> };
const g = globalThis as unknown as {
  __knowledgeCache?: Map<string, CacheEntry<unknown>>;
  __knowledgeVersion?: { seen: string | null; checkedAt: number };
};
const cacheStore = (g.__knowledgeCache ??= new Map());
const version = (g.__knowledgeVersion ??= { seen: null, checkedAt: 0 });

const VERSION_KEY = "knowledge:cache:version";
/** Mỗi tiến trình đọc số phiên bản trong Redis tối đa 1 lần/giây. */
const VERSION_CHECK_MS = 1000;

function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cacheStore.get(key) as CacheEntry<T> | undefined;
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
  const value = load();
  const entry = { at: Date.now(), value };
  cacheStore.set(key, entry);
  // Lỗi tải → bỏ entry này (không xoá nhầm entry mới hơn đã thay vào).
  value.catch(() => {
    if (cacheStore.get(key) === entry) cacheStore.delete(key);
  });
  return value;
}

/** Tiến trình khác vừa thay đổi tri thức (số phiên bản trong Redis đổi) → xoá cache tiến trình này. */
async function syncVersion(): Promise<void> {
  const now = Date.now();
  if (now - version.checkedAt < VERSION_CHECK_MS) return;
  version.checkedAt = now;
  const redis = mcpRedis();
  if (!redis) return;
  try {
    const v = await redisCall(redis.get(VERSION_KEY));
    if (v !== version.seen) {
      if (version.seen !== null || v !== null) cacheStore.clear();
      version.seen = v;
    }
  } catch {
    /* Redis lỗi: dùng TTL 60 giây */
  }
}

/** Xoá cache tri thức (gọi sau khi admin xuất bản / sửa / lưu trữ) - cả ở các tiến trình khác qua Redis. */
export function invalidateKnowledgeCache() {
  cacheStore.clear();
  const redis = mcpRedis();
  if (!redis) return;
  void redisCall(redis.incr(VERSION_KEY))
    .then((v) => {
      version.seen = String(v);
    })
    .catch(() => console.error("[knowledge]", "cache_version_bump_failed"));
}

/* ---------------- tải dữ liệu ---------------- */

function asSeniority(s: string | null | undefined): Seniority | null {
  return s && (SENIORITIES as readonly string[]).includes(s) ? (s as Seniority) : null;
}

function parseItems(raw: unknown): CriterionItem[] {
  if (!Array.isArray(raw)) return [];
  const out: CriterionItem[] = [];
  for (const it of raw) {
    const p = criterionItemSchema.safeParse(it);
    if (p.success) out.push(p.data);
  }
  return out;
}

function parseSections(raw: unknown): GuidelineSection[] {
  if (!Array.isArray(raw)) return [];
  const out: GuidelineSection[] = [];
  for (const it of raw) {
    const p = guidelineSectionSchema.safeParse(it);
    if (p.success) out.push(p.data);
  }
  return out;
}

async function loadSnapshot(): Promise<Snapshot> {
  const [fields, provinces, roles, companies, criteria, guidelines] = await Promise.all([
    db.fieldCategory.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, name: true, slug: true, description: true, keywords: true },
      orderBy: [{ order: "asc" }, { name: "asc" }],
    }),
    db.province.findMany({
      where: { isActive: true },
      select: { id: true, slug: true, name: true, region: true, aliases: true, isRemote: true },
      orderBy: [{ order: "asc" }, { name: "asc" }],
    }),
    db.jobRole.findMany({
      where: { status: "PUBLISHED", field: { status: "ACTIVE" } },
      select: {
        id: true,
        name: true,
        slug: true,
        aliases: true,
        summary: true,
        levels: true,
        keywords: true,
        fieldId: true,
        sourceId: true,
        updatedAt: true,
      },
      orderBy: [{ order: "asc" }, { name: "asc" }],
    }),
    db.company.findMany({
      where: { status: "PUBLISHED" },
      select: {
        id: true,
        name: true,
        slug: true,
        aliases: true,
        fieldId: true,
        website: true,
        size: true,
        overview: true,
        provinces: { select: { id: true } },
        sourceId: true,
        updatedAt: true,
      },
      orderBy: { name: "asc" },
    }),
    db.hiringCriteria.findMany({
      where: { status: "PUBLISHED" },
      select: {
        id: true,
        scope: true,
        fieldId: true,
        roleId: true,
        companyId: true,
        provinceId: true,
        seniority: true,
        title: true,
        summary: true,
        items: true,
        keywords: true,
        sourceId: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
    }),
    db.cvGuideline.findMany({
      where: { status: "PUBLISHED" },
      select: {
        id: true,
        fieldId: true,
        roleId: true,
        seniority: true,
        title: true,
        summary: true,
        pages: true,
        sections: true,
        tips: true,
        pitfalls: true,
        sampleLines: true,
        templateSlugs: true,
        sourceId: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const fieldIds = new Set(fields.map((f) => f.id));
  const roleIds = new Set(roles.map((r) => r.id));
  const companyIds = new Set(companies.map((c) => c.id));
  const provinceIds = new Set(provinces.map((p) => p.id));

  return {
    fields,
    provinces: provinces.map((p) => ({ ...p, aliases: p.aliases ?? [], isRemote: Boolean(p.isRemote) })),
    roles: roles.map((r) => ({
      ...r,
      levels: r.levels.map(asSeniority).filter((s): s is Seniority => s !== null),
    })),
    companies: companies.map(({ provinces: pv, ...c }) => ({
      ...c,
      fieldId: c.fieldId && fieldIds.has(c.fieldId) ? c.fieldId : null,
      provinceIds: (pv ?? []).map((p) => p.id).filter((id) => provinceIds.has(id)),
    })),
    // Bộ tiêu chí: mọi thực thể được chọn (ngành / vị trí / công ty / tỉnh) phải đang xuất bản/bật.
    // Phạm vi suy ra từ lựa chọn cụ thể nhất (criteriaScopeOf), không tin cột `scope` cũ.
    criteria: criteria
      .filter(
        (c) =>
          Boolean(c.fieldId || c.roleId || c.companyId) &&
          (!c.fieldId || fieldIds.has(c.fieldId)) &&
          (!c.roleId || roleIds.has(c.roleId)) &&
          (!c.companyId || companyIds.has(c.companyId)) &&
          (!c.provinceId || provinceIds.has(c.provinceId)),
      )
      .map((c) => ({
        ...c,
        scope: criteriaScopeOf(c),
        provinceId: c.provinceId ?? null,
        seniority: asSeniority(c.seniority),
        items: parseItems(c.items),
      }))
      .filter((c) => c.items.length > 0),
    guidelines: guidelines
      .filter((gl) => (gl.roleId ? roleIds.has(gl.roleId) : Boolean(gl.fieldId && fieldIds.has(gl.fieldId))))
      .map((gl) => ({ ...gl, seniority: asSeniority(gl.seniority), sections: parseSections(gl.sections) }))
      .filter((gl) => gl.sections.length > 0),
  };
}

async function snapshot(): Promise<Snapshot> {
  await syncVersion();
  return cached("snapshot", loadSnapshot);
}

/* ---------------- tìm theo tên / slug / alias ---------------- */

type Named = { name: string; slug: string; aliases?: string[] };

function tokenSet(s: string): Set<string> {
  return new Set(normalizePhrase(s).split(" ").filter(Boolean));
}

function overlap(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const t of a) if (b.has(t)) n++;
  return n / Math.max(a.size, b.size);
}

/** Điểm khớp 0-100 giữa chuỗi tìm và 1 thực thể (slug/tên/alias, không dấu, gần đúng đơn giản). */
export function nameMatchScore(item: Named, ref: string): number {
  const r = normalizePhrase(ref);
  if (!r) return 0;
  const slugRef = ref.trim().toLowerCase();
  if (item.slug === slugRef || normalizePhrase(item.slug.replace(/-/g, " ")) === r) return 100;
  const names = [item.name, ...(item.aliases ?? [])].map(normalizePhrase).filter(Boolean);
  if (names[0] === r) return 95;
  if (names.slice(1).includes(r)) return 90;
  let best = 0;
  const refTokens = new Set(r.split(" "));
  for (const n of names) {
    if (` ${n} `.includes(` ${r} `) || ` ${r} `.includes(` ${n} `)) {
      const ratio = Math.min(n.length, r.length) / Math.max(n.length, r.length);
      best = Math.max(best, 60 + Math.round(ratio * 25));
    }
    // Gần đúng: gần như mọi từ trùng nhau (vd thiếu/đảo 1 từ trong tên dài)
    const o = overlap(refTokens, new Set(n.split(" ")));
    if (o >= 0.8) best = Math.max(best, Math.round(o * 70));
  }
  return best;
}

export function resolveByName<T extends Named>(items: T[], ref: string): { item: T | null; suggestions: T[] } {
  const scored = items
    .map((item) => ({ item, score: nameMatchScore(item, ref) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const top = scored[0];
  if (top && top.score >= 50) return { item: top.item, suggestions: [] };
  // gợi ý: có chung ít nhất 1 từ
  const refTokens = tokenSet(ref);
  const suggestions = items
    .map((item) => ({
      item,
      score: Math.max(...[item.name, ...(item.aliases ?? [])].map((n) => overlap(refTokens, tokenSet(n)))),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((x) => x.item);
  return { item: null, suggestions };
}

export async function findIndustry(ref: string) {
  return resolveByName((await snapshot()).fields, ref);
}

export async function findRole(ref: string) {
  return resolveByName((await snapshot()).roles, ref);
}

export async function findCompany(ref: string) {
  return resolveByName((await snapshot()).companies, ref);
}

/** Danh sách tỉnh/thành đang bật (theo thứ tự admin đặt). */
export async function listProvinces(): Promise<ProvinceRow[]> {
  return (await snapshot()).provinces;
}

/**
 * Phân giải khu vực người dùng nói: "hcm", "Sài Gòn", "Bình Dương" → TP. Hồ Chí Minh; "remote", "từ xa" → Làm việc
 * từ xa; "toàn quốc" → `nationwide` (không giới hạn khu vực).
 */
export async function findProvince(text: string): Promise<ProvinceMatch<ProvinceRow>> {
  return matchProvince((await snapshot()).provinces, text);
}

export async function getIndustry(id: string | null | undefined): Promise<IndustryRow | null> {
  if (!id) return null;
  return (await snapshot()).fields.find((f) => f.id === id) ?? null;
}

/* ---------------- danh sách ---------------- */

export type IndustrySummary = IndustryRow & { roles: number; companies: number; criteria: number; guidelines: number };

/** Ngành có ≥ 1 mục tri thức đã xuất bản. Nếu chưa ngành nào có dữ liệu → trả mọi ngành ACTIVE (đếm 0). */
export async function listIndustries(): Promise<{ items: IndustrySummary[]; hasKnowledge: boolean }> {
  const s = await snapshot();
  const count = (ids: Array<string | null>) => {
    const m = new Map<string, number>();
    for (const id of ids) if (id) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  };
  const roleField = new Map(s.roles.map((r) => [r.id, r.fieldId]));
  const companyField = new Map(s.companies.map((c) => [c.id, c.fieldId]));
  const roles = count(s.roles.map((r) => r.fieldId));
  const companies = count(s.companies.map((c) => c.fieldId));
  const criteria = count(
    s.criteria.map(
      (c) =>
        c.fieldId ??
        (c.roleId ? (roleField.get(c.roleId) ?? null) : c.companyId ? (companyField.get(c.companyId) ?? null) : null),
    ),
  );
  const guidelines = count(
    s.guidelines.map((gl) => gl.fieldId ?? (gl.roleId ? (roleField.get(gl.roleId) ?? null) : null)),
  );
  const all = s.fields.map((f) => ({
    ...f,
    roles: roles.get(f.id) ?? 0,
    companies: companies.get(f.id) ?? 0,
    criteria: criteria.get(f.id) ?? 0,
    guidelines: guidelines.get(f.id) ?? 0,
  }));
  const withData = all.filter((f) => f.roles + f.companies + f.criteria + f.guidelines > 0);
  return withData.length ? { items: withData, hasKnowledge: true } : { items: all, hasKnowledge: false };
}

function matchesQuery(texts: string[], query: string): boolean {
  const q = normalizePhrase(query);
  if (!q) return true;
  const hay = ` ${texts.map(normalizePhrase).join(" | ")} `;
  if (hay.includes(q)) return true;
  // mọi từ của truy vấn đều có mặt
  return q.split(" ").every((t) => hay.includes(` ${t} `) || (t.length >= 4 && hay.includes(t)));
}

export async function listRoles(opts: { fieldId?: string | null; query?: string | null; limit: number }) {
  const s = await snapshot();
  const q = opts.query?.trim();
  let items = s.roles.filter((r) => !opts.fieldId || r.fieldId === opts.fieldId);
  if (q) {
    items = items
      .filter((r) => matchesQuery([r.name, r.slug, ...r.aliases, ...r.keywords], q))
      .sort((a, b) => nameMatchScore(b, q) - nameMatchScore(a, q));
  }
  const fieldName = new Map(s.fields.map((f) => [f.id, f.name]));
  return {
    total: items.length,
    items: items.slice(0, opts.limit).map((r) => ({ ...r, fieldName: fieldName.get(r.fieldId) ?? "" })),
  };
}

function provinceNames(s: Snapshot, ids: string[]): string[] {
  const byId = new Map(s.provinces.map((p) => [p.id, p.name]));
  return ids.map((id) => byId.get(id)).filter((n): n is string => Boolean(n));
}

export async function searchCompanies(opts: {
  fieldId?: string | null;
  /** Lọc công ty có nơi làm việc tại tỉnh/thành này (công ty chưa rõ nơi làm việc bị loại). */
  provinceId?: string | null;
  query?: string | null;
  limit: number;
}) {
  const s = await snapshot();
  const q = opts.query?.trim();
  let items = s.companies.filter(
    (c) =>
      (!opts.fieldId || c.fieldId === opts.fieldId) && (!opts.provinceId || c.provinceIds.includes(opts.provinceId)),
  );
  if (q) {
    items = items
      .filter((c) => matchesQuery([c.name, c.slug, ...c.aliases], q))
      .sort((a, b) => nameMatchScore(b, q) - nameMatchScore(a, q));
  }
  const fieldName = new Map(s.fields.map((f) => [f.id, f.name]));
  return {
    total: items.length,
    totalInKb: s.companies.length,
    items: items.slice(0, opts.limit).map((c) => ({
      ...c,
      fieldName: c.fieldId ? (fieldName.get(c.fieldId) ?? null) : null,
      provinces: provinceNames(s, c.provinceIds),
    })),
  };
}

export async function getCompanyProfile(id: string) {
  const row = await db.company.findFirst({
    where: { id, status: "PUBLISHED" },
    select: {
      id: true,
      name: true,
      slug: true,
      aliases: true,
      fieldId: true,
      website: true,
      size: true,
      overview: true,
      culture: true,
      hiringProcess: true,
      notes: true,
      sources: true,
      sourceId: true,
      updatedAt: true,
    },
  });
  if (!row) return null;
  // Từng nguồn một: 1 nguồn sai dạng (dữ liệu cũ) không làm mất các nguồn hợp lệ còn lại.
  const sources = (Array.isArray(row.sources) ? row.sources : []).flatMap((x) => {
    const p = companySourceSchema.safeParse(x);
    return p.success ? [p.data] : [];
  });
  const s = await snapshot();
  const field = row.fieldId ? (s.fields.find((f) => f.id === row.fieldId) ?? null) : null;
  // Nơi làm việc lấy từ snapshot (đã lọc tỉnh đang bật)
  const provinceIds = s.companies.find((c) => c.id === row.id)?.provinceIds ?? [];
  return {
    ...row,
    fieldName: field?.name ?? null,
    provinceIds,
    provinces: provinceNames(s, provinceIds),
    sources: sources.slice(0, 10),
  };
}

/* ---------------- tiêu chí ---------------- */

export const SCOPE_RANK: Record<CriteriaScope, number> = { FIELD: 0, ROLE: 1, COMPANY: 2 };
const KIND_RANK: Record<CriterionItem["kind"], number> = { must: 0, nice: 1, redflag: 2 };

export type CriteriaGroup = {
  scope: CriteriaScope;
  /** Tên ngành / vị trí / công ty. */
  name: string;
  seniority: Seniority | null;
  /** Tên tỉnh/thành áp dụng - null/không có = Toàn quốc. */
  location?: string | null;
  /** Bộ công ty có gắn vị trí (cụ thể hơn bộ chung của công ty). */
  hasRole?: boolean;
  items: CriterionItem[];
};

export type MergedCriterion = CriterionItem & {
  source: { scope: CriteriaScope; name: string; seniority: Seniority | null; location: string | null };
};

/**
 * Độ cụ thể: công ty (có gắn vị trí > chung của công ty) > vị trí > ngành, rồi đúng tỉnh > toàn quốc, rồi đúng cấp
 * bậc > mọi cấp.
 */
export function criteriaSpecificity(
  scope: CriteriaScope,
  hasLocation: boolean,
  seniority: Seniority | null,
  hasRole = false,
): number {
  return SCOPE_RANK[scope] * 8 + (scope === "COMPANY" && hasRole ? 4 : 0) + (hasLocation ? 2 : 0) + (seniority ? 1 : 0);
}

/**
 * Gộp tiêu chí ngành → vị trí → công ty (thuần, để test).
 * - Khử trùng theo tên tiêu chí chuẩn hoá (không dấu): bản cụ thể hơn thắng (công ty > vị trí > ngành; đúng tỉnh >
 *   toàn quốc; có cấp bậc > mọi cấp); từ khoá được gộp.
 * - Sắp: số sao giảm dần → bắt buộc trước điểm cộng trước cần tránh → cụ thể hơn trước.
 */
export function mergeCriteria(groups: CriteriaGroup[]): MergedCriterion[] {
  const byLabel = new Map<string, { item: MergedCriterion; spec: number }>();
  for (const gr of groups) {
    const location = gr.location ?? null;
    const spec = criteriaSpecificity(gr.scope, Boolean(location), gr.seniority, Boolean(gr.hasRole));
    for (const it of gr.items) {
      const key = normalizePhrase(it.label);
      if (!key) continue;
      const cur = byLabel.get(key);
      const candidate: MergedCriterion = {
        ...it,
        source: { scope: gr.scope, name: gr.name, seniority: gr.seniority, location },
      };
      if (!cur) {
        byLabel.set(key, { item: candidate, spec });
        continue;
      }
      const [winner, loser] = spec > cur.spec ? [candidate, cur.item] : [cur.item, candidate];
      const keywords = Array.from(new Set([...winner.keywords, ...loser.keywords])).slice(0, 15);
      byLabel.set(key, { item: { ...winner, keywords }, spec: Math.max(spec, cur.spec) });
    }
  }
  return Array.from(byLabel.values())
    .sort(
      (a, b) =>
        b.item.importance - a.item.importance || KIND_RANK[a.item.kind] - KIND_RANK[b.item.kind] || b.spec - a.spec,
    )
    .map((x) => x.item);
}

/** Chọn bộ tiêu chí theo cấp bậc: có cấp → bản mọi cấp + bản đúng cấp; không cấp → bản mọi cấp (không có thì lấy hết). */
export function pickBySeniority<T extends { seniority: Seniority | null }>(
  rows: T[],
  seniority?: Seniority | null,
): T[] {
  if (seniority) return rows.filter((r) => !r.seniority || r.seniority === seniority);
  const generic = rows.filter((r) => !r.seniority);
  return generic.length ? generic : rows;
}

/**
 * Bộ tiêu chí có áp dụng cho yêu cầu không (chưa xét tỉnh và cấp bậc - lọc riêng). null = áp dụng cho mọi giá trị.
 * - Bộ gắn công ty / vị trí chỉ áp dụng đúng công ty / vị trí đó.
 * - Bộ gắn vị trí khớp → ngành mặc nhiên khớp.
 * - Chỉ hỏi theo công ty (không rõ ngành) → mọi bộ riêng của công ty (không gắn vị trí) đều áp dụng.
 * - Còn lại: ngành của bộ phải trùng ngành yêu cầu (bộ công ty cũ chưa có ngành → áp dụng).
 */
export function criteriaApplies(
  c: { fieldId: string | null; roleId: string | null; companyId: string | null },
  req: { fieldId: string | null; roleId: string | null; companyId: string | null; fieldKnown: boolean },
): boolean {
  if (c.companyId && c.companyId !== req.companyId) return false;
  if (c.roleId && c.roleId !== req.roleId) return false;
  if (c.roleId) return true;
  if (c.companyId && !req.fieldKnown) return true;
  if (!c.fieldId) return Boolean(c.companyId);
  return c.fieldId === req.fieldId;
}

export type CriteriaSetInfo = {
  scope: CriteriaScope;
  name: string;
  seniority: Seniority | null;
  /** Tên tỉnh/thành áp dụng - null = Toàn quốc. */
  location: string | null;
  title: string;
  summary: string | null;
  sourceId: string | null;
  updatedAt: Date;
};

export type MergedCriteriaResult = {
  items: MergedCriterion[];
  sets: CriteriaSetInfo[];
  keywords: string[];
  /** Khu vực đã dùng để lọc (null = chỉ tiêu chí toàn quốc). */
  location: { id: string; name: string; isRemote: boolean } | null;
  /** Tỉnh/thành khác có bộ tiêu chí riêng cho cùng ngành/vị trí/công ty (gợi ý hỏi khu vực). */
  otherLocations: string[];
};

/**
 * Tiêu chí gộp cho ngành / vị trí / công ty (id đã phân giải) × khu vực × cấp bậc. Ngành mặc định = ngành của vị
 * trí (không có vị trí thì ngành của công ty).
 * Khu vực: có `provinceId` → bộ toàn quốc + bộ riêng tỉnh đó; không có → chỉ bộ toàn quốc.
 */
export async function getMergedCriteria(opts: {
  fieldId?: string | null;
  roleId?: string | null;
  companyId?: string | null;
  provinceId?: string | null;
  seniority?: Seniority | null;
}): Promise<MergedCriteriaResult> {
  const s = await snapshot();
  const role = opts.roleId ? s.roles.find((r) => r.id === opts.roleId) : undefined;
  const company = opts.companyId ? s.companies.find((c) => c.id === opts.companyId) : undefined;
  const fieldId = opts.fieldId ?? role?.fieldId ?? (role ? null : (company?.fieldId ?? null));
  const field = fieldId ? s.fields.find((f) => f.id === fieldId) : undefined;
  const province = opts.provinceId ? s.provinces.find((p) => p.id === opts.provinceId) : undefined;
  const provinceName = new Map(s.provinces.map((p) => [p.id, p.name]));
  const empty: MergedCriteriaResult = {
    items: [],
    sets: [],
    keywords: [],
    location: province ? { id: province.id, name: province.name, isRemote: province.isRemote } : null,
    otherLocations: [],
  };
  if (!field && !role && !company) return empty;

  const req = {
    fieldId: field?.id ?? null,
    roleId: role?.id ?? null,
    companyId: company?.id ?? null,
    fieldKnown: Boolean(opts.fieldId || role),
  };
  const applicable = s.criteria.filter((c) => criteriaApplies(c, req));
  const inLocation = applicable.filter((c) => !c.provinceId || c.provinceId === province?.id);
  const otherLocations = Array.from(
    new Set(
      applicable
        .filter((c) => c.provinceId && c.provinceId !== province?.id)
        .map((c) => (c.provinceId ? (provinceName.get(c.provinceId) ?? "") : "")),
    ),
  ).filter(Boolean);

  const nameOf = (c: CriteriaRow): string => {
    if (c.scope === "COMPANY")
      return c.roleId && role ? `${company?.name ?? ""} · ${role.name}` : (company?.name ?? "");
    if (c.scope === "ROLE") return role?.name ?? "";
    return s.fields.find((f) => f.id === c.fieldId)?.name ?? field?.name ?? "";
  };

  const rows = (["FIELD", "ROLE", "COMPANY"] as const)
    .flatMap((scope) =>
      pickBySeniority(
        inLocation.filter((c) => c.scope === scope),
        opts.seniority,
      ),
    )
    .map((row) => ({
      row,
      name: nameOf(row),
      location: row.provinceId ? (provinceName.get(row.provinceId) ?? null) : null,
    }))
    // chung → riêng (ngành → vị trí → công ty; toàn quốc → tỉnh; mọi cấp → đúng cấp)
    .sort(
      (a, b) =>
        criteriaSpecificity(a.row.scope, Boolean(a.location), a.row.seniority, Boolean(a.row.roleId)) -
        criteriaSpecificity(b.row.scope, Boolean(b.location), b.row.seniority, Boolean(b.row.roleId)),
    );

  const items = mergeCriteria(
    rows.map(({ row, name, location }) => ({
      scope: row.scope,
      name,
      seniority: row.seniority,
      location,
      hasRole: Boolean(row.roleId),
      items: row.items,
    })),
  );
  const keywords = Array.from(new Set(rows.flatMap(({ row }) => row.keywords))).slice(0, 40);
  return {
    ...empty,
    items,
    sets: rows.map(({ row, name, location }) => ({
      scope: row.scope,
      name,
      seniority: row.seniority,
      location,
      title: row.title,
      summary: row.summary,
      sourceId: row.sourceId,
      updatedAt: row.updatedAt,
    })),
    keywords,
    otherLocations,
  };
}

/* ---------------- nhu cầu tìm việc (nhãn thực thể) ---------------- */

export type InterestEntityKind = "FIELD" | "ROLE" | "COMPANY" | "PROVINCE" | "SENIORITY";

/**
 * Lọc id về thực thể có thật trong danh mục (đã xuất bản / đang bật) + nhãn hiện tại. Id lạ bị bỏ - bảo đảm chỉ
 * ghi nhận thực thể đã chuẩn hoá, không bao giờ ghi câu chữ người dùng gửi.
 */
export async function catalogLabels(input: {
  fieldIds?: Array<string | null | undefined>;
  roleIds?: Array<string | null | undefined>;
  companyIds?: Array<string | null | undefined>;
  provinceIds?: Array<string | null | undefined>;
  seniorities?: Array<string | null | undefined>;
}): Promise<Array<{ kind: InterestEntityKind; refId: string; label: string }>> {
  const s = await snapshot();
  const out: Array<{ kind: InterestEntityKind; refId: string; label: string }> = [];
  const add = (
    kind: InterestEntityKind,
    ids: Array<string | null | undefined> | undefined,
    list: Array<{ id: string; name: string }>,
  ) => {
    const byId = new Map(list.map((x) => [x.id, x.name]));
    for (const id of ids ?? []) {
      const label = id ? byId.get(id) : undefined;
      if (id && label) out.push({ kind, refId: id, label });
    }
  };
  add("ROLE", input.roleIds, s.roles);
  add("COMPANY", input.companyIds, s.companies);
  add("FIELD", input.fieldIds, s.fields);
  add("PROVINCE", input.provinceIds, s.provinces);
  for (const lv of input.seniorities ?? []) {
    const sen = asSeniority(lv);
    if (sen) out.push({ kind: "SENIORITY", refId: sen, label: SENIORITY_LABELS[sen] });
  }
  return out;
}

/* ---------------- bố cục CV ---------------- */

export type GuidelineMatch =
  "role_seniority" | "role" | "field_seniority" | "field" | "role_other" | "field_other" | "default";

const DEFAULT_SECTION_TIPS: Record<(typeof SECTION_KEYS)[number], string> = {
  summary: "2-3 câu: bạn là ai, thế mạnh chính liên quan JD, mục tiêu ngắn hạn. Không viết chung chung.",
  experience: "Mới nhất lên đầu. Mỗi vị trí 3-5 gạch đầu dòng bắt đầu bằng động từ mạnh, có kết quả đo được.",
  projects: "Dự án liên quan JD: vai trò, công nghệ/công cụ, kết quả cụ thể.",
  education: "Trường, chuyên ngành, thời gian. Ghi GPA nếu tốt và còn mới ra trường.",
  skills: "Nhóm kỹ năng theo loại; ưu tiên kỹ năng JD yêu cầu, dùng đúng tên công cụ.",
  certificates: "Chứng chỉ còn hiệu lực, liên quan vị trí; ghi đơn vị cấp và năm.",
  languages: "Ngoại ngữ kèm mức độ hoặc điểm chứng chỉ (IELTS, TOEIC...).",
  activities: "Hoạt động thể hiện kỹ năng mềm hoặc liên quan ngành; bỏ nếu CV đã đủ dài.",
};

/** Bố cục mặc định khi kho chưa có bố cục riêng. */
export function defaultGuideline(seniority?: Seniority | null): GuidelineRow {
  const early = seniority === "intern" || seniority === "fresher";
  const order: Array<(typeof SECTION_KEYS)[number]> = early
    ? ["summary", "education", "projects", "skills", "experience", "activities", "certificates", "languages"]
    : ["summary", "experience", "projects", "skills", "education", "certificates", "languages", "activities"];
  const required = new Set(
    early ? ["summary", "education", "skills"] : ["summary", "experience", "skills", "education"],
  );
  const senior = seniority === "senior" || seniority === "lead" || seniority === "manager";
  return {
    id: "default",
    fieldId: null,
    roleId: null,
    seniority: seniority ?? null,
    title: "Bố cục CV mặc định",
    summary: "Bố cục chung áp dụng khi kho tri thức chưa có bố cục riêng cho vị trí/ngành này.",
    pages: senior ? 2 : 1,
    sections: order
      .filter((k) => (SECTION_KEYS as readonly string[]).includes(k))
      .map((key) => ({
        key,
        label: SECTION_LABELS_VI[key],
        required: required.has(key),
        tips: DEFAULT_SECTION_TIPS[key],
        maxItems: 0,
      })),
    tips: [
      "Đặt từ khoá quan trọng của JD vào Tóm tắt, Kinh nghiệm và Kỹ năng.",
      "Mỗi gạch đầu dòng: động từ mạnh + việc đã làm + kết quả (số liệu thật nếu có).",
      "Dùng bố cục 1 cột, font dễ đọc để hệ thống lọc CV (ATS) đọc được.",
    ],
    pitfalls: [
      "Liệt kê nhiệm vụ chung chung, không có kết quả.",
      "Đưa thông tin nhạy cảm không cần thiết (CCCD, tình trạng hôn nhân, tôn giáo).",
      "Sai chính tả, định dạng ngày tháng không thống nhất.",
    ],
    sampleLines: [],
    templateSlugs: [],
    sourceId: null,
    updatedAt: new Date(0),
  };
}

/** Ưu tiên: vị trí + cấp → vị trí → ngành + cấp → ngành → (vị trí/ngành cấp khác) → mặc định. */
export async function getGuideline(opts: {
  roleId?: string | null;
  fieldId?: string | null;
  seniority?: Seniority | null;
}): Promise<{ guideline: GuidelineRow; matchedBy: GuidelineMatch; isDefault: boolean }> {
  const s = await snapshot();
  const role = opts.roleId ? s.roles.find((r) => r.id === opts.roleId) : undefined;
  const fieldId = opts.fieldId ?? role?.fieldId ?? null;
  const sen = opts.seniority ?? null;
  const byRole = role ? s.guidelines.filter((gl) => gl.roleId === role.id) : [];
  const byField = fieldId ? s.guidelines.filter((gl) => !gl.roleId && gl.fieldId === fieldId) : [];
  const steps: Array<[GuidelineMatch, GuidelineRow | undefined]> = [
    ["role_seniority", sen ? byRole.find((gl) => gl.seniority === sen) : undefined],
    ["role", byRole.find((gl) => !gl.seniority)],
    ["field_seniority", sen ? byField.find((gl) => gl.seniority === sen) : undefined],
    ["field", byField.find((gl) => !gl.seniority)],
    ["role_other", byRole[0]],
    ["field_other", byField[0]],
  ];
  for (const [matchedBy, gl] of steps) if (gl) return { guideline: gl, matchedBy, isDefault: false };
  return { guideline: defaultGuideline(sen), matchedBy: "default", isDefault: true };
}

/* ---------------- mẫu CV ---------------- */

export type TemplateSummary = { id: string; slug: string; name: string; description: string | null };

export async function listTemplates(): Promise<TemplateSummary[]> {
  await syncVersion();
  return cached("templates", async () =>
    (await listActiveTemplates()).map((t) => ({ id: t.id, slug: t.slug, name: t.name, description: t.description })),
  );
}

/* ---------------- dữ liệu cho phân tích JD ---------------- */

/** Dữ liệu tri thức (chỉ tên / từ khoá) để so khớp JD local. */
export async function knowledgeForJd() {
  const s = await snapshot();
  const criteriaKeywords = Array.from(
    new Set(s.criteria.flatMap((c) => [...c.keywords, ...c.items.flatMap((it) => it.keywords)])),
  );
  return { roles: s.roles, fields: s.fields, companies: s.companies, provinces: s.provinces, criteriaKeywords };
}
