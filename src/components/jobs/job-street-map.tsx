"use client";

import * as React from "react";
import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { useTheme } from "next-themes";
import { Add01Icon, FireIcon, MinusSignIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";
import { jobGroupColor, type JobGroupKey, type MapJob } from "@/lib/jobboard";
import type { LatLng } from "@/lib/vn-geo";

/** `dark = null`: chưa có ảnh nền tối riêng → dùng ảnh nền sáng kèm bộ lọc màu khi ở giao diện tối. */
export type MapTiles = {
  light: string;
  dark: string | null;
  attribution: Array<{ label: string; url: string | null }>;
};

type MarkerEntry = { marker: Leaflet.Marker; el: HTMLElement; job: MapJob };

const SVG_NS = "http://www.w3.org/2000/svg";
const ZOOM_BUTTON =
  "flex size-9 items-center justify-center outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset disabled:opacity-50";

/**
 * Bản đồ đường phố chỉ xem ở mức đô thị và không kéo ra khỏi khu vực (±0,7 độ quanh tâm tỉnh):
 * ảnh nền của bên thứ ba ở mức thu nhỏ thể hiện Biển Đông và các quần đảo theo cách của họ, mình không kiểm soát
 * được. Xem toàn quốc thì dùng bản đồ "Cả nước" tự vẽ, có Hoàng Sa và Trường Sa.
 */
const MIN_ZOOM = 11;
const AREA_REACH = 0.7;
function areaBounds(L: typeof Leaflet, center: LatLng): Leaflet.LatLngBounds {
  return L.latLngBounds(
    [center[0] - AREA_REACH, center[1] - AREA_REACH],
    [center[0] + AREA_REACH, center[1] + AREA_REACH],
  );
}

/** Biểu tượng ngọn lửa (Hugeicons) cho chấm "nổi bật / tuyển gấp" - dựng bằng DOM vì chấm do Leaflet quản lý. */
function flameIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "15");
  svg.setAttribute("height", "15");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  for (const [tag, attrs] of FireIcon) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attrs)) {
      if (name === "key") continue;
      node.setAttribute(
        name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`),
        name === "strokeWidth" ? "2" : String(value),
      );
    }
    svg.appendChild(node);
  }
  return svg;
}

/** Nội dung tooltip dựng bằng textContent: tên việc, tên công ty là dữ liệu bên ngoài, không ghép vào HTML. */
function tooltipNode(job: MapJob): HTMLElement {
  const root = document.createElement("div");
  const line = (text: string, className: string) => {
    const el = document.createElement("p");
    el.className = className;
    el.textContent = text;
    root.appendChild(el);
  };
  line(job.title, "text-[13px] leading-snug font-semibold");
  line(job.company, "text-xs text-muted-foreground");
  line(job.salary, "mt-0.5 text-xs font-semibold text-primary");
  return root;
}

/**
 * Bản đồ đường phố có chấm việc làm (Leaflet + ảnh nền cấu hình trong Admin › Cài đặt › Bản đồ).
 * Chấm chỉ là lớp nhìn nhanh: bàn phím và trình đọc màn hình dùng danh sách việc làm bên cạnh.
 * - "embedded" (trong trang): không phóng to bằng con lăn, trên màn cảm ứng không kéo bản đồ - để cuộn trang bình thường.
 * - "full" (bản đồ lớn): thao tác đầy đủ.
 */
export function JobStreetMap({
  jobs,
  center,
  zoom,
  tiles,
  activeId,
  visibleGroups,
  onActiveChange,
  mode = "embedded",
  className,
  children,
}: {
  jobs: MapJob[];
  center: LatLng;
  zoom: number;
  tiles: MapTiles;
  activeId: string | null;
  /** null = hiện mọi nhóm ngành; nhóm không nằm trong tập này bị làm mờ */
  visibleGroups: ReadonlySet<JobGroupKey> | null;
  onActiveChange: (id: string | null) => void;
  mode?: "embedded" | "full";
  className?: string;
  /** Nút phủ lên bản đồ (vd "Mở bản đồ lớn") */
  children?: React.ReactNode;
}) {
  const { resolvedTheme } = useTheme();
  const elRef = React.useRef<HTMLDivElement>(null);
  const leafletRef = React.useRef<typeof Leaflet | null>(null);
  const mapRef = React.useRef<Leaflet.Map | null>(null);
  const tileRef = React.useRef<Leaflet.TileLayer | null>(null);
  const layerRef = React.useRef<Leaflet.LayerGroup | null>(null);
  const markersRef = React.useRef(new Map<string, MarkerEntry>());
  const onActiveRef = React.useRef(onActiveChange);
  const viewRef = React.useRef({ center, zoom });
  const [ready, setReady] = React.useState(false);
  const [tilesDown, setTilesDown] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    onActiveRef.current = onActiveChange;
    viewRef.current = { center, zoom };
  });

  // Khởi tạo một lần; Leaflet cần `window` nên chỉ nạp ở trình duyệt
  React.useEffect(() => {
    let cancelled = false;
    let map: Leaflet.Map | null = null;
    let observer: ResizeObserver | null = null;
    const markers = markersRef.current;
    setFailed(false);
    import("leaflet")
      .then((mod) => {
        const el = elRef.current;
        if (cancelled || !el) return;
        const L = (mod as unknown as { default?: typeof Leaflet }).default ?? mod;
        const touch = window.matchMedia("(pointer: coarse)").matches;
        map = L.map(el, {
          center: viewRef.current.center,
          zoom: viewRef.current.zoom,
          minZoom: MIN_ZOOM,
          maxZoom: 17,
          maxBounds: areaBounds(L, viewRef.current.center),
          maxBoundsViscosity: 1,
          zoomControl: false,
          attributionControl: false,
          scrollWheelZoom: mode === "full",
          dragging: mode === "full" || !touch,
        });
        map.on("click", () => onActiveRef.current(null));
        leafletRef.current = L;
        mapRef.current = map;
        layerRef.current = L.layerGroup().addTo(map);
        observer = new ResizeObserver(() => map?.invalidateSize());
        observer.observe(el);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      setReady(false);
      observer?.disconnect();
      map?.remove();
      mapRef.current = null;
      tileRef.current = null;
      layerRef.current = null;
      markers.clear();
    };
  }, [mode, attempt]);

  // Ảnh nền theo giao diện sáng/tối
  React.useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!ready || !L || !map) return;
    const url = resolvedTheme === "dark" && tiles.dark ? tiles.dark : tiles.light;
    setTilesDown(false);
    if (tileRef.current) {
      tileRef.current.setUrl(url);
      return;
    }
    // Chưa ô nào tải được mà đã có lỗi → báo cho người xem (sai khoá, tên miền chưa đăng ký, bị chặn DNS...)
    let loaded = 0;
    const layer = L.tileLayer(url, { maxZoom: 18 });
    layer.on("tileload", () => {
      loaded++;
      setTilesDown(false);
    });
    layer.on("tileerror", () => {
      if (!loaded) setTilesDown(true);
    });
    tileRef.current = layer.addTo(map);
  }, [ready, resolvedTheme, tiles.dark, tiles.light]);

  // Chấm việc làm
  React.useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!ready || !L || !map || !layer) return;
    layer.clearLayers();
    const markers = markersRef.current;
    markers.clear();
    for (const [index, job] of jobs.entries()) {
      const size = job.hot ? 28 : 14;
      const el = document.createElement("span");
      el.className = "job-dot";
      el.style.setProperty("--pop", `${Math.min(index, 60) * 12}ms`);
      el.style.setProperty("--dot", jobGroupColor(job.group));
      if (job.hot) {
        el.dataset.hot = "true";
        el.appendChild(flameIcon());
      }
      const marker = L.marker([job.lat, job.lng], {
        icon: L.divIcon({ html: el, className: "", iconSize: [size, size], iconAnchor: [size / 2, size / 2] }),
        keyboard: false,
        zIndexOffset: job.hot ? 500 : 0,
      });
      marker.bindTooltip(tooltipNode(job), {
        direction: "top",
        offset: [0, -size / 2 - 4],
        className: "job-tip",
        opacity: 1,
      });
      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        onActiveRef.current(job.id);
      });
      marker.addTo(layer);
      markers.set(job.id, { marker, el, job });
    }
  }, [ready, jobs]);

  // Đổi khu vực → đưa khung nhìn về tâm khu vực mới
  const [lat, lng] = center;
  React.useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!ready || !L || !map) return;
    map.setMaxBounds(areaBounds(L, [lat, lng]));
    map.setView([lat, lng], zoom, { animate: false });
  }, [ready, lat, lng, zoom]);

  // Làm mờ nhóm ngành đang ẩn
  React.useEffect(() => {
    if (!ready) return;
    for (const { el, job } of markersRef.current.values()) {
      const dim = visibleGroups !== null && !visibleGroups.has(job.group);
      if (dim) el.dataset.dim = "true";
      else delete el.dataset.dim;
      el.style.pointerEvents = dim ? "none" : "";
    }
  }, [ready, jobs, visibleGroups]);

  // Chấm đang chọn: nổi bật và kéo vào khung nhìn nếu đang nằm ngoài
  React.useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    for (const [id, { el, marker, job }] of markersRef.current) {
      if (id === activeId) {
        el.dataset.active = "true";
        marker.setZIndexOffset(1000);
        if (!map.getBounds().contains([job.lat, job.lng])) map.panTo([job.lat, job.lng]);
      } else if (el.dataset.active) {
        delete el.dataset.active;
        marker.setZIndexOffset(job.hot ? 500 : 0);
      }
    }
  }, [ready, jobs, activeId]);

  return (
    <div
      className={cn("relative isolate overflow-hidden bg-map-sea", className)}
      data-map-dim={resolvedTheme === "dark" && !tiles.dark ? "true" : undefined}
    >
      <div
        ref={elRef}
        className="job-map-canvas absolute inset-0 z-0"
        role="application"
        aria-label="Bản đồ đường phố có chấm việc làm. Danh sách việc làm đi kèm có cùng thông tin."
      />
      {failed ? (
        <div
          role="alert"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 p-6 text-center"
        >
          <p className="text-sm text-muted-foreground">Chưa tải được bản đồ. Bạn thử lại nhé.</p>
          <Button type="button" variant="outline" onClick={() => setAttempt((n) => n + 1)}>
            <Icon icon={RefreshIcon} /> Thử lại
          </Button>
        </div>
      ) : !ready ? (
        <Skeleton className="absolute inset-0 z-10 rounded-none" aria-hidden />
      ) : null}
      <div className="map-top-offset absolute top-3 left-3 z-10 flex flex-col overflow-hidden rounded-4xl border bg-card shadow-sm">
        <button
          type="button"
          aria-label="Phóng to bản đồ"
          disabled={!ready}
          onClick={() => mapRef.current?.zoomIn()}
          className={ZOOM_BUTTON}
        >
          <Icon icon={Add01Icon} />
        </button>
        <span aria-hidden className="h-px bg-border" />
        <button
          type="button"
          aria-label="Thu nhỏ bản đồ"
          disabled={!ready}
          onClick={() => mapRef.current?.zoomOut()}
          className={ZOOM_BUTTON}
        >
          <Icon icon={MinusSignIcon} />
        </button>
      </div>
      {tilesDown ? (
        <p
          role="status"
          className="map-top-offset absolute top-3 left-1/2 z-10 w-max max-w-[70%] -translate-x-1/2 rounded-xl border bg-card px-3 py-1.5 text-center text-xs text-muted-foreground shadow-sm"
        >
          Chưa tải được nền bản đồ - các chấm việc làm vẫn đúng vị trí tương đối.
        </p>
      ) : null}
      {children}
      {/* Ghi nguồn dữ liệu bản đồ - bắt buộc theo giấy phép của nhà cung cấp, mỗi nguồn một liên kết riêng */}
      <p className="absolute right-0 bottom-0 z-10 flex max-w-full flex-wrap justify-end gap-x-1.5 rounded-tl-lg bg-card px-2 py-0.5 text-[11px] leading-snug text-foreground/80">
        {tiles.attribution.map((part, i) => (
          <React.Fragment key={part.label}>
            {i ? <span aria-hidden>·</span> : null}
            {part.url ? (
              <a href={part.url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">
                {part.label}
              </a>
            ) : (
              <span>{part.label}</span>
            )}
          </React.Fragment>
        ))}
      </p>
    </div>
  );
}
