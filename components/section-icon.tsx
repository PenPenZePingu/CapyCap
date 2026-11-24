import type { LucideIcon } from "lucide-react";

export function SectionIcon({ icon: Icon, tone }: { icon: LucideIcon; tone: string }) {
  return (
    <span className="section-icon" data-tone={tone}>
      <Icon size={23} strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}
