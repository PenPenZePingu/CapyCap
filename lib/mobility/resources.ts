import type { MobilityProfile } from "./profile";

const euCountries = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "));

type OfficialResource = { title: string; url: string };

export function getOfficialResources(profile: MobilityProfile): OfficialResource[] {
  const links: OfficialResource[] = [];

  if (euCountries.has(profile.destination)) {
    if (!euCountries.has(profile.nationality)) {
      links.push({
        title: "Portail de l’immigration de l’UE · Ressortissants de pays tiers",
        url: "https://home-affairs.ec.europa.eu/policies/migration-and-asylum/eu-immigration-portal_en",
      });
    } else if (profile.nationality !== profile.destination && profile.type !== "internship") {
      links.push({
        title: "Your Europe · Étudier dans un autre pays de l’UE",
        url: "https://europa.eu/youreurope/citizens/residence/residence-rights/students/index_fr.htm",
      });
    }
  }

  if (profile.type === "exchange") {
    links.push({
      title: "Erasmus+ · Échanges universitaires",
      url: "https://erasmus-plus.ec.europa.eu/fr/opportunities/individuals/students/studying-abroad",
    });
  }
  if (profile.type === "internship") {
    links.push({
      title: "Erasmus+ · Stages à l’étranger",
      url: "https://erasmus-plus.ec.europa.eu/fr/opportunities/individuals/students/traineeships-abroad-for-students",
    });
  }
  if (profile.nationality === "FR" && profile.destination !== "FR") {
    links.push({
      title: "France Diplomatie · Conseils aux voyageurs",
      url: "https://www.diplomatie.gouv.fr/fr/conseils-aux-voyageurs",
    });
  }

  return links;
}
