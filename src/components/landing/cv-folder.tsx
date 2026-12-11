"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Bookmark02Icon, SecurityCheckIcon, Upload03Icon, SparklesIcon, StarIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import Folder from "@/components/reactbits/folder";
import { FloatingChip } from "./effects";

// Người và số liệu tưởng tượng, chỉ để minh hoạ (nhân vật vẽ 3D trong public/brand/avatars)
const CVS = [
  {
    name: "Minh Phương",
    job: "Kế toán tổng hợp",
    avatar: "/brand/avatars/ke-toan.webp",
    backdrop: "#bfe6dc",
    skills: ["Excel", "Báo cáo thuế"],
    match: "4/4",
    years: "5 năm",
  },
  {
    name: "Thu Trang",
    job: "Chuyên viên Marketing",
    avatar: "/brand/avatars/marketing.webp",
    backdrop: "#d9ccf5",
    skills: ["Quảng cáo", "Nội dung"],
    match: "4/4",
    years: "4 năm",
  },
  {
    name: "Hoàng Nam",
    job: "Lập trình viên Web",
    avatar: "/brand/avatars/ky-su.webp",
    backdrop: "#c7dbf7",
    skills: ["React", "SQL"],
    match: "3/4",
    years: "6 năm",
  },
];

// Ghi xanh sáng cùng tông nền gạch
const FOLDER_COLOR = "#dae2f6";
const FOLDER_COLORS = {
  "--folder-front-top": "#ffffff",
  "--folder-base": "#eef2fc",
  "--folder-front-bottom": "#dae2f7",
  "--folder-inside-top": "#c6d1ee",
  "--folder-inside-bottom": "#b2bfe4",
} as React.CSSProperties;

/** Thẻ hồ sơ thu nhỏ trong thư mục. Cỡ chữ đi theo cỡ của thư mục nên mọi kích thước tính bằng em. */
function CvSheet({ name, job, avatar, backdrop, skills, match, years }: (typeof CVS)[number]) {
  const stats = [
    { value: match, label: "Tiêu chí", star: true },
    { value: years, label: "Kinh nghiệm" },
    { value: "PDF", label: "Tệp CV" },
  ];
  return (
    <div
      className="flex h-full flex-col overflow-hidden rounded-[inherit] bg-linear-to-b from-white to-[#e4e9f6] p-[1.15em] text-left leading-tight text-[#1b2233] ring-1 ring-[#c3cce3] ring-inset"
      style={{ fontSize: "calc(7.4px * var(--folder-scale))" }}
    >
      <div className="flex items-start justify-between">
        <span className="size-[3.9em] shrink-0 overflow-hidden rounded-full" style={{ background: backdrop }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={avatar}
            alt=""
            draggable={false}
            className="size-full origin-[50%_12%] scale-[1.3] object-cover object-top"
          />
        </span>
        <span aria-hidden className="text-[#49536e] [&_svg]:size-[1.4em]">
          <Icon icon={Upload03Icon} />
        </span>
      </div>
      <span className="mt-[0.5em] text-[1.5em] font-bold tracking-tight whitespace-nowrap">{name}</span>
      <span className="mt-[0.15em] whitespace-nowrap text-[#5a6279]">{job}</span>
      <span className="mt-[0.7em] flex gap-[0.4em]">
        {skills.map((skill) => (
          <span key={skill} className="rounded-[0.5em] bg-[#dbe2f2] px-[0.55em] py-[0.3em] whitespace-nowrap">
            <span className="block text-[0.88em] font-semibold">{skill}</span>
          </span>
        ))}
      </span>
      <span className="mt-[0.85em] grid grid-cols-3 text-center">
        {stats.map((stat) => (
          <span key={stat.label} className="flex flex-col gap-[0.25em]">
            <span className="flex items-center justify-center gap-[0.25em] font-bold whitespace-nowrap">
              {stat.star ? (
                <span aria-hidden className="text-[#e59a00] [&_svg]:size-[0.95em] [&_svg]:fill-current">
                  <Icon icon={StarIcon} />
                </span>
              ) : null}
              {stat.value}
            </span>
            <span className="whitespace-nowrap text-[#5a6279]">
              <span className="block text-[0.82em]">{stat.label}</span>
            </span>
          </span>
        ))}
      </span>
      <span className="mt-auto flex items-center gap-[0.6em]">
        <span className="flex h-[2.9em] flex-1 items-center justify-center rounded-full bg-[#d3dbef] font-bold">
          Xem CV
        </span>
        <span
          aria-hidden
          className="flex size-[2.9em] shrink-0 items-center justify-center rounded-full bg-[#d3dbef] [&_svg]:size-[1.35em]"
        >
          <Icon icon={Bookmark02Icon} />
        </span>
      </span>
    </div>
  );
}

/**
 * Hình minh hoạ đầu khu ứng viên: một hồ sơ, mở ra mỗi công việc một CV (component Folder của React Bits).
 * Bấm để đóng mở, kéo hoặc bấm vào từng CV để xem.
 */
export function CvFolderShowcase() {
  const box = React.useRef<HTMLDivElement>(null);
  const dark = useTheme().resolvedTheme === "dark";
  // Chờ đo được bề rộng mới vẽ thư mục để cỡ khớp ngay từ đầu
  const [size, setSize] = React.useState<number | null>(null);
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setSize(Math.min(1.5, Math.max(0.62, el.clientWidth / 450))));
    observer.observe(el);
    const timer = window.setTimeout(() => setOpen(true), 1100);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <figure className="relative flex w-full flex-col items-center gap-3">
      <div ref={box} className="relative flex h-[14.5rem] w-full items-end justify-center pb-3 sm:h-[29rem] sm:pb-10">
        <div aria-hidden className="folder-glow absolute inset-x-[8%] bottom-0 h-3/4" />
        {size ? (
          <Folder
            label="Hồ sơ của bạn"
            items={CVS.map((cv) => ({ content: <CvSheet {...cv} /> }))}
            color={FOLDER_COLOR}
            paperColor="#eef1f9"
            // Chuyển sắc nhẹ từ sáng xuống đậm (component chỉ nhận một màu)
            style={FOLDER_COLORS}
            className="cv-folder"
            size={size}
            theme={dark ? "dark" : "light"}
            open={open}
            onOpenChange={setOpen}
            closeOnOutsideClick={false}
            tilt={0.7}
            bounce={0.5}
          />
        ) : null}
        <FloatingChip icon={SparklesIcon} className="top-1 right-0 hidden sm:block">
          Miễn phí cho người tìm việc
        </FloatingChip>
        <FloatingChip icon={SecurityCheckIcon} className="bottom-0 left-0 hidden sm:block">
          AI không đọc thông tin cá nhân
        </FloatingChip>
      </div>
      <figcaption className="max-w-sm text-center text-xs text-muted-foreground">
        <span className="block text-sm font-semibold text-foreground">Mỗi vị trí, một CV được làm riêng</span>
        Bấm thư mục để đóng mở, bấm vào từng thẻ để xem. Hình minh hoạ, người trong thẻ không có thật.
      </figcaption>
    </figure>
  );
}
