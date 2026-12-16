"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Alert02Icon,
  ArrowReloadHorizontalIcon,
  Copy01Icon,
  Key01Icon,
  LockKeyIcon,
  ViewIcon,
  ViewOffSlashIcon,
} from "@hugeicons/core-free-icons";
import { createMyKey, regenerateMyKey, revokeMyKey } from "@/server/mcp/self-service";
import { ConfirmDialog, toastResult } from "@/components/dialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Icon } from "@/components/icon";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useConnect } from "./connect-client";
import { safeCall } from "@/lib/safe-call";
import { KEY_STATE_LABELS, maskedConnectionUrl, usagePercent, type KeyState, type KeyView } from "./key-view";

/* ---------------- hành động dùng chung ---------------- */

function useKeyActions() {
  const router = useRouter();
  const { setUrl, keyPending: pending, runKeyOp } = useConnect();

  const create = async () => {
    await runKeyOp("create", async () => {
      const r = await safeCall(() => createMyKey());
      if (!toastResult(r)) return;
      setUrl(r.data.keyId, r.data.url);
      router.refresh();
    });
  };
  const regenerate = async (keyId: string) => {
    const ok = await runKeyOp("regenerate", async () => {
      const r = await safeCall(() => regenerateMyKey({ keyId }));
      if (!toastResult(r)) return false;
      setUrl(r.data.keyId, r.data.url);
      router.refresh();
      return true;
    });
    return ok ?? false;
  };
  const revoke = async (keyId: string) => {
    const ok = await runKeyOp("revoke", async () => {
      const r = await safeCall(() => revokeMyKey({ keyId }));
      if (!toastResult(r)) return false;
      router.refresh();
      return true;
    });
    return ok ?? false;
  };
  return { pending, create, regenerate, revoke };
}

/* ---------------- Nút chính của PageHeader ---------------- */

export function HeaderAction({
  eligible,
  canCreate,
  copyKeyId,
  regenerateKeyId,
}: {
  eligible: boolean;
  canCreate: boolean;
  copyKeyId: string | null;
  regenerateKeyId: string | null;
}) {
  const { ensureUrl, copyText } = useConnect();
  const { pending, create, regenerate } = useKeyActions();
  const [busy, setBusy] = React.useState(false);

  if (copyKeyId) {
    return (
      <Button
        variant="brand"
        size="lg"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const url = await ensureUrl(copyKeyId);
          setBusy(false);
          if (url) await copyText(url, "Đã sao chép URL kết nối.");
        }}
      >
        <Icon icon={Copy01Icon} /> Sao chép URL kết nối
      </Button>
    );
  }
  if (regenerateKeyId && eligible) {
    return (
      <Button variant="brand" size="lg" disabled={pending !== null} onClick={() => void regenerate(regenerateKeyId)}>
        <Icon icon={ArrowReloadHorizontalIcon} /> {pending === "regenerate" ? "Đang tạo..." : "Tạo lại khoá"}
      </Button>
    );
  }
  if (canCreate && eligible) {
    return (
      <Button variant="brand" size="lg" disabled={pending !== null} onClick={() => void create()}>
        <Icon icon={Key01Icon} /> {pending === "create" ? "Đang tạo..." : "Tạo khoá MCP"}
      </Button>
    );
  }
  if (!eligible && canCreate) {
    return (
      <Button asChild variant="brand" size="lg">
        <a href="#cac-buoc">Bắt đầu xác minh</a>
      </Button>
    );
  }
  return null;
}

/* ---------------- Bước 3: Khoá MCP ---------------- */

const STATE_TONE: Record<KeyState, string> = {
  active: "bg-success/15 text-success-foreground",
  expired: "bg-warning/15 text-warning-foreground",
  suspended: "bg-warning/15 text-warning-foreground",
  revoked: "bg-muted text-muted-foreground",
};

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="truncate text-sm font-medium">{children}</span>
    </div>
  );
}

