"use client";

import * as React from "react";

/*
 * Hiệu ứng "Animated Content" của React Bits (https://reactbits.dev): khối trượt vào, hiện dần,
 * phóng nhẹ khi cuộn tới; nhiều thẻ vào cùng lúc thì lần lượt. Viết lại bằng Web Animations API để
 * không thêm GSAP, và để nội dung chỉ bị giấu khi JavaScript đã chạy (bản gốc giấu sẵn từ máy chủ).
 *
 * Gắn một lần ở layout. Đánh dấu trong trang:
 *   .reveal          cả khối (nếu bên trong có .reveal-grid thì từng phần của khối vào riêng)
 *   .reveal-grid     từng phần tử con
 *   data-from="left" | "right"   trượt ngang thay vì từ dưới lên
 *   data-no-reveal   bỏ qua phần tử này (vd đích mà nút bấm cuộn tới)
 */

const DURATION = 900;
const STAGGER = 120;
/** Đường cong power3.out của bản gốc */
const EASING = "cubic-bezier(0.215, 0.61, 0.355, 1)";
const SELECTOR = ".reveal, .reveal-grid > *";

const OFFSETS: Record<string, string> = { left: "-6rem 0", right: "6rem 0" };

/** Khối có lưới bên trong thì không trượt cả cục: lấy từng phần quanh lưới, còn lưới đã tính theo phần tử con. */
function pieces(el: Element): Element[] {
  if (el.classList.contains("reveal-grid")) return [];
  if (!el.querySelector(".reveal-grid")) return [el];
  return Array.from(el.children).flatMap(pieces);
}

export function AnimatedContent() {
  React.useEffect(() => {
    // Người chọn giảm chuyển động: không đụng gì, trang đứng yên
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window) || !("animate" in Element.prototype)) return;

    const waiting = new Map<Element, Animation>();
    const seen = new WeakSet<Element>();

    const observer = new IntersectionObserver(
      (entries) => {
        let place = 0;
        for (const { target, isIntersecting } of entries) {
          const animation = isIntersecting ? waiting.get(target) : undefined;
          if (!animation) continue;
          waiting.delete(target);
          observer.unobserve(target);
          animation.effect?.updateTiming({ delay: Math.min(place++, 6) * STAGGER });
          animation.play();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );

    /** Hiện ngay, không chạy hiệu ứng. */
    const show = (el: Element) => {
      waiting.get(el)?.cancel();
      waiting.delete(el);
      observer.unobserve(el);
    };

    const prepare = (el: Element, firstLoad: boolean) => {
      if (seen.has(el) || el.hasAttribute("data-no-reveal")) return;
      seen.add(el);
      // Lúc mở trang, thứ đã nằm trong màn hình thì để yên để khỏi chớp tắt
      if (firstLoad && el.getBoundingClientRect().top < window.innerHeight) return;
      const animation = el.animate(
        [
          { opacity: 0, translate: OFFSETS[el.getAttribute("data-from") ?? ""] ?? "0 5rem", scale: "0.94" },
          { opacity: 1, translate: "0 0", scale: "1" },
        ],
        { duration: DURATION, easing: EASING, fill: "both" },
      );
      animation.pause();
      // Chạy xong thì gỡ hẳn để hiệu ứng rê chuột của thẻ hoạt động lại
      animation.onfinish = () => animation.cancel();
      waiting.set(el, animation);
      observer.observe(el);
    };

    const scan = (root: Element, firstLoad: boolean) => {
      const found = Array.from(root.querySelectorAll(SELECTOR));
      if (root.matches(SELECTOR)) found.unshift(root);
      for (const el of found) {
        for (const piece of el.matches(".reveal-grid > *") ? [el] : pieces(el)) prepare(piece, firstLoad);
      }
    };

    scan(document.body, true);
    // Chuyển trang hay đổi bộ lọc: nội dung mới cũng trượt vào
    const added = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) if (node instanceof Element) scan(node, false);
      }
    });
    added.observe(document.body, { childList: true, subtree: true });

    // Bấm link neo trong trang: hiện sẵn khối đích để cuộn tới đúng chỗ
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href*='#']") : null;
      if (!(link instanceof HTMLAnchorElement) || link.pathname !== window.location.pathname) return;
      const target = document.getElementById(decodeURIComponent(link.hash.slice(1)));
      if (!target) return;
      for (const el of Array.from(waiting.keys())) if (el.contains(target)) show(el);
    };
    const showAll = () => Array.from(waiting.keys()).forEach(show);

    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeprint", showAll);
    return () => {
      added.disconnect();
      showAll();
      observer.disconnect();
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeprint", showAll);
    };
  }, []);

  return null;
}
