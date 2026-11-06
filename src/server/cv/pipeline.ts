import "server-only";
import { assertNotOwnProfile } from "./own-data-guard";
import { createHash } from "node:crypto";
import type { CvDocument } from "@prisma/client";
import { db } from "@/lib/db";
import { decryptJson, encryptJson } from "@/lib/crypto";
import { redact } from "@/lib/redact";
import { ActionError } from "@/lib/action";
import { formatNumber } from "@/lib/format";
import { getSetting } from "@/server/settings";
import { enqueue } from "@/server/queue";
import { getProfile } from "@/server/profile/repo";
import { profileSchema } from "@/server/profile/schema";
import { jdAnalysisSchema, type JdAnalysis } from "@/server/ai/schemas";
import { AllProvidersFailed } from "@/server/ai/router";
import { sendTransactional } from "@/server/messaging/transactional";
import { analyzeJd, generateBlueprint } from "./analysis";
import { runMatcher } from "./matcher";
import { isSafeAccent, sanitizeBlueprint } from "./validator";
import { buildContent, nonEmptySections, toVariableView } from "./content";
import {
  clampDesign,
  getTemplate,
  listActiveTemplates,
  renderWithTemplate,
  type ParsedTemplate,
} from "./templates-repo";
import { cvContentSchema, cvDesignStateSchema, type CvContent, type CvDesignState, type MatchReport } from "./types";

export const MIN_JD_CHARS = 80;

function vnDayStart(): Date {
  const d = new Date(Date.now() + 7 * 3600_000);
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() - 7 * 3600_000);
}

/** Tạo CV mới từ JD: che thông tin liên hệ, lưu JD, đưa vào hàng đợi phân tích. */
export async function createCvFromJd(
  userId: string,
  rawJd: string,
  source: "paste" | "file" | "image",
): Promise<string> {
  const cfg = await getSetting("ai");
  const text = rawJd.replace(/\r/g, "").trim();
  if (text.length < MIN_JD_CHARS)
    throw new ActionError(`JD quá ngắn. Bạn dán đầy đủ mô tả công việc (ít nhất ${MIN_JD_CHARS} ký tự) nhé.`);
  if (text.length > cfg.maxJdChars) throw new ActionError(`JD quá dài (tối đa ${formatNumber(cfg.maxJdChars)} ký tự).`);
  const today = await db.cvDocument.count({ where: { userId, createdAt: { gte: vnDayStart() } } });
  if (today >= cfg.maxCvPerDay)
    throw new ActionError(`Bạn đã tạo ${cfg.maxCvPerDay} CV hôm nay. Bạn quay lại vào ngày mai nhé.`);
  await assertNotOwnProfile(userId, text);
  const r = redact(text);
  const hash = createHash("sha256").update(r.text).digest("hex");
  const cv = await db.$transaction(async (tx) => {
    const jd = await tx.jobDescription.create({
      data: { userId, rawText: text, redactedText: r.text, hash, redactions: r.count, source },
    });
    return tx.cvDocument.create({ data: { userId, jdId: jd.id, status: "ANALYZING", title: "Đang phân tích JD" } });
  });
  await enqueue("cv.analyze", { cvId: cv.id });
  return cv.id;
}

function friendlyError(e: unknown): string {
  if (e instanceof AllProvidersFailed) {
    return e.attempts.length === 0
      ? "Hệ thống chưa sẵn sàng phân tích JD (chưa cấu hình AI). Bạn thử lại sau nhé."
      : "Hệ thống tạo CV đang bận. Bạn thử lại sau ít phút - hồ sơ của bạn vẫn được lưu.";
  }
  if (e instanceof ActionError) return e.message;
  return "Có lỗi khi xử lý. Bạn bấm Thử lại nhé.";
}

function pickTemplate(templates: ParsedTemplate[], analysis: JdAnalysis): ParsedTemplate | undefined {
  for (const slug of analysis.recommendedTemplates) {
    const t = templates.find((x) => x.slug === slug);
    if (t) return t;
  }
  return templates[0];
}

export async function analyzeJob(cvId: string): Promise<void> {
  const cv = await db.cvDocument.findUnique({ where: { id: cvId }, include: { jd: true } });
  if (!cv || cv.status === "READY") return;
  await db.cvDocument.update({ where: { id: cvId }, data: { status: "ANALYZING", error: null } });
  try {
    const analysis = await analyzeJd(cv.jd.redactedText, cvId);
    const templates = await listActiveTemplates();
    const tpl = (cv.templateId && templates.find((t) => t.id === cv.templateId)) || pickTemplate(templates, analysis);
    const suggestion = analysis.designSuggestion;
    const design = tpl
      ? clampDesign(tpl, {
          ...suggestion,
          accentColor: isSafeAccent(suggestion.accentColor) ? suggestion.accentColor : tpl.tokens.defaultAccent,
        })
      : null;
    await db.cvDocument.update({
      where: { id: cvId },
      data: {
        status: "WAITING_TEMPLATE",
        analysis: analysis as object,
        title: analysis.jobTitle.slice(0, 140),
        templateId: tpl?.id ?? null,
        design: (design ?? undefined) as object | undefined,
      },
    });
    await db.jobDescription.update({ where: { id: cv.jdId }, data: { title: analysis.jobTitle.slice(0, 140) } });
  } catch (e) {
    await db.cvDocument.update({ where: { id: cvId }, data: { status: "FAILED", error: friendlyError(e) } });
  }
}

