"use client";

import * as React from "react";
import { PauseIcon, PlayIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";

const Paused = React.createContext(false);

/** true khi người xem đã bấm tạm dừng chuyển động ở khối đầu trang này. */
export const useHeroPaused = () => React.useContext(Paused);

/**
 * Bọc khối đầu trang: một nút dừng mọi chuyển động tự chạy bên trong (nền, thẻ bay, thanh trạng thái).
 * Người chọn giảm chuyển động thì mọi thứ vốn đứng yên nên không hiện nút.
 */
export function HeroMotion({ children, className }: { children: React.ReactNode; className?: string }) {
  const [paused, setPaused] = React.useState(false);
  const label = paused ? "Chạy lại chuyển động" : "Tạm dừng chuyển động";

  return (
    <Paused.Provider value={paused}>
      <div data-motion={paused ? "paused" : "running"} className={cn("relative", className)}>
        {children}
        <button
          type="button"
          onClick={() => setPaused((v) => !v)}
          aria-label={label}
          title={label}
          className="absolute right-3 bottom-3 z-20 flex size-8 cursor-pointer items-center justify-center rounded-full border bg-card text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 motion-reduce:hidden"
        >
          <Icon icon={paused ? PlayIcon : PauseIcon} size={14} />
        </button>
      </div>
    </Paused.Provider>
  );
}
