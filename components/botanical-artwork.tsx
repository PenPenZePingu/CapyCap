import Image, { type StaticImageData } from "next/image";
import home from "../DESIGN CAPPY/illustrations_pretes/01_accueil_conserve.webp";
import housing from "../DESIGN CAPPY/illustrations_pretes/02_logement_redessine.webp";
import career from "../public/capy/botanical/emploi.webp";
import applications from "../public/capy/botanical/candidatures.webp";
import reminders from "../public/capy/botanical/rappels.webp";
import travel from "../public/capy/botanical/mobilite.webp";
import projects from "../public/capy/botanical/projets.webp";

export const botanicalArtwork: Readonly<Partial<Record<string, StaticImageData>>> = {
  accueil: home,
  logement: housing,
  emploi: career,
  candidatures: applications,
  rappels: reminders,
  mobilite: travel,
  projets: projects,
};

export function BotanicalArtwork({ scene, sizes, preload = false }: { scene: string; sizes: string; preload?: boolean }) {
  const illustration = Object.hasOwn(botanicalArtwork, scene) ? botanicalArtwork[scene] : undefined;
  if (!illustration) return null;

  return <Image className="botanical-artwork" src={illustration} sizes={sizes} alt="" fill preload={preload} />;
}
