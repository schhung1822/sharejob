/**
 * So khớp hồ sơ ↔ tiêu chí JD - chạy LOCAL, KHÔNG gọi AI.
 * Chọn/xếp kinh nghiệm, gạch đầu dòng, kỹ năng theo tiêu chí; tính biến dẫn xuất (derived.*)
 * và báo cáo độ phủ. Không viết lại bất kỳ câu nào của ứng viên.
 */
import type { Criterion, JdAnalysis, SectionKey } from "@/server/ai/schemas";
import { yearsOfExperience, type Profile } from "@/server/profile/schema";
import type { MatchReport, TemplateManifest } from "./types";

export function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Từ khoá xuất hiện như một cụm từ trọn vẹn trong văn bản đã chuẩn hoá. */
export function containsTerm(haystack: string, term: string): boolean {
  const t = norm(term);
  if (t.length < 2) return false;
  const h = ` ${haystack} `;
  if (t.length <= 3) return h.includes(` ${t} `);
  return h.includes(` ${t} `) || h.includes(` ${t}s `) || (t.length >= 5 && h.includes(t));
}

function termsOf(c: Pick<Criterion, "label" | "keywords">): string[] {
  const list = [...c.keywords];
  if (list.length === 0) list.push(c.label);
  return list.filter((k) => norm(k).length >= 2);
}

function scoreText(text: string, criteria: Criterion[]): number {
  const n = norm(text);
  let s = 0;
  for (const c of criteria) if (termsOf(c).some((k) => containsTerm(n, k))) s += c.weight;
  return s;
}

function monthIndex(s: string): number {
  const m = /^(\d{2})\/(\d{4})$/.exec(s);
  return m ? Number(m[2]) * 12 + Number(m[1]) - 1 : 0;
}

export type FieldMeta = { id: string; name: string; slug: string };

export type MatchResult = {
  experience: Array<{ index: number; bullets: number[] }>;
  projects: Array<{ index: number; bullets: number[] }>;
  activities: Array<{ index: number; bullets: number[] }>;
  education: number[];
  certificates: number[];
  languages: number[];
  skillsOrdered: string[];
  skillGroups: Array<{ title: string; items: string[] }>;
  derived: {
    yearsTotal: number;
    yearsInField: Record<string, number>;
    /** Số năm đã gắn đúng lĩnh vực `topFieldLabel` (0 = chưa gắn): con số duy nhất được nói kèm tên lĩnh vực */
    yearsTopField: number;
    topFieldLabel: string;
    fieldsLabel: string;
    matchedSkills: string[];
  };
  report: MatchReport;
  /** biến → có dữ liệu hay không (gửi AI CHỈ tên biến + cờ này) */
  availability: Record<string, boolean>;
  counts: Record<string, number>;
};

function selectItems<T>(
  items: T[],
  textOf: (t: T) => string,
  criteria: Criterion[],
  max: number,
  order?: (a: { item: T; index: number }, b: { item: T; index: number }) => number,
) {
  const scored = items.map((item, index) => ({ item, index, score: scoreText(textOf(item), criteria) }));
  const picked = [...scored].sort((a, b) => b.score - a.score || a.index - b.index).slice(0, max);
  return order ? picked.sort(order) : picked.sort((a, b) => a.index - b.index);
}

function pickBullets(bullets: string[], criteria: Criterion[], max: number): number[] {
  if (max <= 0) return [];
  const scored = bullets.map((b, i) => ({ i, s: scoreText(b, criteria) }));
  return scored
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, max)
    .map((x) => x.i)
    .sort((a, b) => a - b);
}

