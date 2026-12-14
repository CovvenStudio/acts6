import {
  Amphora,
  Apple,
  Baby,
  Banana,
  Bean,
  Beef,
  Cake,
  Candy,
  Carrot,
  Cherry,
  Citrus,
  Coffee,
  Container,
  Cookie,
  CookingPot,
  Croissant,
  CupSoda,
  Drumstick,
  Egg,
  Fish,
  GlassWater,
  Grape,
  Ham,
  LeafyGreen,
  Milk,
  Nut,
  Package,
  Salad,
  ShoppingBasket,
  ShowerHead,
  Soup,
  SprayCan,
  Toilet,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { foodIcon, foodIconGroup, type Food, type FoodIconName } from "@/lib/junta-types";

const icons: Record<FoodIconName, LucideIcon> = {
  Amphora,
  Apple,
  Baby,
  Banana,
  Bean,
  Beef,
  Cake,
  Candy,
  Carrot,
  Cherry,
  Citrus,
  Coffee,
  Container,
  Cookie,
  CookingPot,
  Croissant,
  CupSoda,
  Drumstick,
  Egg,
  Fish,
  GlassWater,
  Grape,
  Ham,
  LeafyGreen,
  Milk,
  Nut,
  Package,
  Salad,
  ShoppingBasket,
  ShowerHead,
  Soup,
  SprayCan,
  Toilet,
  Wheat,
};

/** A food's icon in a small tile, tinted by kind (grains, protein, drinks, produce…). */
export function FoodIcon({
  food,
  icon,
  size = "md",
}: {
  food?: Pick<Food, "name" | "icon">;
  icon?: FoodIconName;
  size?: "sm" | "md" | "lg";
}) {
  const name = icon ?? foodIcon(food!);
  const Icon = icons[name];
  return (
    <span className={`food-tile ${size} food-${foodIconGroup(name)}`} aria-hidden>
      <Icon />
    </span>
  );
}
