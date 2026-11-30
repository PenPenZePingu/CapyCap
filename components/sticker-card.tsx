"use client";

import { useT } from "../lib/i18n/client";
import { AnimatedLink as Link } from "./animated-link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";

type StickerCardProps = {
  href: string;
  accent: "lavender" | "pink" | "yellow";
  title: string;
  icon: ReactNode;
};

export function StickerCard({ href, accent, title, icon }: StickerCardProps) {
  const t = useT();
  return (
    <Link className="sticker-card" data-accent={accent} href={href}>
      <span className="sticker-card-illustration" aria-hidden="true">{t(icon)}</span>
      <span>{t(title)}</span>
      <ArrowUpRight className="sticker-card-arrow" size={16} aria-hidden="true" />
    </Link>
  );
}
