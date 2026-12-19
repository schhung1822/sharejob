"use client";

import * as React from "react";
import Image from "next/image";
import { Copy01Icon, Download01Icon, QrCodeIcon } from "@hugeicons/core-free-icons";
import { toast } from "sonner";
import { ResponsiveDialog } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { POST_DISCLOSURE, type ReferralPost } from "@/lib/referral-post";

/** Mã QR và bài đăng mẫu của một link giới thiệu. Mã QR vẽ ngay trên trình duyệt, không gửi link đi đâu. */
export function ShareKit({ url, label, posts }: { url: string; label: string; posts: ReferralPost[] }) {
  const [open, setOpen] = React.useState(false);
  const [channel, setChannel] = React.useState<string>(posts[0]?.id ?? "");
  const [edited, setEdited] = React.useState<Record<string, string>>({});
  const [qr, setQr] = React.useState<{ url: string; data: string } | null>(null);
  const [failed, setFailed] = React.useState(false);
  // Câu công khai hoa hồng không nằm trong ô sửa: luôn được ghép lại lúc chép
  const body = (edited[channel] ?? posts.find((p) => p.id === channel)?.text ?? "").replaceAll(POST_DISCLOSURE, "");
  const text = `${body.trimEnd()}\n\n${POST_DISCLOSURE}`;
  const fileName = `qr-${url.split("/").pop() ?? "link"}.png`;

  React.useEffect(() => {
    if (!open || qr?.url === url) return;
    let cancelled = false;
    import("qrcode")
      .then((m) => m.default.toDataURL(url, { width: 640, margin: 2 }))
      .then((data) => !cancelled && setQr({ url, data }))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [open, qr, url]);

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="max-md:h-10"
        aria-label={`Mã QR và bài đăng mẫu cho link ${label}`}
        onClick={() => setOpen(true)}
      >
        <Icon icon={QrCodeIcon} /> QR và bài đăng
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title={`Chia sẻ link "${label}"`}
        description="Chỉ gửi cho người bạn biết hoặc đăng ở trang của bạn, không gửi hàng loạt."
        className="sm:max-w-2xl"
      >
        <div className="flex flex-col gap-5 pb-2 sm:flex-row">
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <ToggleGroup
              type="single"
              variant="outline"
              value={channel}
              onValueChange={(v) => v && setChannel(v)}
              aria-label="Kênh đăng"
            >
              {posts.map((p) => (
                <ToggleGroupItem key={p.id} value={p.id}>
                  {p.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="share-post">Bài đăng mẫu (sửa được trước khi chép)</Label>
              <Textarea
                id="share-post"
                value={edited[channel] ?? body.trimEnd()}
                rows={9}
                aria-describedby="share-disclosure"
                onChange={(e) => setEdited((x) => ({ ...x, [channel]: e.target.value }))}
              />
              <p id="share-disclosure" className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
                Luôn được thêm vào cuối bài khi sao chép: “{POST_DISCLOSURE}”
              </p>
            </div>
            <Button
              variant="brand"
              size="lg"
              className="self-start"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(text);
                  toast.success("Đã sao chép bài đăng.");
                } catch {
                  toast.error("Không sao chép được. Bạn bôi đen rồi chép nhé.");
                }
              }}
            >
              <Icon icon={Copy01Icon} /> Sao chép bài đăng
            </Button>
          </div>
          <div className="flex shrink-0 flex-col items-center gap-3 sm:w-52">
            <div className="rounded-2xl border bg-logo-surface p-2">
              {qr?.url === url ? (
                <Image src={qr.data} alt={`Mã QR mở link ${label}`} width={192} height={192} unoptimized />
              ) : failed ? (
                <p role="alert" className="flex size-48 items-center text-center text-xs text-neutral-700">
                  Không vẽ được mã QR. Bạn dùng link nhé.
                </p>
              ) : (
                <Skeleton className="size-48" />
              )}
            </div>
            {qr?.url === url ? (
              <Button asChild variant="outline" size="lg">
                <a href={qr.data} download={fileName}>
                  <Icon icon={Download01Icon} /> Tải mã QR
                </a>
              </Button>
            ) : null}
          </div>
        </div>
      </ResponsiveDialog>
    </>
  );
}
