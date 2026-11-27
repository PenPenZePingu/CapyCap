import Image, { getImageProps, type StaticImageData } from "next/image";
import home from "../DESIGN CAPPY/illustrations_pretes/01_accueil_conserve.webp";
import housing from "../DESIGN CAPPY/illustrations_pretes/02_logement_redessine.webp";
import career from "../public/capy/botanical/emploi.webp";
import applications from "../public/capy/botanical/candidatures.webp";
import reminders from "../public/capy/botanical/rappels.webp";
import travel from "../public/capy/botanical/mobilite.webp";
import projects from "../public/capy/botanical/projets.webp";
import wideHome from "../public/capy/botanical/wide/accueil.webp";
import wideHousing from "../public/capy/botanical/wide/logement.webp";
import wideCareer from "../public/capy/botanical/wide/emploi.webp";
import wideApplications from "../public/capy/botanical/wide/candidatures.webp";
import wideReminders from "../public/capy/botanical/wide/rappels.webp";
import wideTravel from "../public/capy/botanical/wide/mobilite.webp";
import wideProjects from "../public/capy/botanical/wide/projets.webp";
import { BotanicalDecor } from "./botanical-decor";

export const botanicalArtwork: Readonly<Partial<Record<string, StaticImageData>>> = {
  accueil: home,
  logement: housing,
  emploi: career,
  candidatures: applications,
  rappels: reminders,
  mobilite: travel,
  projets: projects,
};

const landscapes: Readonly<Partial<Record<string, StaticImageData>>> = {
  accueil: wideHome,
  logement: wideHousing,
  emploi: wideCareer,
  candidatures: wideApplications,
  rappels: wideReminders,
  mobilite: wideTravel,
  projets: wideProjects,
};

export function BotanicalArtwork({ scene, sizes, preload = false, panoramic = false }: {
  scene: string; sizes: string; preload?: boolean; panoramic?: boolean;
}) {
  const illustration = Object.hasOwn(botanicalArtwork, scene) ? botanicalArtwork[scene] : undefined;
  if (!illustration) return null;
  const landscape = panoramic && Object.hasOwn(landscapes, scene) ? landscapes[scene] : undefined;
  if (landscape) {
    const desktop = getImageProps({ src: landscape, alt: "", sizes }).props;
    const mobile = getImageProps({ src: illustration, alt: "", sizes, className: "botanical-artwork", loading: preload ? "eager" : "lazy",
      fetchPriority: preload ? "high" : undefined }).props;

    return <picture className="panoramic-artwork">
      <source media="(min-width: 781px)" sizes={desktop.sizes} srcSet={desktop.srcSet} />
      <img {...mobile} alt="" />
    </picture>;
  }

  return <Image className="botanical-artwork" src={illustration} sizes={sizes} alt="" fill preload={preload} />;
}

export function PaintedAvatar({ scene = "accueil" }: { scene?: string }) {
  return <span className="cappy-art-avatar" data-portrait={scene} aria-hidden="true">
    <BotanicalArtwork scene={scene} sizes="72px" />
  </span>;
}

const supportingLandscapes: Readonly<Partial<Record<string, string>>> = {
  formations: "emploi",
  demarches: "candidatures",
  aides: "logement",
  evenements: "rappels",
  agents: "projets",
};

export function PaintedLandscape({ scene }: { scene: string }) {
  const landscape = Object.hasOwn(supportingLandscapes, scene) ? supportingLandscapes[scene] ?? scene : scene;
  return <div className="world-landscape" aria-hidden="true">
    <BotanicalArtwork scene={landscape} sizes="100vw" panoramic preload />
    <BotanicalDecor scene={scene} petals={scene === "accueil"} />
  </div>;
}

export function ChapterScenery({ scene }: { scene: string }) {
  return <div className="chapter-scenery" aria-hidden="true">
    <div className="chapter-paint">
      <BotanicalArtwork scene={scene} sizes="(max-width: 720px) 100vw, 87vw" panoramic />
      <BotanicalDecor scene={scene} />
    </div>
  </div>;
}
