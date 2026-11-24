"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useLiquidNavigation } from "./motion-provider";

type AnimatedLinkProps = Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string };

export function AnimatedLink({ href, replace, scroll, ...props }: AnimatedLinkProps) {
  const request = useLiquidNavigation();

  return (
    <Link {...props} href={href} replace={replace} scroll={scroll} onNavigate={(event) => {
      if (request(href, { replace, scroll })) event.preventDefault();
    }} />
  );
}
