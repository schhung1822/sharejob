/** Phân tích User-Agent đơn giản (không lưu UA thô). */

const BOT =
  /bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|meta-externalagent|headless|lighthouse|pagespeed|preview|curl|wget|python-requests|python-urllib|axios|node-fetch|go-http|java\/|okhttp|monitor|pingdom|uptime|statuscake|scrapy|httpclient|phantomjs|puppeteer|playwright|selenium|zgrab|semrush|ahrefs|mj12|dotbot|petalbot|bytespider|gptbot|claudebot|ccbot|applebot/i;

export function isBot(ua: string | null | undefined): boolean {
  if (!ua || ua.length < 10) return true;
  return BOT.test(ua);
}

export function parseUa(ua: string | null | undefined): { device: string; browser: string; os: string } {
  const s = ua ?? "";
  let device = "desktop";
  if (/ipad|tablet|playbook|silk/i.test(s) || (/android/i.test(s) && !/mobile/i.test(s))) device = "tablet";
  else if (/mobi|iphone|ipod|android|windows phone|blackberry|opera mini/i.test(s)) device = "mobile";

  let browser = "Khác";
  if (/coc_coc_browser/i.test(s)) browser = "Cốc Cốc";
  else if (/zalo/i.test(s)) browser = "Zalo (trong ứng dụng)";
  else if (/FBAN|FBAV|FB_IAB/i.test(s)) browser = "Facebook (trong ứng dụng)";
  else if (/Instagram/i.test(s)) browser = "Instagram (trong ứng dụng)";
  else if (/musical_ly|BytedanceWebview|TikTok/i.test(s)) browser = "TikTok (trong ứng dụng)";
  else if (/Edg\//i.test(s)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(s)) browser = "Opera";
  else if (/SamsungBrowser/i.test(s)) browser = "Samsung Internet";
  else if (/Firefox|FxiOS/i.test(s)) browser = "Firefox";
  else if (/Chrome|CriOS/i.test(s)) browser = "Chrome";
  else if (/Safari/i.test(s)) browser = "Safari";

  let os = "Khác";
  if (/iPhone|iPad|iPod/i.test(s)) os = "iOS";
  else if (/Android/i.test(s)) os = "Android";
  else if (/Windows/i.test(s)) os = "Windows";
  else if (/CrOS/i.test(s)) os = "ChromeOS";
  else if (/Mac OS X|Macintosh/i.test(s)) os = "macOS";
  else if (/Linux/i.test(s)) os = "Linux";

  return { device, browser, os };
}
