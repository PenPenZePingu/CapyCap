import { AnimatedLink as Link } from "./animated-link";
import type { ReactNode } from "react";

type StickerCardProps = {
  href: string;
  accent: "lavender" | "pink" | "yellow";
  label: string;
  title: string;
  icon: ReactNode;
};

export function StickerCard({ href, accent, label, title, icon }: StickerCardProps) {
  return (
    <Link className="sticker-card" data-accent={accent} href={href}>
      <span className="sticker-card-label">{label}</span>
      <h2>{title}</h2>
      <span className="sticker-card-illustration" aria-hidden="true">{icon}</span>
    </Link>
  );
}