export async function buildJob(cvId: string): Promise<void> {
  const cv = await db.cvDocument.findUnique({ where: { id: cvId } });
  if (!cv) return;
  try {
    const analysis = jdAnalysisSchema.safeParse(cv.analysis);
    if (!analysis.success) throw new ActionError("Chưa có kết quả phân tích JD. Bạn bấm Thử lại nhé.");
    const loaded = await getProfile(cv.userId);
    const parsedProfile = loaded ? profileSchema.safeParse(loaded) : null;
    if (!loaded || !parsedProfile?.success) throw new ActionError("Bạn cần hoàn thiện hồ sơ trước khi tạo CV.");
    const profile = { ...parsedProfile.data, avatar: loaded.avatar };
    const tpl = (await getTemplate(cv.templateId)) ?? (await listActiveTemplates())[0];
    if (!tpl) throw new ActionError("Chưa có mẫu CV nào. Bạn liên hệ quản trị viên nhé.");

    const match = runMatcher(profile, loaded.fields, analysis.data, tpl.manifest);
    const bp = await generateBlueprint(analysis.data, tpl, match.availability, match.counts, cvId);
    const sections = nonEmptySections(match);
    const sanitized = sanitizeBlueprint(bp, {
      analysis: analysis.data,
      manifest: tpl.manifest,
      tokens: tpl.tokens,
      availability: match.availability,
      nonEmptySections: sections,
    });
    const chosen = cvDesignStateSchema.partial().safeParse(cv.design);
    const design = clampDesign(tpl, {
      ...sanitized.design,
      accentColor: chosen.success && chosen.data.accentColor ? chosen.data.accentColor : sanitized.design.accentColor,
      showPhoto: sanitized.design.showPhoto && Boolean(profile.avatar),
    });
    const content = buildContent(
      profile,
      match,
      { ...sanitized, design },
      analysis.data.language,
      analysis.data.criteria,
    );
    const { rejected, ...blueprint } = sanitized;
    await db.cvDocument.update({
      where: { id: cvId },
      data: {
        status: "READY",
        templateId: tpl.id,
        blueprint: { ...blueprint, rejectedCount: rejected.length, aiUsed: Boolean(bp) } as object,
        matchReport: match.report as object,
        matchScore: match.report.score,
        design: design as object,
        summaryIndex: 0,
        contentEnc: encryptJson(content),
        overridesEnc: null,
        error: null,
      },
    });
    const base = process.env.APP_URL ?? "";
    await sendTransactional(cv.userId, "cv_ready", { cvTitle: cv.title, link: `${base}/app/cv/${cvId}` });
    const { trackServerEvent } = await import("@/server/tracking/server-events");
    await trackServerEvent("cv_created", { userId: cv.userId, eventId: `cvc_${cvId}`, props: { template: tpl.slug } });
  } catch (e) {
    await db.cvDocument.update({ where: { id: cvId }, data: { status: "FAILED", error: friendlyError(e) } });
  }
}

// ---------- Đọc & render ----------

export function readContent(cv: Pick<CvDocument, "contentEnc" | "overridesEnc">): CvContent | null {
  const raw = decryptJson<unknown>(cv.overridesEnc) ?? decryptJson<unknown>(cv.contentEnc);
  if (!raw) return null;
  const p = cvContentSchema.safeParse(raw);
  return p.success ? p.data : null;
}

export function readOriginalContent(cv: Pick<CvDocument, "contentEnc">): CvContent | null {
  const p = cvContentSchema.safeParse(decryptJson<unknown>(cv.contentEnc));
  return p.success ? p.data : null;
}

export async function renderCvDocument(
  cv: CvDocument,
  opts: { variables?: boolean; embedFonts?: boolean; design?: CvDesignState; summaryIndex?: number } = {},
): Promise<string | null> {
  const content = readContent(cv);
  const tpl = await getTemplate(cv.templateId);
  if (!content || !tpl) return null;
  const design = opts.design ?? clampDesign(tpl, cvDesignStateSchema.partial().parse(cv.design ?? {}));
  const idx = opts.summaryIndex ?? cv.summaryIndex;
  const view = opts.variables ? toVariableView(content, idx) : content;
  return renderWithTemplate(tpl, view, design, idx, { embedFonts: opts.embedFonts, title: cv.title });
}

/** Độ khớp hồ sơ hiện tại với JD (bước 3 - chạy LOCAL). */
export async function liveMatchReport(
  userId: string,
  analysisJson: unknown,
  templateId: string | null,
): Promise<MatchReport | null> {
  const analysis = jdAnalysisSchema.safeParse(analysisJson);
  if (!analysis.success) return null;
  const loaded = await getProfile(userId);
  if (!loaded) return null;
  const parsed = profileSchema.safeParse(loaded);
  if (!parsed.success) return null;
  const tpl = (await getTemplate(templateId)) ?? (await listActiveTemplates())[0];
  if (!tpl) return null;
  return runMatcher(parsed.data, loaded.fields, analysis.data, tpl.manifest).report;
}
