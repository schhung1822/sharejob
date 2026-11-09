"use client";

import { LockIcon } from "@hugeicons/core-free-icons";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/icon";
import { COMPANY_ATTESTATION_TEXT, COMPANY_PUBLISH_PERMISSION_MESSAGE } from "@/server/knowledge/lint";

/**
 * Điều kiện xuất bản nội dung về công ty (công ty / tiêu chí phạm vi Công ty):
 * - thiếu quyền `knowledge.publishCompany` → thông báo, nút xuất bản bị khoá;
 * - đủ quyền → ô xác nhận bắt buộc (`attest: true` gửi kèm action).
 * Dùng lại ở màn duyệt bản nháp nhập liệu AI.
 */
export function CompanyPublishGate({
  id,
  canPublish,
  attested,
  onAttestedChange,
  error,
}: {
  id: string;
  canPublish: boolean;
  attested: boolean;
  onAttestedChange: (v: boolean) => void;
  error?: string;
}) {
  if (!canPublish) {
    return (
      <p className="flex items-start gap-2 rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground">
        <Icon icon={LockIcon} className="mt-0.5" />
        {COMPANY_PUBLISH_PERMISSION_MESSAGE} Bạn vẫn lưu được bản nháp để người có quyền rà soát.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="flex cursor-pointer items-start gap-3 rounded-2xl border bg-background px-4 py-3 text-sm has-[[data-state=checked]]:border-primary/40 has-[[data-state=checked]]:bg-primary/5"
      >
        <Checkbox
          id={id}
          className="mt-0.5"
          checked={attested}
          aria-invalid={error ? true : undefined}
          onCheckedChange={(v) => onAttestedChange(v === true)}
        />
        <span>{COMPANY_ATTESTATION_TEXT}</span>
      </label>
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Bắt buộc trước khi xuất bản thông tin về công ty.</p>
      )}
    </div>
  );
}
