export const resumeStyles = ["Professionnel", "Académique", "Minimaliste", "Moderne", "Créatif", "Corporate"] as const;

export type ResumeStyle = {
  preset: typeof resumeStyles[number]; instructions: string; colors: string[];
  columns: 1 | 2; pages: 1 | 2; language: "fr" | "en"; photo: boolean; ats: boolean; target: string;
};

export const initialResumeStyle: ResumeStyle = {
  preset: "Professionnel", instructions: "", colors: [], columns: 2, pages: 1, language: "fr", photo: false, ats: false, target: "",
};

export type ResumeEntry = { heading: string; detail: string; lines: string[] };
export const resumeLayouts = ["editorial", "timeline", "minimal", "sidebar"] as const;
export type ResumeVisual = { layout: typeof resumeLayouts[number]; colors: string[]; decoration: "none" | "light" | "bold"; scale: "compact" | "regular" | "large" };

export type ResumeCopy = {
  title: string; headline: string; contact: string[]; sections: { key: string; title: string; entries: ResumeEntry[] }[]; missing: string[];
};

export type DesignStep =
  | { stage: "pending"; wait: number }
  | { stage: "design"; editUrl?: string };

export function resumeFilename(name: string) {
  const safe = name.normalize("NFKD").replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 85);
  return safe && safe.toLowerCase() !== "cv" ? `CV_${safe}.pdf` : "CV.pdf";
}

export function requestedPages(message: string): 1 | 2 | undefined {
  if (/\b(?:1|une|one|single)\s+pages?\b/i.test(message)) return 1;
  if (/\b(?:2|deux|two)\s+pages?\b/i.test(message)) return 2;
}
