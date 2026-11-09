/**
 * Che thông tin liên hệ / định danh trong văn bản trước khi gửi AI hoặc ghi log.
 * Áp dụng cho JD (của nhà tuyển dụng) và mọi chuỗi log.
 */

export type RedactResult = {
  text: string;
  count: number;
  kinds: Record<string, number>;
};

const RULES: Array<{ kind: string; re: RegExp; replace: string }> = [
  {
    kind: "email",
    re: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
    replace: "[email]",
  },
  {
    kind: "url_profile",
    re: /\b(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in|facebook\.com|fb\.com|zalo\.me|t\.me|instagram\.com|tiktok\.com\/@)[^\s)]*/gi,
    replace: "[liên kết cá nhân]",
  },
  {
    kind: "id_number",
    re: /(?<![\d+])\d{3}[\s.-]?\d{3}[\s.-]?\d{3}[\s.-]?\d{3}(?![\d])|(?<!\d)\d{9}(?!\d)(?=\s*(?:cmnd|cccd))/gi,
    replace: "[số giấy tờ]",
  },
  {
    kind: "phone",
    // Di động/cố định: 0912..., +84 912..., (+84) 912..., (84) 912..., (024) 3825 1234, (028)-3822-1234
    re: /(?<![\d])(?:\(\s*\+?84\s*\)|\+?84|\(0\d{1,3}\)|0)(?:[\s.-]?\d){8,10}(?![\d])/g,
    replace: "[số điện thoại]",
  },
  {
    kind: "contact_name",
    re: /((?:liên hệ|lien he|contact|người liên hệ|nguoi lien he|hr|recruiter)\s*[:\-–]\s*)((?:(?:anh|chị|chi|mr\.?|ms\.?|mrs\.?)\s+)?[A-ZÀ-Ỹ][\p{L}]+(?:\s+[A-ZÀ-Ỹ][\p{L}]+){0,3})/giu,
    replace: "$1[người liên hệ]",
  },
];

export function redact(input: string): RedactResult {
  let text = input;
  let count = 0;
  const kinds: Record<string, number> = {};
  for (const rule of RULES) {
    text = text.replace(rule.re, (...args: unknown[]) => {
      count++;
      kinds[rule.kind] = (kinds[rule.kind] ?? 0) + 1;
      if (rule.replace.includes("$1")) return rule.replace.replace("$1", String(args[1] ?? ""));
      return rule.replace;
    });
  }
  return { text, count, kinds };
}

export function redactText(input: string): string {
  return redact(input).text;
}
