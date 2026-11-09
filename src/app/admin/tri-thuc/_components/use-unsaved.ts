"use client";

import * as React from "react";

/**
 * Theo dõi thay đổi chưa lưu so với mốc (baseline) và cảnh báo khi rời trang / tải lại.
 * `markSaved(v)` đặt lại mốc sau khi lưu thành công.
 */
export function useUnsaved<T>(value: T, initial: T) {
  const [baseline, setBaseline] = React.useState(() => JSON.stringify(initial));
  const dirty = React.useMemo(() => JSON.stringify(value) !== baseline, [value, baseline]);

  React.useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const markSaved = React.useCallback((v: T) => setBaseline(JSON.stringify(v)), []);
  return { dirty, markSaved };
}
