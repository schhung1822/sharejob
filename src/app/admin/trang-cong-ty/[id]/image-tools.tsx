"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { ConfirmDialog, toastResult } from "@/components/dialogs";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { removeCompanyImageAction } from "@/server/company/admin";

type Item = { id: string; url: string; label: string };

/** Xoá từng ảnh khi người trong ảnh yêu cầu gỡ hoặc ảnh vi phạm, không phải gỡ cả trang. */
export function ImageTools({ employerId, images }: { employerId: string; images: Item[] }) {
  const router = useRouter();
  const [picked, setPicked] = React.useState<Item | null>(null);
  return (
    <details className="rounded-xl border px-4 py-1">
      <summary className="flex min-h-10 cursor-pointer items-center text-sm font-medium">
        Xoá riêng một ảnh ({images.length})
      </summary>
      <ul className="flex flex-wrap gap-3 pt-2 pb-3">
        {images.map((x) => (
          <li key={x.id} className="flex w-36 flex-col gap-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element -- ảnh phục vụ từ route có kiểm quyền */}
            <img
              src={x.url}
              alt={x.label}
              loading="lazy"
              className="aspect-[4/3] w-full rounded-xl bg-muted object-cover"
            />
            <Button
              type="button"
              variant="outline"
              size="lg"
              aria-label={`Xoá ${x.label}`}
              onClick={() => setPicked(x)}
            >
              <Icon icon={Delete02Icon} /> Xoá ảnh
            </Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={picked !== null}
        onOpenChange={(o) => !o && setPicked(null)}
        title="Xoá hẳn ảnh này?"
        description="Ảnh bị xoá khỏi cả trang đang hiển thị và bản đang soạn, không khôi phục được. Người đăng nhận email báo."
        confirmLabel="Xoá ảnh"
        onConfirm={async () => {
          if (!picked || !toastResult(await removeCompanyImageAction({ employerId, imageId: picked.id }))) return false;
          setPicked(null);
          router.refresh();
        }}
      />
    </details>
  );
}
