"use client";

import * as React from "react";
import { toast } from "sonner";
import { Add01Icon, ArrowDown01Icon, School01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/icon";
import { searchSchoolsAction, suggestSchoolAction } from "@/server/profile/actions";
import { cn } from "@/lib/utils";

/** Lỗi mạng khi gọi server action (không để promise bị từ chối không xử lý). */
const NET_ERROR = { ok: false as const, error: "Không kết nối được máy chủ. Bạn thử lại nhé.", fieldErrors: undefined };

type Option = { id: string; name: string; shortName: string | null; city: string | null; pending: boolean };

/** Chọn trường từ danh mục (tìm kiếm không dấu). Không có thì đề xuất trường mới để admin duyệt. */
export function SchoolCombobox({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: { schoolId: string | null; schoolName: string };
  onChange: (v: { schoolId: string | null; schoolName: string }) => void;
  invalid?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [items, setItems] = React.useState<Option[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    const t = setTimeout(async () => {
      const r = await searchSchoolsAction(q).catch(() => NET_ERROR);
      if (!alive) return;
      setItems(r.ok ? r.data : []);
      setLoading(false);
    }, 200);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, open]);

  async function suggest() {
    const r = await suggestSchoolAction(q).catch(() => NET_ERROR);
    if (!r.ok) return void toast.error(r.error);
    toast.success(r.data.pending ? "Đã gửi đề xuất - admin sẽ duyệt trường này." : "Đã chọn trường có sẵn.");
    onChange({ schoolId: r.data.id, schoolName: r.data.name });
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          className="h-10 w-full justify-between rounded-xl px-3 font-normal"
        >
          <span
            className={cn("flex min-w-0 items-center gap-2 truncate", !value.schoolName && "text-muted-foreground")}
          >
            <Icon icon={School01Icon} />
            <span className="truncate">{value.schoolName || "Tìm trường học..."}</span>
          </span>
          <Icon icon={ArrowDown01Icon} className="opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-72 p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Gõ tên hoặc viết tắt (vd: NEU, Bách khoa)" value={q} onValueChange={setQ} />
          <CommandList>
            {!loading ? <CommandEmpty>Không tìm thấy trường phù hợp.</CommandEmpty> : null}
            <CommandGroup>
              {items.map((s) => (
                <CommandItem
                  key={s.id}
                  value={s.id}
                  onSelect={() => {
                    onChange({ schoolId: s.id, schoolName: s.name });
                    setOpen(false);
                  }}
                >
                  <Icon
                    icon={Tick02Icon}
                    className={cn("text-primary", value.schoolId === s.id ? "opacity-100" : "opacity-0")}
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{s.name}</span>
                    {s.shortName || s.city ? (
                      <span className="text-xs text-muted-foreground">
                        {[s.shortName, s.city].filter(Boolean).join(" · ")}
                      </span>
                    ) : null}
                  </span>
                  {s.pending ? <Badge variant="outline">Chờ duyệt</Badge> : null}
                </CommandItem>
              ))}
            </CommandGroup>
            {q.trim().length >= 3 ? (
              <CommandGroup heading="Không thấy trường của bạn?">
                <CommandItem value="__suggest" onSelect={suggest}>
                  <Icon icon={Add01Icon} /> Thêm “{q.trim()}” để admin duyệt
                </CommandItem>
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
