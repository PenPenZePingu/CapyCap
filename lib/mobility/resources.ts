import type { MobilityProfile } from "./profile";

const euCountries = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "));

type OfficialResource = { title: string; url: string };

const immigrationPortals: Record<string, OfficialResource> = {
  AU: { title: "Australie · Vérifier les options de visa", url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-finder" },
  GB: { title: "Royaume-Uni · Vérifier les conditions de visa", url: "https://www.gov.uk/check-uk-visa" },
  US: { title: "États-Unis · Visas et services consulaires", url: "https://travel.state.gov/content/travel/en/us-visas.html" },
};

export function getOfficialResources(profile: MobilityProfile): OfficialResource[] {
  const links: OfficialResource[] = [];
  const immigration = immigrationPortals[profile.destination];
  if (immigration) links.push(immigration);
  if (profile.destination === "CA" && profile.type !== "internship") links.push({
    title: "Canada · Étudier comme étudiant international",
    url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada.html",
  });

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
