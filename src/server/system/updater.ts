import "server-only";

/** Gọi bộ cập nhật nội bộ (container "updater", chỉ trong mạng Docker). */
export type UpdateHistoryItem = {
  status: string;
  startedAt?: string;
  finishedAt?: string;
  requestedBy?: string | null;
  /** Tag đích; null = bộ cập nhật đời cũ (theo nhánh) hoặc tự chọn tag mới nhất */
  ref?: string | null;
  exitCode?: number;
};
export type UpdaterStatus = {
  status: "idle" | "running" | "success" | "failed";
  running: boolean;
  startedAt?: string;
  finishedAt?: string;
  requestedBy?: string | null;
  ref?: string | null;
  exitCode?: number;
  note?: string;
  log: string;
  history: UpdateHistoryItem[];
  /** Bộ cập nhật đời cũ không có trường này (không hiểu `ref` - luôn cập nhật theo đầu nhánh) */
  features?: string[];
};

/** Bộ cập nhật đang chạy có nhận tag (`ref`) không. */
export function supportsRef(s: Pick<UpdaterStatus, "features"> | null | undefined): boolean {
  return Array.isArray(s?.features) && s.features.includes("ref");
}

export function updaterConfigured(): boolean {
  return Boolean(process.env.UPDATER_URL && (process.env.UPDATER_TOKEN?.length ?? 0) >= 24);
}

async function call(path: string, init: RequestInit = {}) {
  const url = process.env.UPDATER_URL;
  const token = process.env.UPDATER_TOKEN;
  if (!url || !token) throw new Error("not-configured");
  return fetch(`${url.replace(/\/+$/, "")}${path}`, {
    ...init,
    headers: { "x-updater-token": token, "content-type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
}

export async function updaterStatus(): Promise<UpdaterStatus | null> {
  try {
    const res = await call("/status");
    if (!res.ok) return null;
    return (await res.json()) as UpdaterStatus;
  } catch {
    return null;
  }
}

export async function startUpdater(
  requestedBy: string,
  ref: string | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await call("/update", { method: "POST", body: JSON.stringify({ requestedBy, ref }) });
    if (res.status === 202) return { ok: true };
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.status === 409) return { ok: false, error: "Đang có một lần cập nhật chạy." };
    if (res.status === 401) return { ok: false, error: "Bộ cập nhật từ chối (UPDATER_TOKEN không khớp)." };
    return { ok: false, error: body.error ?? `Bộ cập nhật trả lỗi ${res.status}.` };
  } catch {
    return { ok: false, error: "Không kết nối được bộ cập nhật. Kiểm tra container updater đang chạy." };
  }
}

/** Bước hiện tại đọc từ log ("==> [n/7] ..."). */
export function currentStep(log: string): { n: number; total: number; label: string } | null {
  const matches = [...log.matchAll(/==> \[(\d)\/(\d)\] (.+)/g)];
  const last = matches.at(-1);
  return last ? { n: Number(last[1]), total: Number(last[2]), label: last[3].trim() } : null;
}
