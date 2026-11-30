"use client";
import { useT } from "../lib/i18n/client";


import { useDecorativeMotion } from "../lib/preferences";
import Image from "next/image";
import { useEffect, useState } from "react";
import { resolveCapyAsset, type CapyAnimationName, type CapyMood, type CapyRole } from "../lib/capy-assets";

type MascotProps = {
  role?: CapyRole;
  mood?: CapyMood;
  size?: "xs" | "sm" | "md" | "lg" | "hero";
  alt?: string;
  eager?: boolean;
  playKey?: number;
  preview?: CapyAnimationName;
};

function CapyMedia({ asset, alt, eager }: { asset: ReturnType<typeof resolveCapyAsset>; alt: string; eager: boolean }) {
  const t = useT();
  const [ended, setEnded] = useState(false);
  const animated = useDecorativeMotion();
  const motion = animated ? asset.motion : undefined;
  const durationMs = motion?.durationMs;

  useEffect(() => {
    if (!durationMs) return;
    const timeout = window.setTimeout(() => setEnded(true), durationMs);
    return () => window.clearTimeout(timeout);
  }, [durationMs]);

  const activeMotion = ended ? undefined : motion;

  return (
    <picture>
      {activeMotion?.kind === "gif" && (
        <source media="(prefers-reduced-motion: no-preference)" srcSet={activeMotion.src} />
      )}
      <Image
        src={asset.motion?.poster ?? asset.src}
        alt={t(alt)}
        width={512}
        height={512}
        unoptimized
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        onError={activeMotion ? () => setEnded(true) : undefined}
      />
    </picture>
  );
}

export function CapyMascot({
  role = "classique", mood = "idle", size = "md", alt = "", eager = false, playKey = 0, preview,
}: MascotProps) {
  const t = useT();
  const asset = resolveCapyAsset(role, mood, preview);
  return (
    <span className="capy-mascot" data-size={size} aria-hidden={alt ? undefined : true}>
      <CapyMedia key={[role, mood, preview, playKey].join(":")} asset={asset} alt={t(alt)} eager={eager} />
    </span>
  );
}
