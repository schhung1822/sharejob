import {
  AiBrain01Icon,
  Airplane01Icon,
  AnchorIcon,
  BedIcon,
  Briefcase01Icon,
  ChartHistogramIcon,
  CodeIcon,
  Coins01Icon,
  CubeIcon,
  DeliveryTruck01Icon,
  FactoryIcon,
  FlashIcon,
  FlowerIcon,
  Globe02Icon,
  Home01Icon,
  LaptopIcon,
  Leaf01Icon,
  Megaphone01Icon,
  Mortarboard02Icon,
  Orbit01Icon,
  PaintBoardIcon,
  Plant01Icon,
  QuillWrite01Icon,
  ShoppingBag01Icon,
  ShoppingCart01Icon,
  SourceCodeIcon,
  StarIcon,
  Store01Icon,
  Sun03Icon,
  UserGroupIcon,
  Video01Icon,
  WorkflowSquare03Icon,
} from "@hugeicons/core-free-icons";
import type { IconType } from "@/components/icon";

/**
 * Hình vẽ trong logo của các công ty MINH HOẠ (công ty không có thật nên logo do mình tự thiết kế:
 * ô màu thương hiệu + một hình vẽ hợp ngành). Khoá ở đây khớp `mark.glyph` trong dữ liệu công ty.
 */
const GLYPHS: Record<string, IconType> = {
  code: SourceCodeIcon,
  brackets: CodeIcon,
  laptop: LaptopIcon,
  brain: AiBrain01Icon,
  flow: WorkflowSquare03Icon,
  orbit: Orbit01Icon,
  chart: ChartHistogramIcon,
  coins: Coins01Icon,
  bag: ShoppingBag01Icon,
  cart: ShoppingCart01Icon,
  store: Store01Icon,
  truck: DeliveryTruck01Icon,
  anchor: AnchorIcon,
  factory: FactoryIcon,
  flash: FlashIcon,
  cube: CubeIcon,
  leaf: Leaf01Icon,
  plant: Plant01Icon,
  flower: FlowerIcon,
  sun: Sun03Icon,
  plane: Airplane01Icon,
  bed: BedIcon,
  home: Home01Icon,
  video: Video01Icon,
  megaphone: Megaphone01Icon,
  quill: QuillWrite01Icon,
  paint: PaintBoardIcon,
  cap: Mortarboard02Icon,
  star: StarIcon,
  people: UserGroupIcon,
  globe: Globe02Icon,
};

export const COMPANY_GLYPH_KEYS = Object.keys(GLYPHS);

export function companyGlyph(key: string): IconType {
  return GLYPHS[key] ?? Briefcase01Icon;
}
