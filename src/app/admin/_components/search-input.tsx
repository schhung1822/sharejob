"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";

/** Ô nhập của `SearchForm`: giữ nguyên phần tử khi từ khoá trên URL đổi để con trỏ không mất sau khi tìm. */
export function SearchInput({ query, ...props }: { query: string } & React.ComponentProps<typeof Input>) {
  const ref = React.useRef<HTMLInputElement>(null);
  // Từ khoá đổi từ bên ngoài (bấm "Xoá tìm kiếm", nút Back) thì ô nhập theo giá trị mới
  React.useEffect(() => {
    if (ref.current) ref.current.value = query;
  }, [query]);
  return <Input {...props} ref={ref} defaultValue={query} />;
}
