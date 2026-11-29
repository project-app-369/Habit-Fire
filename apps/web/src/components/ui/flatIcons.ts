import {
  Apple,
  Bed,
  Bike,
  BookOpen,
  Brain,
  Briefcase,
  Brush,
  Camera,
  Coffee,
  Droplet,
  Dumbbell,
  Flame,
  Footprints,
  Gamepad2,
  Guitar,
  Heart,
  Laptop,
  Leaf,
  Mail,
  MessageCircle,
  Moon,
  Music,
  NotebookPen,
  Palette,
  PawPrint,
  PenLine,
  Phone,
  PiggyBank,
  Pill,
  Salad,
  ShoppingCart,
  Smile,
  Sparkles,
  Sun,
  Target,
  Timer,
  TrendingUp,
  Trophy,
  Users,
  UtensilsCrossed,
  Wind,
  type LucideIcon,
} from "lucide-react";

/**
 * Flat line icons the user can pick for a habit or task, stored as "i:<key>:<colour index>"
 * in the same `icon` column as emoji (max 16 characters). Keys are short and stable.
 */
export const FLAT_ICONS: Record<string, LucideIcon> = {
  water: Droplet,
  run: Footprints,
  bike: Bike,
  gym: Dumbbell,
  salad: Salad,
  apple: Apple,
  sleep: Bed,
  pill: Pill,
  breathe: Wind,
  heart: Heart,
  book: BookOpen,
  brain: Brain,
  write: PenLine,
  journal: NotebookPen,
  target: Target,
  timer: Timer,
  sun: Sun,
  moon: Moon,
  smile: Smile,
  spark: Sparkles,
  laptop: Laptop,
  work: Briefcase,
  mail: Mail,
  phone: Phone,
  chat: MessageCircle,
  people: Users,
  money: PiggyBank,
  growth: TrendingUp,
  trophy: Trophy,
  flame: Flame,
  coffee: Coffee,
  cook: UtensilsCrossed,
  cart: ShoppingCart,
  clean: Brush,
  leaf: Leaf,
  pet: PawPrint,
  art: Palette,
  music: Music,
  guitar: Guitar,
  camera: Camera,
  game: Gamepad2,
};

/** Colours a flat icon can take (index stored in the icon string). */
export const ICON_COLORS = [
  "#f5f5f4",
  "#f87171",
  "#fb923c",
  "#facc15",
  "#a3e635",
  "#4ade80",
  "#2dd4bf",
  "#38bdf8",
  "#818cf8",
  "#c084fc",
  "#f472b6",
  "#a8a29e",
] as const;

export interface FlatIconValue {
  key: string;
  color: string;
  colorIndex: number;
  Icon: LucideIcon;
}

export function encodeFlatIcon(key: string, colorIndex: number) {
  return `i:${key}:${colorIndex}`;
}

/** The flat icon in a stored icon string, or null when it is an emoji (or empty). */
export function parseFlatIcon(value: string | null | undefined): FlatIconValue | null {
  if (!value?.startsWith("i:")) return null;
  const [, key = "", idx = "0"] = value.split(":");
  const Icon = FLAT_ICONS[key];
  if (!Icon) return null;
  const colorIndex = Math.max(0, Math.min(ICON_COLORS.length - 1, Number(idx) || 0));
  return { key, color: ICON_COLORS[colorIndex]!, colorIndex, Icon };
}
