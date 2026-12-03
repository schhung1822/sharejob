"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";
import { PUBLIC_NAV } from "./public-nav-items";

/** Điều hướng trang công khai: hàng link trên desktop, menu thả xuống trên điện thoại. */
export function PublicNav() {
  const pathname = usePathname();
  const isActive = (match: string | null) => Boolean(match && (pathname === match || pathname.startsWith(`${match}/`)));
  return (
    <>
      <nav aria-label="Liên kết chính" className="hidden items-center gap-1 text-sm font-medium md:flex">
        {PUBLIC_NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            prefetch={false}
            aria-current={isActive(item.match) ? "page" : undefined}
            className={cn(
              "rounded-4xl px-3 py-2 text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
              isActive(item.match) && "bg-primary/10 text-foreground",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-lg" className="md:hidden" aria-label="Mở menu">
            <Icon icon={Menu01Icon} size={20} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {PUBLIC_NAV.map((item) => (
            <DropdownMenuItem key={item.href} asChild>
              <Link
                href={item.href}
                prefetch={false}
                aria-current={isActive(item.match) ? "page" : undefined}
                className={cn(isActive(item.match) && "font-semibold")}
              >
                <Icon icon={item.icon} /> {item.label}
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
