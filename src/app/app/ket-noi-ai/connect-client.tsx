"use client";

import * as React from "react";
import { toast } from "sonner";
import { revealMyKey } from "@/server/mcp/self-service";
import { safeCall } from "@/lib/safe-call";

/**
 * Trạng thái dùng chung của trang Kết nối AI:
 * - URL kết nối đã hiện (theo khoá) - chỉ nằm trong bộ nhớ trình duyệt của chính chủ, không lưu localStorage, không log.
 * - Thao tác khoá đang chạy (tạo / tạo lại / thu hồi) - dùng chung cho mọi nút để chống bấm trùng.
 */

export type KeyOp = "create" | "regenerate" | "revoke";

type Ctx = {
  /** Khoá đang hoạt động đầu tiên - dùng cho nút chính và hướng dẫn kết nối. */
  primaryKeyId: string | null;
  urls: Record<string, string>;
  setUrl: (keyId: string, url: string) => void;
  /** Lấy URL đầy đủ (gọi server nếu chưa có). Trả null nếu lỗi (đã toast). */
  ensureUrl: (keyId: string) => Promise<string | null>;
  copyText: (text: string, success?: string) => Promise<boolean>;
  keyPending: KeyOp | null;
  /** Chạy 1 thao tác khoá; bỏ qua nếu đang có thao tác khác. Luôn reset trạng thái. */
  runKeyOp: <T>(op: KeyOp, fn: () => Promise<T>) => Promise<T | undefined>;
};

const ConnectCtx = React.createContext<Ctx | null>(null);

export function useConnect(): Ctx {
  const ctx = React.useContext(ConnectCtx);
  if (!ctx) throw new Error("useConnect phải nằm trong ConnectProvider");
  return ctx;
}

export function ConnectProvider({
  primaryKeyId,
  children,
}: {
  primaryKeyId: string | null;
  children: React.ReactNode;
}) {
  const [urls, setUrls] = React.useState<Record<string, string>>({});
  const [keyPending, setKeyPending] = React.useState<KeyOp | null>(null);
  const keyLock = React.useRef(false);

  const setUrl = React.useCallback((keyId: string, url: string) => {
    setUrls((prev) => ({ ...prev, [keyId]: url }));
  }, []);

  const ensureUrl = React.useCallback(
    async (keyId: string) => {
      if (urls[keyId]) return urls[keyId];
      const r = await safeCall(() => revealMyKey({ keyId }));
      if (!r.ok) {
        toast.error(r.error);
        return null;
      }
      setUrl(keyId, r.data.url);
      return r.data.url;
    },
    [urls, setUrl],
  );

  const copyText = React.useCallback(async (text: string, success = "Đã sao chép.") => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(success);
      return true;
    } catch {
      toast.error("Trình duyệt chưa cho sao chép tự động. Bạn bôi đen rồi sao chép thủ công nhé.");
      return false;
    }
  }, []);

  const runKeyOp = React.useCallback(async <T,>(op: KeyOp, fn: () => Promise<T>) => {
    if (keyLock.current) return undefined;
    keyLock.current = true;
    setKeyPending(op);
    try {
      return await fn();
    } finally {
      keyLock.current = false;
      setKeyPending(null);
    }
  }, []);

  const value = React.useMemo(
    () => ({ primaryKeyId, urls, setUrl, ensureUrl, copyText, keyPending, runKeyOp }),
    [primaryKeyId, urls, setUrl, ensureUrl, copyText, keyPending, runKeyOp],
  );
  return <ConnectCtx.Provider value={value}>{children}</ConnectCtx.Provider>;
}
