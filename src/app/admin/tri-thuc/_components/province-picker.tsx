"use client";

import * as React from "react";
import { ArrowDown01Icon, Cancel01Icon, Location01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { cn, foldVi } from "@/lib/utils";
import { NATIONWIDE_LABEL } from "@/server/knowledge/schema";
import { useAnnouncer } from "./inputs";
import { OTHER_REGION_LABEL, REGIONS, REGION_LABELS, provinceSearch, type ProvinceOpt } from "./values";

/** Lựa chọn đặc biệt đứng đầu danh sách (VD "Toàn quốc", "Mọi nơi làm việc"). */
export type LeadingOption = { value: string; label: string; hint?: string };

const NATIONWIDE: LeadingOption[] = [{ value: "", label: NATIONWIDE_LABEL, hint: "Áp dụng mọi nơi" }];

const EMPTY_CATALOG = "Chưa có tỉnh/thành - thêm ở Danh mục › Tỉnh/thành.";

/** Nhóm tỉnh/thành theo miền; chỉ hiện mục đang dùng hoặc đang được chọn. */
function useGroups(provinces: ProvinceOpt[], selected: string[]) {
  return React.useMemo(() => {
    const shown = provinces.filter((p) => p.isActive || selected.includes(p.id));
    return [
      ...REGIONS.map((r) => ({ key: r, label: REGION_LABELS[r], items: shown.filter((p) => p.region === r) })),
      { key: "other", label: OTHER_REGION_LABEL, items: shown.filter((p) => !p.region) },
    ].filter((g) => g.items.length);
  }, [provinces, selected]);
}

/** Khoá tìm kiếm không dấu, gộp ký tự đặc biệt (dùng cho các mục đầu như "Toàn quốc"). */
const searchKey = (s: string) =>
  foldVi(s)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function Tick({ on }: { on: boolean }) {
  return <Icon icon={Tick02Icon} aria-hidden className={on ? "opacity-100" : "opacity-0"} />;
}

function ProvinceList({
  provinces,
  selected,
  leading,
  onPick,
  max,
}: {
  provinces: ProvinceOpt[];
  selected: string[];
  leading: LeadingOption[];
  onPick: (value: string) => void;
  /** Chọn nhiều: đạt tối đa → khoá các mục chưa chọn. */
  max?: number;
}) {
  const [search, setSearch] = React.useState("");
  const groups = useGroups(provinces, selected);
  const q = searchKey(search);
  const leads = q ? leading.filter((o) => searchKey(o.label).includes(q)) : leading;
  const full = max !== undefined && selected.length >= max;
  const catalogEmpty = !groups.length;
  return (
    // Lọc tự làm (không dấu, theo tên gọi khác) - tắt bộ lọc mặc định của cmdk.
    <Command shouldFilter={false}>
      <CommandInput placeholder="Tìm tỉnh/thành, tên cũ (VD Bình Dương)..." value={search} onValueChange={setSearch} />
      <CommandList>
        <CommandEmpty>{catalogEmpty && !q ? EMPTY_CATALOG : "Không tìm thấy tỉnh/thành."}</CommandEmpty>
        {full ? (
          <p className="px-3 pt-2 pb-1 text-xs text-muted-foreground" role="status">
            Tối đa {max} nơi làm việc - bỏ bớt để chọn thêm.
          </p>
        ) : null}
        {leads.length ? (
          <CommandGroup>
            {leads.map((o) => {
              const on = selected.includes(o.value);
              return (
                <CommandItem key={`lead-${o.value}`} value={`lead-${o.value}`} onSelect={() => onPick(o.value)}>
                  <Tick on={on} />
                  <span className="truncate">
                    {o.label}
                    {on ? <span className="sr-only">, đã chọn</span> : null}
                  </span>
                  {o.hint ? <span className="ml-auto pl-2 text-xs text-muted-foreground">{o.hint}</span> : null}
                </CommandItem>
              );
            })}
          </CommandGroup>
        ) : null}
        {groups.map((g) => {
          const items = g.items.map((p) => ({ p, s: provinceSearch(p, search) })).filter((x) => x.s.match);
          if (!items.length) return null;
          return (
            <CommandGroup key={g.key} heading={g.label}>
              {items.map(({ p, s }) => {
                const on = selected.includes(p.id);
                return (
                  <CommandItem key={p.id} value={p.id} disabled={full && !on} onSelect={() => onPick(p.id)}>
                    <Tick on={on} />
                    <span className="truncate">
                      {p.name}
                      {on ? <span className="sr-only">, đã chọn</span> : null}
                    </span>
                    {s.alias ? <span className="truncate text-xs text-muted-foreground">({s.alias})</span> : null}
                    {!p.isActive ? <span className="ml-auto pl-2 text-xs text-muted-foreground">Đã ẩn</span> : null}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          );
        })}
        {catalogEmpty && leads.length && !q ? (
          <p className="px-3 py-2 text-xs text-muted-foreground">{EMPTY_CATALOG}</p>
        ) : null}
      </CommandList>
    </Command>
  );
}

/**
 * Chọn 1 nơi làm việc: nhóm theo miền, tìm không dấu và theo tên tỉnh cũ đã sáp nhập
 * ("Bình Dương" → TP. Hồ Chí Minh). Mặc định có lựa chọn "Toàn quốc" (giá trị "").
 */
export function ProvincePicker({
  id,
  value,
  onChange,
  provinces,
  leading = NATIONWIDE,
  placeholder = "Chọn tỉnh/thành",
  invalid,
  className,
  "aria-describedby": describedBy,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  provinces: ProvinceOpt[];
  /** Lựa chọn đứng đầu; mặc định "Toàn quốc" = "". Truyền [] nếu bắt buộc chọn tỉnh. */
  leading?: LeadingOption[];
  placeholder?: string;
  invalid?: boolean;
  className?: string;
  "aria-describedby"?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const lead = leading.find((o) => o.value === value);
  const current = lead ? null : provinces.find((p) => p.id === value);
  const label = lead?.label ?? current?.name ?? (value ? "(tỉnh/thành đã xoá)" : placeholder);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(
            "h-10 w-full justify-between font-normal",
            !lead && !current && "text-muted-foreground",
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            <Icon icon={Location01Icon} aria-hidden className="opacity-60" />
            <span className="truncate">{label}</span>
          </span>
          <Icon icon={ArrowDown01Icon} aria-hidden className="opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(380px,90vw)] p-0" align="start">
        <ProvinceList
          provinces={provinces}
          selected={[value]}
          leading={leading}
          onPick={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Chọn nhiều nơi làm việc (công ty). Thẻ đã chọn hiện dưới ô, bấm × để bỏ. */
export function ProvinceMultiPicker({
  id,
  value,
  onChange,
  provinces,
  max = 40,
  invalid,
  placeholder = "Chưa rõ - chọn tỉnh/thành",
  "aria-describedby": describedBy,
}: {
  id?: string;
  value: string[];
  onChange: (v: string[]) => void;
  provinces: ProvinceOpt[];
  max?: number;
  invalid?: boolean;
  placeholder?: string;
  "aria-describedby"?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const { announce, region } = useAnnouncer();
  const name = (pid: string) => provinces.find((p) => p.id === pid)?.name ?? "(tỉnh/thành đã xoá)";
  const remove = (pid: string) => {
    onChange(value.filter((x) => x !== pid));
    announce(`Đã bỏ ${name(pid)}.`);
  };
  const toggle = (pid: string) => {
    if (value.includes(pid)) return remove(pid);
    if (value.length >= max) {
      announce(`Tối đa ${max} nơi làm việc.`);
      return;
    }
    onChange([...value, pid]);
    announce(`Đã thêm ${name(pid)}.`);
  };
  return (
    <div className="flex flex-col gap-2">
      {region}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className={cn("h-10 w-full justify-between font-normal", !value.length && "text-muted-foreground")}
          >
            <span className="flex min-w-0 items-center gap-2">
              <Icon icon={Location01Icon} aria-hidden className="opacity-60" />
              <span className="truncate">{value.length ? `Đã chọn ${value.length} nơi làm việc` : placeholder}</span>
            </span>
            <Icon icon={ArrowDown01Icon} aria-hidden className="opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(380px,90vw)] p-0" align="start">
          <ProvinceList provinces={provinces} selected={value} leading={[]} onPick={toggle} max={max} />
        </PopoverContent>
      </Popover>
      {value.length ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Nơi làm việc đã chọn">
          {value.map((pid) => (
            <li
              key={pid}
              className="inline-flex h-7 items-center gap-0.5 rounded-4xl bg-muted py-0.5 pr-0.5 pl-2.5 text-xs font-medium"
            >
              {name(pid)}
              <button
                type="button"
                className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
                aria-label={`Bỏ ${name(pid)}`}
                onClick={() => remove(pid)}
              >
                <Icon icon={Cancel01Icon} size={12} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
