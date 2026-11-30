"use client";

import { useT } from "../lib/i18n/client";
type KineticHeadingProps = {
  id: string;
  first: string;
  second: string;
  accessibleTitle?: string;
};

export function KineticHeading({ id, first, second, accessibleTitle }: KineticHeadingProps) {
  const t = useT();
  return (
    <h1 className="hero-title" id={id} aria-label={t(accessibleTitle)}>
      <span className="first-line">{t(first)}</span>{" "}
      <span className="second-line">{t(second)}</span>
    </h1>
  );
}
