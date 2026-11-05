#!/usr/bin/env node
/**
 * Mock LLM tương thích OpenAI (/v1/chat/completions) cho kiểm thử end-to-end.
 *   node tests/mocks/mock-llm.mjs [port]      (mặc định 4010)
 * Ghi toàn bộ request vào MOCK_LLM_LOG (nếu đặt) để kiểm chứng KHÔNG có dữ liệu ứng viên gửi tới AI.
 * Trả JSON hợp lệ cho tác vụ jd_analysis và cv_blueprint.
 */
import { createServer } from "node:http";
import { appendFileSync } from "node:fs";

const port = Number(process.argv[2] ?? process.env.MOCK_LLM_PORT ?? 4010);
const LOG = process.env.MOCK_LLM_LOG;

const analysis = {
  jobTitle: "Chuyên viên Digital Marketing",
  seniority: "junior",
  fields: ["digital-marketing", "marketing"],
  language: "vi",
  criteria: [
    {
      id: "c1",
      label: "Chạy quảng cáo Facebook/Google Ads",
      weight: 0.3,
      type: "skill",
      keywords: ["Facebook Ads", "Google Ads", "quảng cáo"],
      mustHave: true,
    },
    {
      id: "c2",
      label: "Phân tích số liệu (GA4, Looker Studio)",
      weight: 0.25,
      type: "tool",
      keywords: ["GA4", "Google Analytics", "Looker Studio"],
      mustHave: true,
    },
    { id: "c3", label: "Kinh nghiệm 1-3 năm mảng digital", weight: 0.2, type: "years", keywords: [], mustHave: false },
    { id: "c4", label: "Content & SEO", weight: 0.15, type: "skill", keywords: ["SEO", "content"], mustHave: false },
    {
      id: "c5",
      label: "Tự động hoá marketing (email, CRM)",
      weight: 0.1,
      type: "skill",
      keywords: ["CRM", "email marketing", "automation"],
      mustHave: false,
    },
  ],
  atsKeywords: ["Facebook Ads", "Google Ads", "GA4", "Looker Studio", "SEO", "KPI", "A/B testing"],
  sectionPriority: ["summary", "experience", "skills", "education", "certificates", "languages"],
  tone: "dynamic",
  writingTips: [
    "Nêu kết quả đo được của chiến dịch quảng cáo bạn đã chạy (nếu có).",
    "Ghi rõ công cụ phân tích bạn dùng thường xuyên.",
  ],
  designSuggestion: {
    accentColor: "#1e3a8a",
    fontPairing: "inter",
    density: "normal",
    showPhoto: false,
    headerStyle: "classic",
    rationale: "Xanh đậm tạo cảm giác tin cậy, hợp ngành dữ liệu.",
  },
  recommendedTemplates: ["gon-gang", "hien-dai"],
};

const blueprint = {
  sectionOrder: ["summary", "experience", "skills", "education", "certificates", "languages", "projects"],
  headline: "{{profile.targetTitle}}",
  summaryVariants: [
    "{{derived.yearsTotal}} năm kinh nghiệm {{derived.topFieldLabel}}, thế mạnh {{derived.matchedSkills.0}} và {{derived.matchedSkills.1}}.",
    "{{profile.targetTitle}} có kinh nghiệm {{derived.matchedSkills.0}}, đo lường bằng {{derived.matchedSkills.2}}.",
    "Thành thạo Facebook Ads với 10 năm kinh nghiệm tại Google.",
  ],
  sectionTitles: { summary: "Tóm tắt", experience: "Kinh nghiệm làm việc", skills: "Kỹ năng", education: "Học vấn" },
  skillGroups: [
    { title: "Quảng cáo", criteriaIds: ["c1"] },
    { title: "Phân tích dữ liệu", criteriaIds: ["c2"] },
  ],
  design: { accentColor: "#1e3a8a", fontPairing: "inter", density: "normal", showPhoto: false, headerStyle: "classic" },
};

createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (LOG) appendFileSync(LOG, `${new Date().toISOString()} ${req.method} ${req.url}\n${body}\n\n`);
    if (req.method !== "POST" || !req.url?.endsWith("/chat/completions")) {
      res.writeHead(404).end("not found");
      return;
    }
    let content = '{"ok": true, "message": "xin chào"}';
    if (body.includes("Danh sách biến được phép dùng")) content = JSON.stringify(blueprint);
    else if (body.includes("JD:")) content = JSON.stringify(analysis);
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        id: "mock",
        choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
        usage: { prompt_tokens: Math.round(body.length / 4), completion_tokens: Math.round(content.length / 4) },
      }),
    );
  });
}).listen(port, () => console.log(`mock-llm listening on :${port}`));
