import {
  Baby01Icon,
  BeachIcon,
  Bus01Icon,
  ChartIncreaseIcon,
  Clock01Icon,
  GiftIcon,
  LaptopIcon,
  MoneyBag02Icon,
  Mortarboard01Icon,
  Restaurant01Icon,
  Shield01Icon,
  StethoscopeIcon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import type { IconType } from "@/components/icon";
import type { PerkType } from "@/lib/company-page";

export const PERK_ICONS: Record<PerkType, IconType> = {
  salary: MoneyBag02Icon,
  insurance: Shield01Icon,
  leave: BeachIcon,
  training: Mortarboard01Icon,
  growth: ChartIncreaseIcon,
  flexible: Clock01Icon,
  meal: Restaurant01Icon,
  health: StethoscopeIcon,
  team: UserGroupIcon,
  equipment: LaptopIcon,
  transport: Bus01Icon,
  family: Baby01Icon,
  other: GiftIcon,
};
