"use client";

import * as React from "react";
import Link from "next/link";
import { NavLink } from "@/components/nav-link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  HelpCircleIcon,
  Logout01Icon,
  Moon02Icon,
  Notification01Icon,
  Search01Icon,
  Sun03Icon,
  UnfoldMoreIcon,
  ViewIcon,
  UserIcon,
  DashboardSquare01Icon,
  Alert02Icon,
  Briefcase01Icon,
  CheckmarkCircle02Icon,
  UserMultipleIcon,
} from "@hugeicons/core-free-icons";
import { signOut } from "next-auth/react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Icon } from "@/components/icon";
import { Logo, LogoMark } from "@/components/brand/logo";
import { Markdown } from "@/components/markdown";
import { navigateUnlessUnsaved } from "@/components/unsaved-link-guard";
import { RevealActiveItem, useCollapsedGroups } from "@/components/shell/nav-groups";
import { setReduceTransparency } from "@/components/providers";
import {
  ADMIN_NAV,
  ADMIN_TABS,
  MENU_ICON,
  NO_ROLE_NAV,
  ROLE_NAV,
  ROLE_TABS,
  type NavGroup,
  type NavItem,
} from "@/config/nav";
import { ROLE_INFO, roleForPath, type AccountRole } from "@/lib/account-role";
import { switchRoleAction } from "@/server/account/role-actions";
import { getHelpArticle } from "@/server/content/actions";
import { cn } from "@/lib/utils";

export type ShellUser = { name: string | null; email: string; imageUrl: string | null; isAdmin: boolean };
export type ShellAnnouncement = { id: string; title: string; level: string };

/** "app" = khu người dùng (menu đổi theo vai trò đang xem) · "admin" = trang quản trị */
type ShellArea = "app" | "admin";

const ROLE_ICONS = { CANDIDATE: UserIcon, EMPLOYER: Briefcase01Icon, COLLABORATOR: UserMultipleIcon } as const;

const homeOf = (area: ShellArea, role: AccountRole | null) =>
  area === "admin" ? "/admin" : role ? ROLE_INFO[role].home : "/app/tai-khoan";

/** Chỉ đọc theme sau khi mount để HTML server và client giống nhau (tránh lỗi hydration). */
function useMounted() {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  return mounted;
}

function isActive(pathname: string, item: { href: string; exact?: boolean }) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function bestMatch(pathname: string, groups: NavGroup[]): NavItem | undefined {
  let best: NavItem | undefined;
  for (const g of groups)
    for (const it of g.items) if (isActive(pathname, it) && (!best || it.href.length > best.href.length)) best = it;
  return best;
}

function initials(name: string | null, email: string) {
  const src = (name || email).trim();
  const parts = src.split(/\s+/);
  return (
    (parts.length > 1 ? parts[parts.length - 2][0] + parts[parts.length - 1][0] : src.slice(0, 2)) || "?"
  ).toUpperCase();
}

/** Sidebar mở ≥1280px, chỉ icon 768-1279px (shadcn tự chuyển Sheet dưới 768px). */
function useResponsiveSidebar() {
  const [open, setOpen] = React.useState(true);
  React.useEffect(() => {
    const mql = window.matchMedia("(min-width: 1280px)");
    const apply = () => setOpen(mql.matches);
    apply();
    mql.addEventListener("change", apply);
    return () => mql.removeEventListener("change", apply);
  }, []);
  return [open, setOpen] as const;
}

