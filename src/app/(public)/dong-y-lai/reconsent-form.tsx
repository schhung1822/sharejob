"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { acceptReconsent } from "@/server/auth/signup";

export function ReconsentForm() {
  const router = useRouter();
  const [ok, setOk] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  return (
    <div className="flex flex-col gap-3">
      <label htmlFor="accept" className="flex cursor-pointer items-start gap-3 px-1 text-sm">
        <Checkbox id="accept" checked={ok} onCheckedChange={(v) => setOk(v === true)} className="mt-0.5" />
        Tôi đã đọc và đồng ý với các phiên bản mới ở trên.
      </label>
      <Button
        variant="brand"
        size="lg"
        disabled={!ok || pending}
        onClick={async () => {
          setPending(true);
          const r = await acceptReconsent({ accept: ok });
          if (r.ok) {
            router.replace(r.data.redirectTo);
            router.refresh();
          } else {
            toast.error(r.error);
            setPending(false);
          }
        }}
      >
        Tiếp tục
      </Button>
      <Button asChild variant="ghost" size="sm" className="self-center text-muted-foreground">
        <Link href="/app/quyen-du-lieu">Tải dữ liệu và xoá tài khoản</Link>
      </Button>
    </div>
  );
}