function KeyCard({
  k,
  endpoint,
  eligible,
  supportEmail,
}: {
  k: KeyView;
  endpoint: string;
  eligible: boolean;
  supportEmail: string;
}) {
  const { urls, ensureUrl, copyText } = useConnect();
  const { pending, create, regenerate, revoke } = useKeyActions();
  // Khoá vừa tạo/tạo lại: URL đã có sẵn → hiện luôn để người dùng sao chép.
  const [shown, setShown] = React.useState(() => Boolean(urls[k.id]));
  const [busy, setBusy] = React.useState(false);
  const [confirm, setConfirm] = React.useState<"regenerate" | "revoke" | null>(null);
  const url = urls[k.id] ?? null;
  const usable = k.state === "active";
  const pct = usagePercent(k.usedToday, k.dailyLimit);

  const toggleShow = async () => {
    if (shown) return setShown(false);
    setBusy(true);
    const u = await ensureUrl(k.id);
    setBusy(false);
    if (u) setShown(true);
  };
  const copy = async () => {
    setBusy(true);
    const u = await ensureUrl(k.id);
    setBusy(false);
    if (u && !(await copyText(u, "Đã sao chép URL kết nối."))) setShown(true);
  };

  return (
    <div className="flex flex-col gap-4 rounded-2xl border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Icon icon={Key01Icon} />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{k.name}</span>
        <Badge variant="secondary" className={cn("h-6 px-2.5", STATE_TONE[k.state])}>
          {KEY_STATE_LABELS[k.state]}
        </Badge>
      </div>

      {usable || k.state === "expired" ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-muted-foreground">URL kết nối</span>
          <div className="flex items-center gap-2">
            <code
              className={cn(
                "min-w-0 flex-1 rounded-xl bg-muted px-3 py-2.5 font-mono text-xs",
                shown && url ? "break-all select-all" : "truncate",
              )}
            >
              {shown && url ? url : maskedConnectionUrl(endpoint, k.prefix)}
            </code>
            {usable ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  disabled={busy}
                  aria-label={shown ? "Ẩn URL kết nối" : "Hiện URL kết nối"}
                  title={shown ? "Ẩn" : "Hiện"}
                  onClick={toggleShow}
                >
                  <Icon icon={shown ? ViewOffSlashIcon : ViewIcon} />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  disabled={busy}
                  aria-label="Sao chép URL kết nối"
                  title="Sao chép"
                  onClick={copy}
                >
                  <Icon icon={Copy01Icon} />
                </Button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {k.state === "suspended" ? (
        <p className="flex items-start gap-2 rounded-xl bg-warning/10 p-3 text-sm text-warning-foreground">
          <Icon icon={LockKeyIcon} className="mt-0.5" />
          <span>
            Khoá đang bị tạm khoá{k.statusReason ? `: ${k.statusReason}` : ""}. Nếu bạn cho rằng đây là nhầm lẫn, gửi
            giải trình tới{" "}
            <a href={`mailto:${supportEmail}`} className="font-semibold underline underline-offset-2">
              {supportEmail}
            </a>{" "}
            - chúng tôi phản hồi trong 2 ngày làm việc.
          </span>
        </p>
      ) : null}
      {k.state === "revoked" ? (
        <p className="flex items-start gap-2 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
          <Icon icon={Alert02Icon} className="mt-0.5" />
          <span>
            Khoá đã bị thu hồi{k.statusChangedLabel ? ` lúc ${k.statusChangedLabel}` : ""}
            {k.statusReason ? ` · ${k.statusReason}` : ""}. Ứng dụng AI dùng khoá này không còn kết nối được.
          </span>
        </p>
      ) : null}
      {k.state === "expired" ? (
        <p className="flex items-start gap-2 rounded-xl bg-warning/10 p-3 text-sm text-warning-foreground">
          <Icon icon={Alert02Icon} className="mt-0.5" />
          <span>Khoá đã hết hạn ngày {k.expiresLabel}. Bạn tạo lại khoá để tiếp tục dùng.</span>
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Meta label="Ngày tạo">{k.createdLabel}</Meta>
        <Meta label="Lần dùng gần nhất">
          {k.lastUsedLabel ? `${k.lastUsedLabel}${k.lastClient ? ` · ${k.lastClient}` : ""}` : "Chưa dùng"}
        </Meta>
        <Meta label={k.expiresLabel ? "Hết hạn" : "Tổng lượt gọi"}>
          {k.expiresLabel ?? <span className="font-mono tabular">{formatNumber(k.totalCalls)}</span>}
        </Meta>
      </div>

      {usable ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-muted-foreground">Lượt dùng hôm nay</span>
            <span className="font-mono font-semibold tabular">
              {formatNumber(k.usedToday)} / {formatNumber(k.dailyLimit)}
            </span>
          </div>
          <Progress
            value={pct}
            className={cn("h-2", pct >= 90 && "[&_[data-slot=progress-indicator]]:bg-warning")}
            aria-label="Lượt dùng hôm nay"
          />
          <span className="text-xs text-muted-foreground">Hạn mức tính lại lúc 0 giờ mỗi ngày (giờ Việt Nam).</span>
        </div>
      ) : null}

      {usable || k.state === "expired" ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="lg"
            disabled={pending !== null || !eligible}
            onClick={() => setConfirm("regenerate")}
          >
            <Icon icon={ArrowReloadHorizontalIcon} /> Tạo lại khoá
          </Button>
          {usable ? (
            <Button
              variant="ghost"
              size="lg"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              disabled={pending !== null}
              onClick={() => setConfirm("revoke")}
            >
              Thu hồi
            </Button>
          ) : null}
        </div>
      ) : null}
      {k.state === "revoked" && eligible ? (
        <div>
          <Button variant="outline" size="lg" disabled={pending !== null} onClick={() => void create()}>
            <Icon icon={Key01Icon} /> {pending === "create" ? "Đang tạo..." : "Tạo khoá mới"}
          </Button>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm === "regenerate"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Tạo lại khoá MCP?"
        description="Khoá hiện tại ngừng hoạt động ngay. Bạn cần dán URL mới vào mọi ứng dụng AI đang dùng khoá này."
        confirmLabel="Tạo lại khoá"
        destructive={false}
        onConfirm={() => regenerate(k.id)}
      />
      <ConfirmDialog
        open={confirm === "revoke"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Thu hồi khoá MCP?"
        description="Ứng dụng AI đang dùng khoá này sẽ mất kết nối ngay. Bạn có thể tạo khoá mới sau."
        confirmLabel="Thu hồi khoá"
        onConfirm={() => revoke(k.id)}
      />
    </div>
  );
}

export function KeyStep({
  keys,
  endpoint,
  eligible,
  canCreate,
  supportEmail,
}: {
  keys: KeyView[];
  endpoint: string;
  eligible: boolean;
  canCreate: boolean;
  supportEmail: string;
}) {
  const { pending, create } = useKeyActions();
  const hasLive = keys.some((k) => k.state !== "revoked");

  if (!eligible && !hasLive) {
    return (
      <p className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2.5 text-sm text-muted-foreground">
        <Icon icon={LockKeyIcon} /> Hoàn tất xác minh ở trên để tạo khoá.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {keys.map((k) => (
        <KeyCard key={k.id} k={k} endpoint={endpoint} eligible={eligible} supportEmail={supportEmail} />
      ))}
      {canCreate && eligible && (hasLive || keys.length === 0) ? (
        <div>
          <Button variant="outline" size="lg" disabled={pending !== null} onClick={() => void create()}>
            <Icon icon={Key01Icon} />
            {pending === "create" ? "Đang tạo..." : hasLive ? "Tạo thêm khoá" : "Tạo khoá MCP"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