export function AppShell({
  area,
  user,
  permissions,
  badges = {},
  announcements = [],
  features = [],
  roles = [],
  activeRole = null,
  children,
}: {
  area: ShellArea;
  user: ShellUser;
  permissions: string[];
  badges?: Record<string, number>;
  announcements?: ShellAnnouncement[];
  /** Tính năng đang bật (vd "mcp") - mục menu có `feature` chỉ hiện khi tính năng đó bật. */
  features?: string[];
  /** Vai trò của người dùng (quản trị viên: mọi khu) - chỉ dùng cho khu người dùng */
  roles?: AccountRole[];
  activeRole?: AccountRole | null;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useResponsiveSidebar();
  const [helpOpen, setHelpOpen] = React.useState(false);
  const [cmdOpen, setCmdOpen] = React.useState(false);
  const pathname = usePathname();

  // Khu đang xem lấy theo đường dẫn; ở trang chung (tài khoản, thông báo...) giữ khu vừa xem trước đó
  const pathRole = area === "app" ? roleForPath(pathname) : null;
  const [lastRole, setLastRole] = React.useState<AccountRole | null>(pathRole ?? activeRole ?? roles[0] ?? null);
  React.useEffect(() => {
    if (pathRole) setLastRole(pathRole);
  }, [pathRole]);
  const role = area === "app" ? (pathRole ?? lastRole) : null;

  const featureKey = features.join(",");
  const groups = React.useMemo(() => {
    const source = area === "admin" ? ADMIN_NAV : role ? ROLE_NAV[role] : NO_ROLE_NAV;
    const on = new Set(featureKey ? featureKey.split(",") : []);
    return source
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (it) => (!it.permission || permissions.includes(it.permission)) && (!it.feature || on.has(it.feature)),
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [area, role, permissions, featureKey]);
  const current = bestMatch(pathname, groups);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <SidebarProvider open={open} onOpenChange={setOpen} className="app-bg">
      <AppSidebar
        area={area}
        role={role}
        roles={roles}
        groups={groups}
        pathname={pathname}
        user={user}
        badges={badges}
      />
      {/* Đệm đáy đủ cao để dòng cuối cuộn lên được khỏi nút thông báo nổi */}
      <div className="flex min-h-svh min-w-0 flex-1 flex-col gap-4 p-2 pb-40 md:p-3 md:pb-20 md:pl-0">
        <Topbar
          area={area}
          role={role}
          current={current}
          announcements={announcements}
          onHelp={() => setHelpOpen(true)}
          onCommand={() => setCmdOpen(true)}
        />
        <main className="flex min-w-0 flex-1 flex-col gap-6 px-1 md:px-2">{children}</main>
      </div>
      <BottomTabs area={area} role={role} pathname={pathname} groups={groups} />
      <HelpPanel
        open={helpOpen}
        onOpenChange={setHelpOpen}
        helpKey={current?.helpKey ?? `${area === "admin" ? "admin" : (role ?? "CANDIDATE").toLowerCase()}.default`}
      />
      <CommandMenu
        open={cmdOpen}
        onOpenChange={setCmdOpen}
        groups={groups}
        area={area}
        role={role}
        isAdmin={user.isAdmin}
      />
    </SidebarProvider>
  );
}

function AppSidebar({
  area,
  role,
  roles,
  groups,
  pathname,
  user,
  badges,
}: {
  area: ShellArea;
  role: AccountRole | null;
  roles: AccountRole[];
  groups: NavGroup[];
  pathname: string;
  user: ShellUser;
  badges: Record<string, number>;
}) {
  const { setOpenMobile, isMobile, state } = useSidebar();
  const current = bestMatch(pathname, groups);
  // Menu quản trị dài nên gập được theo nhóm. Thanh thu còn biểu tượng thì luôn mở hết: nhãn nhóm đang bị ẩn.
  const collapsible = area === "admin" && !(state === "collapsed" && !isMobile);
  const { collapsed, toggle, expand } = useCollapsedGroups();
  const currentGroup = groups.find((g) => g.items.some((it) => it.href === current?.href))?.label;
  // Đi tới một trang nằm trong nhóm đang gập (vd từ ô Tìm nhanh) thì mở nhóm đó ra
  React.useEffect(() => {
    if (currentGroup) expand(currentGroup);
  }, [current?.href, currentGroup, expand]);
  return (
    <Sidebar variant="floating" collapsible="icon">
      <SidebarHeader className="px-4 pt-4 pb-2 group-data-[collapsible=icon]:px-2">
        <Link
          href={homeOf(area, role)}
          className="flex h-9 items-center rounded-lg group-data-[collapsible=icon]:justify-center"
          aria-label="Về trang chủ"
        >
          <LogoMark size={30} decorative className="hidden group-data-[collapsible=icon]:block" />
          <Logo short height={28} className="group-data-[collapsible=icon]:hidden" />
        </Link>
      </SidebarHeader>
      {/* Thanh cuộn mảnh, chỉ hiện khi rê chuột vào menu (lớp scroll-slim trong globals.css) */}
      {/* Thu còn biểu tượng vẫn phải lăn được: menu quản trị cao hơn màn hình */}
      <SidebarContent
        role="navigation"
        aria-label={area === "admin" ? "Điều hướng quản trị" : "Điều hướng chính"}
        className={cn(
          "scroll-slim scroll-slim-hover group-data-[collapsible=icon]:overflow-x-hidden group-data-[collapsible=icon]:overflow-y-auto",
          area === "admin" && "gap-0",
        )}
      >
        {groups.map((g, i) => {
          const canCollapse = collapsible && Boolean(g.label);
          const open = !canCollapse || !collapsed.includes(g.label!);
          const waiting = g.items.reduce((sum, it) => sum + (it.badgeKey ? (badges[it.badgeKey] ?? 0) : 0), 0);
          const listId = `nav-group-${i}`;
          return (
            <SidebarGroup key={g.label ?? i} className={area === "admin" ? "py-1" : undefined}>
              {canCollapse ? (
                <SidebarGroupLabel asChild>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={listId}
                    onClick={() => toggle(g.label!)}
                    className="w-full cursor-pointer justify-between gap-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  >
                    <span className="truncate">{g.label}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {/* Nhóm đang gập vẫn báo có việc chờ */}
                      {!open && waiting ? (
                        <span className="tabular rounded-full bg-primary/10 px-1.5 text-primary">
                          {waiting}
                          <span className="sr-only"> việc đang chờ</span>
                        </span>
                      ) : null}
                      <Icon icon={ArrowDown01Icon} size={14} className={cn("size-3.5", !open && "-rotate-90")} />
                    </span>
                  </button>
                </SidebarGroupLabel>
              ) : g.label ? (
                // Thu còn biểu tượng thì nhãn ẩn nhưng vẫn đè lên mục cuối của nhóm trên: không được bắt cú bấm
                <SidebarGroupLabel className="group-data-[collapsible=icon]:pointer-events-none">
                  {g.label}
                </SidebarGroupLabel>
              ) : null}
              <SidebarGroupContent id={listId} hidden={!open}>
                <SidebarMenu>
                  {g.items.map((it) => {
                    const active = isActive(pathname, it) && current?.href === it.href;
                    const badge = it.badgeKey ? badges[it.badgeKey] : undefined;
                    return (
                      <SidebarMenuItem key={it.href}>
                        <SidebarMenuButton
                          asChild
                          isActive={active}
                          tooltip={it.title}
                          // Mục đang chọn: dải màu của nút chính, chữ trắng (đạt 4.5:1 ở cả giao diện sáng và tối)
                          className="rounded-xl data-[active=true]:bg-brand-gradient data-[active=true]:font-semibold data-[active=true]:text-white data-[active=true]:shadow-brand data-[active=true]:hover:text-white data-[active=true]:active:text-white"
                        >
                          <NavLink
                            href={it.href}
                            onClick={() => isMobile && setOpenMobile(false)}
                            aria-current={active ? "page" : undefined}
                          >
                            <Icon icon={it.icon} size={18} />
                            <span>{it.title}</span>
                          </NavLink>
                        </SidebarMenuButton>
                        {badge ? (
                          // Số đếm trên mục đang chọn cũng phải trắng, kể cả lúc rê chuột (lớp gốc đổi sang chữ tối)
                          <SidebarMenuBadge className="tabular peer-data-[active=true]/menu-button:text-white peer-data-[active=true]/menu-button:peer-hover/menu-button:text-white">
                            {badge}
                          </SidebarMenuBadge>
                        ) : null}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          );
        })}
        <RevealActiveItem activeKey={current?.href ?? ""} />
      </SidebarContent>
      <SidebarFooter className="p-2">
        <UserMenu user={user} area={area} role={role} roles={roles} />
      </SidebarFooter>
    </Sidebar>
  );
}

function UserMenu({
  user,
  area,
  role,
  roles,
}: {
  user: ShellUser;
  area: ShellArea;
  role: AccountRole | null;
  roles: AccountRole[];
}) {
  const router = useRouter();
  const switchTo = (next: AccountRole) => {
    // Ghi nhớ khu để lần đăng nhập sau tới đúng chỗ; không cần chờ
    void switchRoleAction(next).then((r) => {
      if (!r.ok) toast.error(r.error);
    });
    router.push(ROLE_INFO[next].home);
  };
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = useMounted() && resolvedTheme === "dark";
  const [reduce, setReduce] = React.useState(false);
  React.useEffect(() => setReduce(document.documentElement.dataset.reduceTransparency === "true"), []);
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="rounded-3xl" aria-label="Menu tài khoản">
              <Avatar className="size-8">
                {user.imageUrl ? <AvatarImage src={user.imageUrl} alt="" referrerPolicy="no-referrer" /> : null}
                <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                  {initials(user.name, user.email)}
                </AvatarFallback>
              </Avatar>
              <span className="flex min-w-0 flex-col text-left leading-tight">
                <span className="truncate text-sm font-semibold">{user.name ?? "Tài khoản"}</span>
                <span className="truncate text-xs text-muted-foreground">{user.email}</span>
              </span>
              <Icon icon={UnfoldMoreIcon} className="ml-auto" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-64">
            <DropdownMenuLabel className="truncate">{user.email}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {user.isAdmin ? (
              area === "admin" ? (
                <DropdownMenuItem asChild>
                  <Link href="/app">
                    <Icon icon={UserIcon} /> Giao diện người dùng
                  </Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem asChild>
                  <Link href="/admin">
                    <Icon icon={DashboardSquare01Icon} /> Trang quản trị
                  </Link>
                </DropdownMenuItem>
              )
            ) : null}
            {area === "app" ? (
              <DropdownMenuItem asChild>
                <Link href="/app/tai-khoan">
                  <Icon icon={UserIcon} /> Tài khoản của tôi
                </Link>
              </DropdownMenuItem>
            ) : null}
            {/* Chỉ quản trị viên (xem được mọi khu) và tài khoản có từ hai vai trò (được sharejob.vn mở thêm, hoặc tài khoản cũ) mới có mục này */}
            {area === "app" && roles.length > 1 ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Chuyển khu</DropdownMenuLabel>
                {roles.map((r) => (
                  <DropdownMenuItem key={r} onSelect={() => switchTo(r)} aria-current={r === role || undefined}>
                    <Icon icon={ROLE_ICONS[r]} /> {ROLE_INFO[r].label}
                    {r === role ? <Icon icon={CheckmarkCircle02Icon} className="ml-auto text-primary" /> : null}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
              </>
            ) : null}
            {area === "admin" ? (
              <DropdownMenuItem asChild>
                <Link href="/admin/tai-khoan">
                  <Icon icon={UserIcon} /> Tài khoản của tôi · 2FA
                </Link>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={() => setTheme(isDark ? "light" : "dark")}>
              <Icon icon={isDark ? Sun03Icon : Moon02Icon} />
              {isDark ? "Giao diện sáng" : "Giao diện tối"}
              <kbd className="ml-auto font-mono text-xs text-muted-foreground">D</kbd>
            </DropdownMenuItem>
            <DropdownMenuCheckboxItem
              checked={reduce}
              onCheckedChange={(v) => {
                setReduce(Boolean(v));
                setReduceTransparency(Boolean(v));
              }}
            >
              <Icon icon={ViewIcon} /> Giảm trong suốt
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => signOut({ callbackUrl: "/" })}>
              <Icon icon={Logout01Icon} /> Đăng xuất
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

/** Tên bước cuối trên đường dẫn của trang con; trang có tên riêng thì ghi ở đây, còn lại là "Chi tiết". */
function deeperLabel(pathname: string) {
  if (/\/(moi|tao)$/.test(pathname)) return "Tạo mới";
  return pathname.endsWith("/cho-phan-hoi") ? "Hồ sơ chờ quá lâu" : "Chi tiết";
}

function Topbar({
  area,
  role,
  current,
  announcements,
  onHelp,
  onCommand,
}: {
  area: ShellArea;
  role: AccountRole | null;
  current?: NavItem;
  announcements: ShellAnnouncement[];
  onHelp: () => void;
  onCommand: () => void;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = useMounted() && resolvedTheme === "dark";
  const pathname = usePathname();
  const deeper = current && pathname !== current.href;
  return (
    // Dưới 768px: một hàng gọn (biểu tượng · tên trang · tìm · hướng dẫn · sáng/tối); thông báo đã có ở nút chuông nổi
    <header className="glass sticky top-2 z-20 flex h-12 items-center gap-1 rounded-2xl pr-1.5 pl-2 md:top-3 md:h-14 md:rounded-3xl md:px-2">
      <SidebarTrigger className="hidden size-10 rounded-full md:inline-flex" aria-label="Thu gọn hoặc mở thanh bên" />
      <Link href={homeOf(area, role)} className="mr-1 shrink-0 md:hidden" aria-label="Trang chủ">
        <LogoMark size={28} decorative />
      </Link>
      <nav aria-label="Đường dẫn" className="min-w-0">
        <ol className="flex min-w-0 items-center gap-1.5 text-sm">
          <li className="hidden shrink-0 text-muted-foreground md:block">
            {area === "admin" ? "Quản trị" : role ? ROLE_INFO[role].label : "Tài khoản"}
          </li>
          {current ? (
            <>
              <li aria-hidden className="hidden text-muted-foreground md:block">
                /
              </li>
              <li className={cn("truncate", deeper ? "text-muted-foreground" : "font-semibold")}>
                {deeper ? <Link href={current.href}>{current.title}</Link> : current.title}
              </li>
              {deeper ? (
                <>
                  <li aria-hidden className="text-muted-foreground">
                    /
                  </li>
                  <li className="truncate font-semibold">{deeperLabel(pathname)}</li>
                </>
              ) : null}
            </>
          ) : null}
        </ol>
      </nav>
      <Ticker items={announcements} />
      <div className="ml-auto flex shrink-0 items-center gap-0.5 md:gap-1">
        {/* Từ 768px: ô tìm nhanh trông như ô nhập, bấm hoặc Ctrl/⌘ + K để mở bảng lệnh */}
        <button
          type="button"
          onClick={onCommand}
          aria-label="Mở bảng tìm nhanh"
          aria-keyshortcuts="Control+K Meta+K"
          className="hidden h-10 w-48 items-center gap-2 rounded-full border border-border bg-background/60 pr-1.5 pl-3.5 text-sm text-muted-foreground transition-colors outline-none hover:border-primary/40 hover:bg-background hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:inline-flex lg:w-60"
        >
          <Icon icon={Search01Icon} size={16} />
          <span className="min-w-0 flex-1 truncate text-left">Tìm nhanh</span>
          <ShortcutHint />
        </button>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 rounded-full md:hidden"
          onClick={onCommand}
          aria-label="Mở bảng tìm nhanh"
        >
          <Icon icon={Search01Icon} size={18} />
        </Button>
        <Button variant="ghost" className="hidden h-10 rounded-full px-3 xl:inline-flex" onClick={onHelp}>
          <Icon icon={HelpCircleIcon} size={18} /> Hướng dẫn
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 rounded-full md:size-10 xl:hidden"
          onClick={onHelp}
          aria-label="Hướng dẫn"
        >
          <Icon icon={HelpCircleIcon} size={18} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 rounded-full md:size-10"
          onClick={() => setTheme(isDark ? "light" : "dark")}
          aria-label="Đổi giao diện sáng/tối (phím D)"
        >
          <Icon icon={isDark ? Sun03Icon : Moon02Icon} size={18} />
        </Button>
      </div>
    </header>
  );
}

/** Ô phím nhỏ (Ctrl, K, Enter, Esc...) dùng ở ô tìm nhanh và chân bảng tìm nhanh. */
const SHORTCUT_KEY =
  "inline-flex h-5 min-w-5 items-center justify-center rounded-[6px] border border-border bg-background px-1.5 font-sans text-[11px] leading-none font-medium text-muted-foreground";

/**
 * Nhãn phím tắt của ô tìm nhanh: "Ctrl K" trên Windows / Linux, "⌘ K" trên máy Apple.
 * Mỗi phím một ô riêng, chữ thường của giao diện (phông mã không có ký hiệu ⌘ nên trước đây bị lệch dòng).
 */
function ShortcutHint() {
  const [apple, setApple] = React.useState(false);
  React.useEffect(() => setApple(/Mac|iPhone|iPad/i.test(navigator.userAgent)), []);
  return (
    <span aria-hidden className="mr-1 flex shrink-0 items-center gap-1">
      <kbd className={SHORTCUT_KEY}>{apple ? "⌘" : "Ctrl"}</kbd>
      <kbd className={SHORTCUT_KEY}>K</kbd>
    </span>
  );
}

function Ticker({ items }: { items: ShellAnnouncement[] }) {
  if (!items.length) return null;
  const hasWarning = items.some((i) => i.level === "warning");
  return (
    <div
      className="mx-3 hidden h-8 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-full bg-background/50 px-3 md:flex"
      role="status"
      aria-live="polite"
    >
      <Icon
        icon={hasWarning ? Alert02Icon : Notification01Icon}
        className={hasWarning ? "text-warning" : "text-brand-blue"}
      />
      <div className="relative min-w-0 flex-1 overflow-hidden">
        <p className="truncate text-[13px] text-muted-foreground">{items.map((i) => i.title).join(" · ")}</p>
      </div>
    </div>
  );
}

function BottomTabs({
  area,
  role,
  pathname,
  groups,
}: {
  area: ShellArea;
  role: AccountRole | null;
  pathname: string;
  groups: NavGroup[];
}) {
  const { setOpenMobile } = useSidebar();
  // Chỉ hiện tab có mục menu tương ứng đã qua lọc quyền / tính năng (vd viewer không có "Chiến dịch")
  const allowed = new Set(groups.flatMap((g) => g.items.map((it) => it.href)));
  const source = area === "admin" ? ADMIN_TABS : role ? ROLE_TABS[role] : [];
  const tabs = source.filter((t) => allowed.has(t.href)).slice(0, 4);
  return (
    <nav
      aria-label="Điều hướng nhanh"
      className="glass fixed inset-x-3 bottom-3 z-30 flex gap-0.5 rounded-3xl p-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] md:hidden"
    >
      {tabs.map((t) => {
        const active = isActive(pathname, t);
        return (
          <NavLink
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-semibold text-muted-foreground",
              active && "bg-background/80 text-primary",
            )}
          >
            <Icon icon={t.icon} size={22} />
            <span className="truncate">{t.title}</span>
          </NavLink>
        );
      })}
      <button
        type="button"
        onClick={() => setOpenMobile(true)}
        className="flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-semibold text-muted-foreground"
      >
        <Icon icon={MENU_ICON} size={22} />
        Menu
      </button>
    </nav>
  );
}

function HelpPanel({
  open,
  onOpenChange,
  helpKey,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  helpKey: string;
}) {
  const [data, setData] = React.useState<{ title: string; content: string } | null | undefined>(undefined);
  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setData(undefined);
    getHelpArticle(helpKey)
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setData(null));
    return () => {
      cancelled = true;
    };
  }, [open, helpKey]);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{data?.title ?? "Hướng dẫn"}</SheetTitle>
          <SheetDescription>Mẹo sử dụng cho trang bạn đang xem.</SheetDescription>
        </SheetHeader>
        <div className="overflow-y-auto px-4 pb-6">
          {data === undefined ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
            </div>
          ) : data ? (
            <Markdown content={data.content} />
          ) : (
            <p className="text-sm text-muted-foreground">Trang này chưa có hướng dẫn.</p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Dòng trong bảng tìm nhanh: bo 12px cho hợp với hộp bo 16px (mặc định của hộp thoại là 16px trong hộp 32px). */
const COMMAND_ITEM = "in-data-[slot=dialog-content]:rounded-xl";

function CommandMenu({
  open,
  onOpenChange,
  groups,
  area,
  role,
  isAdmin,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  groups: NavGroup[];
  area: ShellArea;
  role: AccountRole | null;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = useMounted() && resolvedTheme === "dark";
  const go = (href: string) => {
    onOpenChange(false);
    navigateUnlessUnsaved(href, router.push);
  };
  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Tìm nhanh"
      description="Đi tới trang hoặc chạy lệnh"
      // Bo góc vừa phải (16px) thay cho 32px mặc định của hộp thoại; màn hẹp đặt cao hơn để bàn phím ảo không che
      className="top-[10%] gap-0 rounded-2xl! sm:top-1/4 sm:max-w-lg"
    >
      {/* cmdk bắt buộc có <Command> bao ngoài: thiếu thì ô gõ và danh sách sập ngay khi mở */}
      <Command className="rounded-2xl p-1.5 **:data-[slot=input-group]:h-11 **:data-[slot=input-group]:rounded-xl">
        <CommandInput placeholder="Gõ tên trang hoặc lệnh..." />
        <CommandList className="scroll-slim mt-1 max-h-[min(24rem,55svh)]">
          <CommandEmpty>Không tìm thấy kết quả.</CommandEmpty>
          {groups.map((g, i) => (
            <CommandGroup key={g.label ?? i} heading={g.label ?? "Trang"}>
              {g.items.map((it) => (
                <CommandItem
                  key={it.href}
                  value={`${it.title} ${it.href}`}
                  onSelect={() => go(it.href)}
                  className={COMMAND_ITEM}
                >
                  <Icon icon={it.icon} /> {it.title}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
          <CommandGroup heading="Lệnh">
            {role === "CANDIDATE" ? (
              <CommandItem onSelect={() => go("/app/tao-cv")} className={COMMAND_ITEM}>
                <Icon icon={ArrowRight01Icon} /> Tạo CV mới
              </CommandItem>
            ) : null}
            {role === "EMPLOYER" ? (
              <CommandItem onSelect={() => go("/app/tin-tuyen-dung/moi")} className={COMMAND_ITEM}>
                <Icon icon={ArrowRight01Icon} /> Đăng tin mới
              </CommandItem>
            ) : null}
            {isAdmin ? (
              <CommandItem onSelect={() => go(area === "admin" ? "/app" : "/admin")} className={COMMAND_ITEM}>
                <Icon icon={ArrowRight01Icon} /> {area === "admin" ? "Mở giao diện người dùng" : "Mở trang quản trị"}
              </CommandItem>
            ) : null}
            <CommandItem
              className={COMMAND_ITEM}
              onSelect={() => {
                setTheme(isDark ? "light" : "dark");
                onOpenChange(false);
              }}
            >
              <Icon icon={isDark ? Sun03Icon : Moon02Icon} /> Đổi giao diện sáng/tối
            </CommandItem>
          </CommandGroup>
        </CommandList>
        {/* Gợi ý phím: chỉ có ích khi dùng bàn phím nên ẩn ở màn hẹp */}
        <div
          aria-hidden
          className="mt-1 hidden items-center gap-4 border-t border-border/60 px-3 pt-2.5 pb-1.5 text-xs text-muted-foreground sm:flex"
        >
          <span className="flex items-center gap-1.5">
            <kbd className={SHORTCUT_KEY}>↑</kbd>
            <kbd className={SHORTCUT_KEY}>↓</kbd> Di chuyển
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className={SHORTCUT_KEY}>Enter</kbd> Mở
          </span>
          <span className="ml-auto flex items-center gap-1.5">
            <kbd className={SHORTCUT_KEY}>Esc</kbd> Đóng
          </span>
        </div>
      </Command>
    </CommandDialog>
  );
}
