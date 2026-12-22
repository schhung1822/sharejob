import "server-only";
import type { CvTemplate } from "@prisma/client";
import { db } from "@/lib/db";
import {
  designTokensSchema,
  templateManifestSchema,
  type CvContent,
  type CvDesignState,
  type DesignTokens,
  type TemplateManifest,
} from "./types";
import { fontFaceCss, fontFaceUrlCss, PAIRINGS } from "./fonts";
import { renderCvHtml } from "./renderer";

export type ParsedTemplate = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  html: string;
  css: string;
  manifest: TemplateManifest;
  tokens: DesignTokens;
  previewAccent: string;
  isActive: boolean;
  /** Mốc sửa gần nhất (ms) - dùng làm phiên bản cache ảnh xem trước. */
  updatedAt: number;
};

const FALLBACK_TOKENS: DesignTokens = {
  palette: ["#1e3a8a"],
  defaultAccent: "#1e3a8a",
  fonts: ["inter"],
  defaultFont: "inter",
  densities: ["normal"],
  headerStyles: ["classic"],
};

export function parseTemplate(t: CvTemplate): ParsedTemplate {
  const m = templateManifestSchema.safeParse(t.manifest);
  const tk = designTokensSchema.safeParse(t.designTokens);
  return {
    id: t.id,
    slug: t.slug,
    name: t.name,
    description: t.description,
    html: t.html,
    css: t.css,
    manifest: m.success
      ? m.data
      : templateManifestSchema.parse({
          sections: [{ key: "summary" }, { key: "experience" }, { key: "education" }, { key: "skills" }],
        }),
    tokens: tk.success ? tk.data : FALLBACK_TOKENS,
    previewAccent: t.previewAccent,
    isActive: t.isActive,
    updatedAt: t.updatedAt.getTime(),
  };
}

export async function listActiveTemplates(): Promise<ParsedTemplate[]> {
  const rows = await db.cvTemplate.findMany({
    where: { isActive: true },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
  });
  return rows.map(parseTemplate);
}

export async function getTemplate(id: string | null | undefined): Promise<ParsedTemplate | null> {
  if (!id) return null;
  const t = await db.cvTemplate.findUnique({ where: { id } });
  return t ? parseTemplate(t) : null;
}

export function defaultDesign(t: ParsedTemplate): CvDesignState {
  return {
    accentColor: t.tokens.defaultAccent,
    fontPairing: t.tokens.defaultFont,
    density: t.tokens.densities.includes("normal") ? "normal" : t.tokens.densities[0],
    headerStyle: t.tokens.headerStyles[0],
    showPhoto: t.manifest.supportsPhoto,
  };
}

/** Giữ thiết kế trong giới hạn template cho phép. */
export function clampDesign(t: ParsedTemplate, d: Partial<CvDesignState>): CvDesignState {
  const base = defaultDesign(t);
  return {
    accentColor:
      d.accentColor && /^#[0-9a-f]{6}$/i.test(d.accentColor) ? d.accentColor.toLowerCase() : base.accentColor,
    fontPairing: d.fontPairing && t.tokens.fonts.includes(d.fontPairing) ? d.fontPairing : base.fontPairing,
    density: d.density && t.tokens.densities.includes(d.density) ? d.density : base.density,
    headerStyle: d.headerStyle && t.tokens.headerStyles.includes(d.headerStyle) ? d.headerStyle : base.headerStyle,
    showPhoto: t.manifest.supportsPhoto ? (d.showPhoto ?? base.showPhoto) : false,
  };
}

export function renderWithTemplate(
  t: Pick<ParsedTemplate, "html" | "css"> & { manifest?: { leadSections?: readonly string[] } },
  content: CvContent,
  design: CvDesignState,
  summaryIndex: number,
  opts: { embedFonts?: boolean; fontUrls?: boolean; title?: string } = {},
): string {
  const fonts = PAIRINGS[design.fontPairing] ?? PAIRINGS.inter;
  return renderCvHtml({
    template: { html: t.html, css: t.css, leadSections: t.manifest?.leadSections },
    content,
    design,
    summaryIndex,
    fonts,
    fontCss: opts.fontUrls
      ? fontFaceUrlCss(design.fontPairing)
      : opts.embedFonts === false
        ? ""
        : fontFaceCss(design.fontPairing),
    title: opts.title,
  });
}
