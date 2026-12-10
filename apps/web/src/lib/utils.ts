// shadcn/ui のコンポーネントが使う、クラス名を結合する関数。
// clsx で条件付きのクラスをまとめ、tailwind-merge で衝突する Tailwind のクラスを後勝ちにする。
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
