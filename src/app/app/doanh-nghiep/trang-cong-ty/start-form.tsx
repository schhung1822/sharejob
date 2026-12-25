"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { TextField, useAction } from "@/app/admin/_components/client";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { startCompanyPageAction } from "@/server/company/actions";

/** Nhập tên công ty rồi vào thẳng form soạn; không cần đăng tin hay xác minh trước. */
export function StartCompanyForm({ first }: { first: boolean }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [name, setName] = React.useState("");
  const [error, setError] = React.useState<string>();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => startCompanyPageAction(name), { refresh: false });
    if (r.ok) return router.push(`/app/doanh-nghiep/trang-cong-ty/${r.data.id}`);
    setError(r.fieldErrors?.companyName);
    document.getElementById("companyName")?.focus();
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <TextField
        id="companyName"
        label="Tên công ty"
        value={name}
        maxLength={120}
        autoComplete="organization"
        hint="Tên hiển thị với ứng viên. Tên này không đổi được sau khi tạo."
        error={error}
        className="flex-1"
        onChange={(e) => {
          setName(e.target.value);
          setError(undefined);
        }}
      />
      <Button type="submit" variant={first ? "brand" : "outline"} size="lg" disabled={pending} className="sm:mt-5.5">
        <Icon icon={Add01Icon} /> {pending ? "Đang tạo..." : first ? "Bắt đầu soạn" : "Thêm công ty"}
      </Button>
    </form>
  );
}
