import "server-only";
import { assertNotOwnProfile } from "./own-data-guard";
import { createHash } from "node:crypto";
import type { CvDocument } from "@prisma/client";
import { db } from "@/lib/db";
import { decryptJson, encryptJson } from "@/lib/crypto";
import { redact } from "@/lib/redact";
import { ActionError } from "@/lib/action";
import { formatNumber, startOfVnDay } from "@/lib/format";
import { appBaseUrl } from "@/server/mcp/url";
import { getSetting } from "@/server/settings";
import { enqueue } from "@/server/queue";
import { hitRateLimit } from "@/server/rate-limit";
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
/** Số lần tạo/tạo lại CV (mỗi lần gọi AI lập khung) mỗi ngày = maxCvPerDay × hệ số này. */
export const BUILD_QUOTA_FACTOR = 5;

/** Tạo CV mới từ JD: che thông tin liên hệ, lưu JD, đưa vào hàng đợi phân tích. */
export async function createCvFromJd(
  userId: string,
  rawJd: string,
  source: "paste" | "file" | "image",
  /** Tin tuyển dụng người dùng chọn "Tạo CV theo việc này" - chỉ để hiện nút ứng tuyển, không vào AI */
  jobSlug: string | null = null,
  /** Mẫu ứng viên chọn từ thư viện mẫu (đã kiểm tra còn bật). Phân tích JD giữ nguyên mẫu này, không chọn lại. */
  templateId: string | null = null,
): Promise<string> {
  const cfg = await getSetting("ai");
  const text = rawJd.replace(/\r/g, "").trim();
  if (text.length < MIN_JD_CHARS)
    throw new ActionError(`JD quá ngắn. Bạn dán đầy đủ mô tả công việc (ít nhất ${MIN_JD_CHARS} ký tự) nhé.`);
  if (text.length > cfg.maxJdChars) throw new ActionError(`JD quá dài (tối đa ${formatNumber(cfg.maxJdChars)} ký tự).`);
  const today = await db.cvDocument.count({ where: { userId, createdAt: { gte: startOfVnDay() } } });
  const limitMsg = `Bạn đã tạo ${cfg.maxCvPerDay} CV hôm nay. Bạn quay lại vào ngày mai nhé.`;
  if (today >= cfg.maxCvPerDay) throw new ActionError(limitMsg);
  await assertNotOwnProfile(userId, text);
  // Bộ đếm nguyên tử theo ngày (Redis INCR, không Redis thì bộ nhớ tiến trình): đếm DB ở trên không chặn được
  // nhiều yêu cầu song song, cũng không chặn được việc xoá CV rồi tạo lại để lách hạn mức (mỗi lần tốn một lượt AI).
  const quota = await hitRateLimit(`cv:create:${userId}`, "day", cfg.maxCvPerDay, { refundOnReject: true });
  if (!quota.ok) throw new ActionError(limitMsg);
  const r = redact(text);
  const hash = createHash("sha256").update(r.text).digest("hex");
  const cv = await db.$transaction(async (tx) => {
    const jd = await tx.jobDescription.create({
      data: { userId, rawText: text, redactedText: r.text, hash, redactions: r.count, source },
    });
    return tx.cvDocument.create({
      data: { userId, jdId: jd.id, jobSlug, templateId, status: "ANALYZING", title: "Đang phân tích JD" },
    });
  });
  await enqueue("cv.analyze", { cvId: cv.id });
  return cv.id;
}

/** Mỗi lần tạo lại / thử lại tốn một lượt gọi AI - giới hạn theo ngày để không bị spam tốn chi phí. */
export async function consumeBuildQuota(userId: string): Promise<void> {
  const cfg = await getSetting("ai");
  const r = await hitRateLimit(`cv:build:${userId}`, "day", cfg.maxCvPerDay * BUILD_QUOTA_FACTOR, {
    refundOnReject: true,
  });
  if (!r.ok) throw new ActionError("Bạn đã tạo lại CV nhiều lần hôm nay. Bạn quay lại vào ngày mai nhé.");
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
  // Chỉ chạy khi CV đang chờ phân tích: job lặp lại (BullMQ retry/stalled, bấm Thử lại 2 lần) không được
  // ghi đè CV đã chọn mẫu, đang tạo hoặc đã xong.
  if (!cv || cv.status !== "ANALYZING") return;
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
    const done = await db.cvDocument.updateMany({
      where: { id: cvId, status: "ANALYZING" },
      data: {
        status: "WAITING_TEMPLATE",
        analysis: analysis as object,
        title: analysis.jobTitle.slice(0, 140),
        templateId: tpl?.id ?? null,
        design: (design ?? undefined) as object | undefined,
      },
    });
    if (done.count === 0) return;
    await db.jobDescription.updateMany({ where: { id: cv.jdId }, data: { title: analysis.jobTitle.slice(0, 140) } });
  } catch (e) {
    await markFailed(cvId, "ANALYZING", e);
  }
}

/** Đánh dấu lỗi chỉ khi CV vẫn ở trạng thái của job (không đè CV đã xong / đã bị xoá). */
async function markFailed(cvId: string, from: "ANALYZING" | "BUILDING", e: unknown) {
  await db.cvDocument.updateMany({
    where: { id: cvId, status: from },
    data: { status: "FAILED", error: friendlyError(e) },
  });
}

export async function buildJob(cvId: string): Promise<void> {
  const cv = await db.cvDocument.findUnique({ where: { id: cvId } });
  // Job lặp lại sau khi CV đã xong không được chạy lại: sẽ xoá bản sửa tay của ứng viên và gửi email trùng.
  if (!cv || cv.status !== "BUILDING") return;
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
    const saved = await db.cvDocument.updateMany({
      where: { id: cvId, status: "BUILDING" },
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
    if (saved.count === 0) return; // job khác đã hoàn tất hoặc CV đã bị xoá - không gửi email trùng
    const base = await appBaseUrl();
    await sendTransactional(cv.userId, "cv_ready", { cvTitle: cv.title, link: `${base}/app/cv/${cvId}` });
    const { trackServerEvent } = await import("@/server/tracking/server-events");
    await trackServerEvent("cv_created", { userId: cv.userId, eventId: `cvc_${cvId}`, props: { template: tpl.slug } });
  } catch (e) {
    await markFailed(cvId, "BUILDING", e);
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
