/**
 * Ghép dữ liệu hồ sơ vào khung CV (chạy trên server, sau khi AI trả kết quả).
 * Mọi chuỗi trong CvContent đến từ hồ sơ hoặc từ câu khung đã qua validator.
 */
import { SECTION_LABELS_EN, SECTION_LABELS_VI, type Criterion, type SectionKey } from "@/server/ai/schemas";
import type { Profile } from "@/server/profile/schema";
import { containsTerm, norm, type MatchResult } from "./matcher";
import { fillTemplateString, type SanitizedBlueprint } from "./validator";
import type { CvContent } from "./types";

function period(start: string, end: string, isCurrent: boolean, lang: "vi" | "en") {
  if (!start) return "";
  const now = lang === "vi" ? "nay" : "Present";
  return `${start} - ${isCurrent || !end ? now : end}`;
}

function yearPeriod(a: number | null, b: number | null) {
  if (a && b) return `${a} - ${b}`;
  return a ? String(a) : b ? String(b) : "";
}

export function variableValues(profile: Profile, match: MatchResult): Record<string, string | number> {
  const v: Record<string, string | number> = {
    "profile.fullName": profile.fullName,
    "profile.targetTitle": profile.targetTitle,
    "profile.city": profile.city,
    "derived.yearsTotal": match.derived.yearsTotal,
    "derived.yearsTopField": match.derived.yearsTopField,
    "derived.topFieldLabel": match.derived.topFieldLabel,
    "derived.fieldsLabel": match.derived.fieldsLabel,
  };
  match.derived.matchedSkills.slice(0, 5).forEach((s, i) => (v[`derived.matchedSkills.${i}`] = s));
  for (const [slug, years] of Object.entries(match.derived.yearsInField)) v[`derived.yearsInField.${slug}`] = years;
  match.education.slice(0, 2).forEach((idx, i) => {
    const e = profile.education[idx];
    v[`education.${i}.school`] = e.schoolName;
    v[`education.${i}.major`] = e.major;
    v[`education.${i}.degree`] = e.degree;
  });
  match.experience.slice(0, 2).forEach((x, i) => {
    const e = profile.experience[x.index];
    v[`experience.${i}.title`] = e.title;
    v[`experience.${i}.company`] = e.company;
  });
  return v;
}

export function buildContent(
  profile: Profile & { avatar?: string | null },
  match: MatchResult,
  bp: SanitizedBlueprint,
  lang: "vi" | "en",
  criteria: Criterion[],
): CvContent {
  const values = variableValues(profile, match);
  const labels = lang === "vi" ? SECTION_LABELS_VI : SECTION_LABELS_EN;
  const sectionTitles: Partial<Record<SectionKey, string>> = {};
  for (const k of bp.sectionOrder) sectionTitles[k] = bp.sectionTitles[k] || labels[k];

  // Nhóm kỹ năng: nhóm theo tiêu chí AI gợi ý, chỉ chứa kỹ năng THẬT của ứng viên
  const skillGroups: CvContent["skillGroups"] = [];
  const used = new Set<string>();
  for (const g of bp.skillGroups) {
    const terms = criteria
      .filter((c) => g.criteriaIds.includes(c.id))
      .flatMap((c) => (c.keywords.length ? c.keywords : [c.label]));
    const items = match.derived.matchedSkills.filter(
      (sk) => !used.has(sk) && terms.some((t) => containsTerm(norm(sk), t) || containsTerm(norm(t), sk)),
    );
    items.forEach((sk) => used.add(sk));
    if (items.length) skillGroups.push({ title: g.title, items });
  }
  const rest = match.skillsOrdered.filter((s) => !used.has(s));
  if (rest.length)
    skillGroups.push({
      title: skillGroups.length ? (lang === "vi" ? "Kỹ năng khác" : "Other skills") : "",
      items: rest,
    });

  const summaries = bp.summaryVariants.map((t) => fillTemplateString(t, values)).filter(Boolean);
  const summaryTpls = bp.summaryVariants.filter((t) => fillTemplateString(t, values));
  const headline = fillTemplateString(bp.headline, values) || profile.targetTitle;

  return {
    lang,
    profile: {
      fullName: profile.fullName,
      targetTitle: profile.targetTitle,
      workEmail: profile.workEmail,
      phone: profile.phone,
      city: profile.city,
      links: profile.links,
      avatar: bp.design.showPhoto ? (profile.avatar ?? "") : "",
    },
    headline,
    headlineTpl: bp.headline,
    summaries,
    summaryTpls,
    sectionOrder: bp.sectionOrder.filter((k) => k !== "summary" || summaries.length > 0),
    sectionTitles,
    experience: match.experience.map(({ index, bullets }) => {
      const e = profile.experience[index];
      return {
        company: e.company,
        title: e.title,
        period: period(e.startDate, e.endDate, e.isCurrent, lang),
        location: e.location,
        bullets: bullets.map((i) => e.bullets[i]),
      };
    }),
    projects: match.projects.map(({ index, bullets }) => {
      const p = profile.projects[index];
      return { name: p.name, role: p.role, link: p.link, bullets: bullets.map((i) => p.bullets[i]) };
    }),
    education: match.education.map((i) => {
      const e = profile.education[i];
      return {
        school: e.schoolName,
        major: e.major,
        degree: e.degree,
        period: yearPeriod(e.startYear, e.endYear),
        gpa: e.gpa,
        honors: e.honors,
      };
    }),
    skillGroups,
    languages: match.languages.map((i) => ({ name: profile.languages[i].name, level: profile.languages[i].level })),
    certificates: match.certificates.map((i) => {
      const c = profile.certificates[i];
      return { name: c.name, issuer: c.issuer, year: c.year ? String(c.year) : "" };
    }),
    activities: match.activities.map(({ index, bullets }) => {
      const a = profile.activities[index];
      return { name: a.name, role: a.role, bullets: bullets.map((i) => a.bullets[i]) };
    }),
  };
}

