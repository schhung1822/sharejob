"use client";

import * as React from "react";
import { useAction } from "@/app/admin/_components/client";
import { ConfirmDialog } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import type { OrderStatus } from "@/lib/service-order";
import { deleteServiceOrderAction, setServiceOrderStatusAction } from "@/server/orders/admin";

export function OrderControls({ id, status, company }: { id: string; status: OrderStatus; company: string }) {
  const { pending, run } = useAction();
  const [asking, setAsking] = React.useState(false);
  const move = (next: OrderStatus, label: string) =>
    status === next ? null : (
      <Button
        size="sm"
        variant="outline"
        className="max-md:h-10"
        disabled={pending}
        aria-label={`${label}: ${company}`}
        onClick={() => void run(() => setServiceOrderStatusAction({ id, status: next }))}
      >
        {label}
      </Button>
    );
  return (
    <div className="flex flex-wrap gap-2">
      {move("CONTACTED", "Đánh dấu đã liên hệ")}
      {move("CLOSED", "Đóng đơn")}
      {move("NEW", "Đưa về đơn mới")}
      <Button
        size="sm"
        variant="ghost"
        className="text-destructive max-md:h-10"
        aria-label={`Xoá đơn của ${company}`}
        onClick={() => setAsking(true)}
      >
        Xoá
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={`Xoá đơn của ${company}?`}
        description="Đơn và thông tin liên hệ bị xoá hẳn, không khôi phục được."
        confirmLabel="Xoá đơn"
        onConfirm={async () => (await run(() => deleteServiceOrderAction(id))).ok}
      />
    </div>
  );
}