export function runMatcher(
  profile: Profile,
  fields: FieldMeta[],
  analysis: Pick<JdAnalysis, "criteria" | "fields" | "jobTitle">,
  manifest: Pick<TemplateManifest, "sections">,
  now = new Date(),
): MatchResult {
  const criteria = analysis.criteria;
  const limit = (key: SectionKey) => manifest.sections.find((s) => s.key === key);

  // --- Kinh nghiệm: chọn theo độ liên quan, trình bày theo thời gian gần nhất trước
  const expLimit = limit("experience");
  const experience = expLimit
    ? selectItems(
        profile.experience,
        (e) => [e.title, e.company, ...e.bullets, ...e.skills].join(" "),
        criteria,
        expLimit.maxItems,
        (a, b) =>
          (b.item.isCurrent ? 1e9 : monthIndex(b.item.endDate || b.item.startDate)) -
            (a.item.isCurrent ? 1e9 : monthIndex(a.item.endDate || a.item.startDate)) ||
          monthIndex(b.item.startDate) - monthIndex(a.item.startDate),
      ).map(({ item, index }) => ({ index, bullets: pickBullets(item.bullets, criteria, expLimit.maxBullets) }))
    : [];

  const projLimit = limit("projects");
  const projects = projLimit
    ? selectItems(
        profile.projects,
        (p) => [p.name, p.role, ...p.bullets, ...p.skills].join(" "),
        criteria,
        projLimit.maxItems,
      ).map(({ item, index }) => ({ index, bullets: pickBullets(item.bullets, criteria, projLimit.maxBullets) }))
    : [];

  const actLimit = limit("activities");
  const activities = actLimit
    ? selectItems(profile.activities, (a) => [a.name, a.role, ...a.bullets].join(" "), criteria, actLimit.maxItems).map(
        ({ item, index }) => ({ index, bullets: pickBullets(item.bullets, criteria, actLimit.maxBullets) }),
      )
    : [];

  const eduLimit = limit("education");
  const education = eduLimit
    ? selectItems(
        profile.education,
        (e) => [e.schoolName, e.major, e.degree, e.honors].join(" "),
        criteria,
        eduLimit.maxItems,
        (a, b) => (b.item.endYear ?? 0) - (a.item.endYear ?? 0),
      ).map((x) => x.index)
    : [];
  const certLimit = limit("certificates");
  const certificates = certLimit
    ? selectItems(profile.certificates, (c) => [c.name, c.issuer].join(" "), criteria, certLimit.maxItems).map(
        (x) => x.index,
      )
    : [];
  const langLimit = limit("languages");
  const languages = langLimit ? profile.languages.slice(0, langLimit.maxItems).map((_, i) => i) : [];

  // --- Kỹ năng: gộp kỹ năng khai báo + kỹ năng trong kinh nghiệm/dự án (chỉ những gì ứng viên tự nhập)
  const allSkills: string[] = [];
  const seen = new Set<string>();
  for (const s of [
    ...profile.skills.map((x) => x.name),
    ...profile.experience.flatMap((e) => e.skills),
    ...profile.projects.flatMap((p) => p.skills),
  ]) {
    const k = norm(s);
    if (k && !seen.has(k)) {
      seen.add(k);
      allSkills.push(s.trim());
    }
  }
  const skillWeight = (s: string) => {
    let w = 0;
    for (const c of criteria) {
      if (termsOf(c).some((k) => containsTerm(norm(s), k) || containsTerm(norm(k), s)))
        w = Math.max(w, c.weight + (c.mustHave ? 1 : 0));
    }
    return w;
  };
  const weighted = allSkills.map((s, i) => ({ s, i, w: skillWeight(s) }));
  const matchedSkills = weighted
    .filter((x) => x.w > 0)
    .sort((a, b) => b.w - a.w || a.i - b.i)
    .map((x) => x.s);
  const skillLimit = limit("skills");
  const skillsOrdered = [...matchedSkills, ...weighted.filter((x) => x.w === 0).map((x) => x.s)].slice(
    0,
    skillLimit ? skillLimit.maxItems * 4 : 0,
  );

  // --- Nhóm kỹ năng theo tiêu chí (tiêu đề nhóm chỉnh sau theo blueprint)
  const skillGroups: Array<{ title: string; items: string[] }> = [];

  // --- Số năm, lĩnh vực
  const yearsTotal = yearsOfExperience(profile.experience, now);
  const yearsInField: Record<string, number> = {};
  for (const f of fields) {
    yearsInField[f.slug] = yearsOfExperience(
      profile.experience.filter((e) => e.fieldId === f.id),
      now,
    );
  }
  const jdFieldSlugs = new Set(analysis.fields);
  const profileFieldsInJd = fields.filter((f) => jdFieldSlugs.has(f.slug));
  const top =
    [...(profileFieldsInJd.length ? profileFieldsInJd : fields)].sort(
      (a, b) => (yearsInField[b.slug] ?? 0) - (yearsInField[a.slug] ?? 0),
    )[0] ?? null;
  const yearsTopField = top ? (yearsInField[top.slug] ?? 0) : 0;

  // --- Độ phủ tiêu chí
  const corpus = norm(
    [
      profile.targetTitle,
      ...profile.experience.flatMap((e) => [e.title, e.company, ...e.bullets, ...e.skills]),
      ...profile.projects.flatMap((p) => [p.name, p.role, ...p.bullets, ...p.skills]),
      ...profile.education.flatMap((e) => [e.schoolName, e.major, e.degree, e.honors]),
      ...profile.skills.map((s) => s.name),
      ...profile.certificates.flatMap((c) => [c.name, c.issuer]),
      ...profile.languages.map((l) => `${l.name} ${l.level}`),
      ...profile.activities.flatMap((a) => [a.name, a.role, ...a.bullets]),
      ...fields.map((f) => f.name),
    ].join(" "),
  );
  const reportCriteria = criteria.map((c) => {
    let covered = false;
    let evidence = 0;
    if (c.type === "years") {
      const m = /(\d+)/.exec(c.label);
      const need = m ? Number(m[1]) : 1;
      covered = yearsTotal >= need;
      evidence = yearsTotal;
    } else {
      for (const k of termsOf(c)) if (containsTerm(corpus, k)) evidence++;
      covered = evidence > 0;
      if (!covered && c.type === "education") covered = profile.education.length > 0 && c.keywords.length === 0;
    }
    return { id: c.id, label: c.label, weight: c.weight, mustHave: c.mustHave, covered, evidence };
  });
  const totalWeight = reportCriteria.reduce((s, c) => s + c.weight, 0) || 1;
  const coveredWeight = reportCriteria.filter((c) => c.covered).reduce((s, c) => s + c.weight, 0);

  // --- Biến có dữ liệu (chỉ cờ, không giá trị)
  const has = (v: unknown) => (typeof v === "number" ? v > 0 : Boolean(v && String(v).trim()));
  const availability: Record<string, boolean> = {
    "profile.fullName": has(profile.fullName),
    "profile.targetTitle": has(profile.targetTitle),
    "profile.city": has(profile.city),
    "derived.yearsTotal": yearsTotal > 0,
    "derived.yearsTopField": yearsTopField > 0,
    "derived.topFieldLabel": Boolean(top),
    "derived.fieldsLabel": fields.length > 0,
  };
  matchedSkills.slice(0, 5).forEach((_, i) => (availability[`derived.matchedSkills.${i}`] = true));
  for (let i = matchedSkills.length; i < 5; i++) availability[`derived.matchedSkills.${i}`] = false;
  education.slice(0, 2).forEach((idx, i) => {
    const e = profile.education[idx];
    availability[`education.${i}.school`] = has(e.schoolName);
    availability[`education.${i}.major`] = has(e.major);
    availability[`education.${i}.degree`] = has(e.degree);
  });
  experience.slice(0, 2).forEach((x, i) => {
    const e = profile.experience[x.index];
    availability[`experience.${i}.title`] = has(e.title);
    availability[`experience.${i}.company`] = has(e.company);
  });

  return {
    experience,
    projects,
    activities,
    education,
    certificates,
    languages,
    skillsOrdered,
    skillGroups,
    derived: {
      yearsTotal,
      yearsInField,
      yearsTopField,
      topFieldLabel: top?.name ?? "",
      fieldsLabel: fields.map((f) => f.name).join(", "),
      matchedSkills,
    },
    report: {
      score: Math.round((coveredWeight / totalWeight) * 100),
      covered: reportCriteria.filter((c) => c.covered).length,
      total: reportCriteria.length,
      criteria: reportCriteria,
    },
    availability,
    counts: {
      experience: experience.length,
      projects: projects.length,
      education: education.length,
      skills: skillsOrdered.length,
      certificates: certificates.length,
      languages: languages.length,
      activities: activities.length,
    },
  };
}