/** Các mục có dữ liệu (để AI/blueprint bỏ mục rỗng). */
export function nonEmptySections(match: MatchResult): Set<SectionKey> {
  const s = new Set<SectionKey>(["summary"]);
  if (match.experience.length) s.add("experience");
  if (match.projects.length) s.add("projects");
  if (match.education.length) s.add("education");
  if (match.skillsOrdered.length) s.add("skills");
  if (match.certificates.length) s.add("certificates");
  if (match.languages.length) s.add("languages");
  if (match.activities.length) s.add("activities");
  return s;
}

/**
 * Chế độ "Hiện biến dữ liệu": thay mọi giá trị bằng tên biến tương ứng,
 * để ứng viên thấy phần nào lấy từ hồ sơ, phần nào là câu khung của AI.
 */
export function toVariableView(c: CvContent, _summaryIndex: number): CvContent {
  const v = (path: string) => `{{${path}}}`;
  const list = <T extends Record<string, unknown>>(arr: T[], name: string) =>
    arr.map((item, i) => {
      const out: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(item)) {
        if (Array.isArray(val)) out[k] = val.map((_, j) => v(`${name}.${i}.${k}.${j}`));
        else out[k] = val ? v(`${name}.${i}.${k}`) : "";
      }
      return out as T;
    });
  return {
    ...c,
    profile: {
      fullName: v("profile.fullName"),
      targetTitle: v("profile.targetTitle"),
      workEmail: c.profile.workEmail ? v("profile.workEmail") : "",
      phone: c.profile.phone ? v("profile.phone") : "",
      city: c.profile.city ? v("profile.city") : "",
      links: {
        linkedin: c.profile.links.linkedin ? v("profile.links.linkedin") : "",
        portfolio: c.profile.links.portfolio ? v("profile.links.portfolio") : "",
        github: c.profile.links.github ? v("profile.links.github") : "",
      },
      avatar: c.profile.avatar,
    },
    headline: c.headlineTpl || c.headline,
    summaries: c.summaries.map((s, i) => c.summaryTpls[i] ?? s),
    experience: list(c.experience, "experience"),
    projects: list(c.projects, "projects"),
    education: list(c.education, "education"),
    skillGroups: c.skillGroups.map((g, i) => ({ title: g.title, items: g.items.map((_, j) => v(`skills.${i}.${j}`)) })),
    languages: list(c.languages, "languages"),
    certificates: list(c.certificates, "certificates"),
    activities: list(c.activities, "activities"),
  } satisfies CvContent & { summaries: string[] } as CvContent;
}
