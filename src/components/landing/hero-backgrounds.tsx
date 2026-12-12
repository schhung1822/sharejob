"use client";

import { useTheme } from "next-themes";
import { GlassTiles } from "./glass-tiles";
import { useHeroPaused } from "./hero-motion";

/**
 * Nền khối kêu gọi cuối trang: cùng gạch kính nhưng lật lại, gạch to nằm sát chân trang. Đứng yên.
 */
export function CtaTiles() {
  const dark = useTheme().resolvedTheme === "dark";

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <GlassTiles dark={dark} paused flip />
      <div className="hero-veil absolute inset-0" data-center="" />
    </div>
  );
}

/**
 * Nền đầu ba khu: gạch kính lật ngược. Chỉ trang trí. Kéo lên sau thanh đầu trang để không có mép cắt;
 * `center` = làm dịu nền ở giữa (tiêu đề canh giữa) thay vì ở cột chữ bên trái; `still` = đứng yên (trang không có nút tạm dừng).
 */
export function HeroTiles({ center, still }: { center?: boolean; still?: boolean }) {
  const dark = useTheme().resolvedTheme === "dark";
  const paused = useHeroPaused();

  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-24 bottom-0 -z-10 overflow-hidden">
      <GlassTiles dark={dark} paused={paused || Boolean(still)} />
      <div className="hero-veil absolute inset-0" data-center={center ? "" : undefined} />
    </div>
  );
}
