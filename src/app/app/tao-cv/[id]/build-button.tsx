"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { SparklesIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { buildCvAction } from "@/server/cv/actions";

export function BuildButton({ cvId, disabled }: { cvId: string; disabled?: boolean }) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  return (
    <Button
      variant="brand"
      size="lg"
      className="h-11 px-6"
      disabled={disabled || pending}
      onClick={async () => {
        setPending(true);
        const r = await buildCvAction(cvId);
        if (r.ok) {
          router.replace(`/app/tao-cv/${cvId}`);
          router.refresh();
        } else {
          toast.error(r.error);
          setPending(false);
        }
      }}
    >
      <Icon icon={SparklesIcon} /> {pending ? "Đang bắt đầu..." : "Tạo CV"}
    </Button>
  );
}
