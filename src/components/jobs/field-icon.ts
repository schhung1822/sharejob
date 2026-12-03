import {
  AiBrain01Icon,
  Briefcase01Icon,
  Calculator01Icon,
  ChartLineData01Icon,
  CustomerSupportIcon,
  Database01Icon,
  Megaphone01Icon,
  Mortarboard02Icon,
  PaintBoardIcon,
  QuillWrite01Icon,
  ShoppingCart01Icon,
  SourceCodeIcon,
  Store01Icon,
  Task01Icon,
  UserSearch01Icon,
  WorkflowSquare03Icon,
} from "@hugeicons/core-free-icons";
import type { IconType } from "@/components/icon";

/** Icon theo slug ngành trong danh mục gốc; ngành admin thêm mới dùng icon mặc định. */
const FIELD_ICONS: Record<string, IconType> = {
  marketing: Megaphone01Icon,
  "digital-marketing": ChartLineData01Icon,
  automation: WorkflowSquare03Icon,
  "ai-agent": AiBrain01Icon,
  it: SourceCodeIcon,
  data: Database01Icon,
  content: QuillWrite01Icon,
  design: PaintBoardIcon,
  sales: Store01Icon,
  "customer-service": CustomerSupportIcon,
  hr: UserSearch01Icon,
  finance: Calculator01Icon,
  operations: Task01Icon,
  ecommerce: ShoppingCart01Icon,
  education: Mortarboard02Icon,
};

export function fieldIcon(slug: string): IconType {
  return FIELD_ICONS[slug] ?? Briefcase01Icon;
}
