"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";

// Tách riêng để thư viện vật lý (matter-js) chỉ tải khi trang 404 thật sự hiện ra
const FolderFloat = dynamic(() => import("@/components/reactbits/folder-float"), { ssr: false });

/** Trang gợi ý. Chỉ đặt trang luôn tồn tại và không cần đăng nhập. */
const SUGGESTIONS = [
  { label: "Tìm việc làm", value: "/viec-lam" },
  { label: "Bản đồ việc làm", value: "/ban-do-viec-lam" },
  { label: "Tạo CV bằng AI", value: "/cv-ai" },
  { label: "Cẩm nang xin việc", value: "/cam-nang" },
  { label: "Đăng tin tuyển dụng", value: "/nha-tuyen-dung" },
  { label: "Chương trình cộng tác viên", value: "/cong-tac-vien" },
  { label: "Giới thiệu sharejob.vn", value: "/gioi-thieu" },
];

const FOLDER_HEIGHT = 156;
const TAB = 14;
const LIFT = 30;
const ROW = 52;
const PILL = 34;

/** Số hàng thẻ xếp được trong bề rộng nửa đám mây `spread` - cùng phép ước lượng với component. */
function rowsFor(spread: number) {
  let rows = 1;
  let width = 0;
  let count = 0;
  for (const { label } of SUGGESTIONS) {
    const pill = 28 + label.length * 6.8;
    if (count && width + 12 + pill > spread * 2) {
      rows++;
      width = 0;
      count = 0;
    }
    width += (count ? 12 : 0) + pill;
    count++;
  }
  return rows;
}

/**
 * Thư mục "Có thể bạn quan tâm" (Folder Float của React Bits): mở sẵn, các trang gợi ý trôi lơ lửng phía trên,
 * kéo thả được; bấm vào một trang thì chuyển tới đó.
 */
export function NotFoundFolder() {
  const router = useRouter();
  const box = React.useRef<HTMLDivElement>(null);
  const [spread, setSpread] = React.useState(240);

  React.useEffect(() => {
    const el = box.current;
    if (!el) return;
    const update = () => setSpread(Math.min(260, Math.max(130, Math.floor(el.clientWidth / 2) - 10)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Chừa chỗ cho đám mây phía trên thư mục để nó không đè lên chữ
  const cloud = LIFT + rowsFor(spread) * ROW + PILL;

  return (
    <div
      ref={box}
      className="flex w-full items-end justify-center"
      style={{ paddingTop: cloud, minHeight: cloud + FOLDER_HEIGHT + TAB }}
    >
      <FolderFloat
        key={spread}
        items={SUGGESTIONS}
        label="Có thể bạn quan tâm"
        sublabel={`${SUGGESTIONS.length} trang gợi ý`}
        trigger="click"
        defaultOpen
        closeOnSelect={false}
        physics
        drift={0.5}
        onSelect={(href) => router.push(href)}
        folderColor="#065c40"
        frontColor="#087a55"
        paperColor="#eef2fc"
        itemColor="#ffffff"
        itemTextColor="#1b2233"
        labelColor="#ffffff"
        width={224}
        height={FOLDER_HEIGHT}
        radius={14}
        spread={spread}
        lift={LIFT}
      />
    </div>
  );
}
