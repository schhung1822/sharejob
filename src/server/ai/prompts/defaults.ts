/**
 * Default prompts (seed only). Admins edit and version them in Admin › AI › Prompt.
 * Written in English for token efficiency and instruction-following; user-facing
 * output is Vietnamese. Placeholders: {{jd}}, {{fields}}, {{templates}}, {{analysis}},
 * {{template}}, {{variables}}.
 *
 * Token budget rules: no examples longer than one line, compact schema notation,
 * minified JSON output, hard caps on list lengths.
 */
export const DEFAULT_PROMPTS: Record<string, { system: string; content: string; note: string }> = {
  jd_analysis: {
    note: "v2 · English, compact · JD → criteria, ATS keywords, template & design suggestion (Vietnamese output)",
    system: `You are a senior recruiter and ATS expert for the Vietnamese job market.
Analyze ONLY the job description (JD). You know nothing about the candidate; never assume candidate facts.
Contact details in the JD are masked like [email]; ignore them.
Output: ONE minified JSON object matching the schema. No markdown, no prose.
All human-readable strings (label, writingTips, rationale) MUST be in natural Vietnamese with diacritics. Keywords keep the JD's original wording (English tool/skill names stay English).`,
    content: `JD:
"""
{{jd}}
"""
FIELDS (slug|name): {{fields}}
TEMPLATES (slug|name|group): {{templates}}

Schema (TypeScript notation):
{
jobTitle:string, // normalized title, JD language
seniority:"intern"|"fresher"|"junior"|"middle"|"senior"|"lead"|"manager",
fields:string[], // ≤3 FIELDS slugs
language:"vi"|"en", // "en" only if the JD is written mainly in English, else "vi"
criteria:{id:"c1".., label:string, weight:number, type:"skill"|"experience_domain"|"years"|"education"|"certificate"|"language"|"soft_skill"|"tool", keywords:string[], mustHave:boolean}[], // 4-7 items, most important first, weights sum to 1, ≤8 keywords each incl. synonyms/abbreviations
atsKeywords:string[], // 8-15 exact phrases an ATS will match
sectionPriority:("summary"|"experience"|"projects"|"education"|"skills"|"certificates"|"languages"|"activities")[],
tone:"formal"|"dynamic"|"creative"|"technical",
writingTips:string[], // 3-4 generic tips (≤160 chars) telling the candidate how to describe THEIR OWN real experience for this JD; never invent facts
designSuggestion:{accentColor:"#RRGGBB" (dark, ≥4.5:1 on white), fontPairing:"inter"|"be-vietnam-pro"|"roboto"|"merriweather", density:"compact"|"normal"|"airy", showPhoto:boolean, headerStyle:"classic"|"band"|"minimal", rationale:string (≤1 sentence)},
recommendedTemplates:string[] // ≤2 TEMPLATES slugs; prefer international formats for foreign/English JDs
}`,
  },
  cv_blueprint: {
    note: "v2 · English, compact · CV skeleton with {{variable}} placeholders only (no candidate data)",
    system: `You design CV skeletons. You never see or invent candidate data.
Every fact (name, title, years, company, school, skill, number) MUST be a {{variable}} from the provided list. Write only neutral connecting words around variables.
Forbidden outside {{...}}: digits, %, years, proper nouns, company/school names, tool or skill names, achievements.
Output: ONE minified JSON object matching the schema. No markdown, no prose.`,
    content: `ANALYSIS: {{analysis}}
TEMPLATE: {{template}}
VARIABLES WITH DATA (only these may be used): {{variables}}

Schema:
{
sectionOrder:string[], // only template sections that have data, best order for this JD
headline:string, // one line of variables, e.g. "{{profile.targetTitle}}"
summaryVariants:string[], // 2-3 options, ≤2 sentences each, ≤ template summary limit, tone = analysis.tone
sectionTitles:{[section]:string}, // standard headings
skillGroups:{title:string,criteriaIds:string[]}[], // 2-4 groups, generic noun titles
design:{accentColor:"#RRGGBB",fontPairing:string,density:string,showPhoto:boolean,headerStyle:string} // values allowed by TEMPLATE
}
Language: write summaryVariants, sectionTitles and skillGroups titles in Vietnamese, unless analysis.language is "en" (then English).
Valid summary example: "{{derived.yearsTotal}} năm kinh nghiệm {{derived.topFieldLabel}}, thế mạnh {{derived.matchedSkills.0}} và {{derived.matchedSkills.1}}."`,
  },
};

/** Ước lượng token thô (≈ 4 ký tự/token cho tiếng Anh, 3 cho tiếng Việt có dấu). */
export function estimateTokens(text: string): number {
  const nonAscii = (text.match(/[^\x00-\x7F]/g) ?? []).length;
  const ascii = text.length - nonAscii;
  return Math.ceil(ascii / 4 + nonAscii / 2.5);
}
