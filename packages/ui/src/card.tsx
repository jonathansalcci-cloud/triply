import type { HTMLAttributes } from "react";
import { cn } from "./cn";

export type CardProps = HTMLAttributes<HTMLElement> & { as?: "section" | "div" | "article" | "li" };

export function Card({ as: Tag = "section", className, ...props }: CardProps) {
  return <Tag className={cn("rounded-lg border border-line bg-surface p-4 shadow-sm", className)} {...props} />;
}
