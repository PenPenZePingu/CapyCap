export type SourceKind = "authority" | "consular" | "university" | "programme";

const authorities: Record<string, string[]> = {
  AU: ["homeaffairs.gov.au", "dfat.gov.au"],
  BE: ["dofi.ibz.be", "diplomatie.belgium.be", "belgium.be"],
  CA: ["canada.ca", "international.gc.ca", "quebec.ca"],
  CH: ["sem.admin.ch", "eda.admin.ch", "ch.ch"],
  DE: ["auswaertiges-amt.de", "make-it-in-germany.com", "bamf.de", "gesetze-im-internet.de"],
  DK: ["nyidanmark.dk", "um.dk"],
  ES: ["exteriores.gob.es", "inclusion.gob.es", "boe.es"],
  FR: ["france-visas.gouv.fr", "service-public.fr", "service-public.gouv.fr", "diplomatie.gouv.fr", "legifrance.gouv.fr"],
  GB: ["gov.uk"],
  IE: ["irishimmigration.ie", "gov.ie", "ireland.ie"],
  IT: ["esteri.it", "interno.gov.it"],
  JP: ["mofa.go.jp", "moj.go.jp"],
  KR: ["visa.go.kr", "mofa.go.kr", "hikorea.go.kr"],
  NL: ["ind.nl", "netherlandsworldwide.nl", "government.nl"],
  NO: ["udi.no", "regjeringen.no", "norway.no"],
  NZ: ["immigration.govt.nz", "mfat.govt.nz"],
  PT: ["aima.gov.pt", "mne.gov.pt", "gov.pt"],
  SE: ["migrationsverket.se", "swedenabroad.se", "government.se"],
  SG: ["ica.gov.sg", "mom.gov.sg", "mfa.gov.sg"],
  US: ["travel.state.gov", "uscis.gov", "ice.gov", "usembassy.gov"],
};

const universities: Record<string, Record<string, string[]>> = {
  AU: { "unimelb.edu.au": ["melbourne"], "uq.edu.au": ["queensland"], "sydney.edu.au": ["sydney"] },
  CA: { "mcgill.ca": ["mcgill"], "umontreal.ca": ["universite de montreal"], "ulaval.ca": ["laval"],
    "ubc.ca": ["british columbia", "ubc"], "utoronto.ca": ["university of toronto"], "uottawa.ca": ["ottawa"],
    "concordia.ca": ["concordia"], "uqam.ca": ["uqam"], "polymtl.ca": ["polytechnique montreal"] },
  DE: { "tum.de": ["munich", "tum"], "fu-berlin.de": ["freie universitat", "free university of berlin"],
    "hu-berlin.de": ["humboldt"], "uni-heidelberg.de": ["heidelberg"] },
  FR: { "univ-paris-saclay.fr": ["paris saclay"], "sorbonne-universite.fr": ["sorbonne universite"],
    "sciencespo.fr": ["sciences po"], "unistra.fr": ["strasbourg"], "univ-reunion.fr": ["universite de la reunion"],
    "univ-lyon1.fr": ["lyon 1"], "univ-lyon2.fr": ["lyon 2"], "u-bordeaux.fr": ["universite de bordeaux"] },
  GB: { "ucl.ac.uk": ["ucl", "university college london"], "ox.ac.uk": ["oxford"], "cam.ac.uk": ["cambridge"],
    "ed.ac.uk": ["edinburgh", "edimbourg"], "lse.ac.uk": ["lse", "london school of economics"] },
  JP: { "kanagawa-u.ac.jp": ["kanagawa"], "u-tokyo.ac.jp": ["university of tokyo", "universite de tokyo"] },
  NL: { "uva.nl": ["university of amsterdam", "uva"], "tudelft.nl": ["delft"], "uu.nl": ["utrecht"] },
};

const eu = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "));
const academicSuffix: Record<string, string> = {
  AU: "edu.au", GB: "ac.uk", IE: "edu.ie", JP: "ac.jp", KR: "ac.kr", NZ: "ac.nz", SG: "edu.sg", US: "edu",
};

const under = (host: string, domain: string) => host === domain || host.endsWith("." + domain);
const fold = (value: string) => " " + value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";

export function authorityDomains(destination: string) {
  const suffix = destination.toLowerCase();
  return [...(authorities[destination] ?? ["gov." + suffix, "gouv." + suffix, "go." + suffix, "govt." + suffix]),
    ...(eu.has(destination) ? ["europa.eu"] : [])];
}

export function institutionDomains(destination: string, name: string) {
  const label = fold(name);
  return Object.entries(universities[destination] ?? {}).filter(([, aliases]) => aliases.some((alias) =>
    label.includes(" " + alias + " "))).map(([domain]) => domain);
}

export function officialUrl(input: unknown) {
  if (typeof input !== "string" || input.length > 1200) return;
  try {
    const url = new URL(input);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.hostname.endsWith(".")) return;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) if (/^(utm_|gclid$|fbclid$|srsltid$)/i.test(key)) url.searchParams.delete(key);
    return url;
  } catch { /* Ignore malformed provider links. */ }
}

export function sourceKind(url: URL, destination: string): SourceKind | undefined {
  const host = url.hostname;
  if (under(host, "erasmus-plus.ec.europa.eu")) return "programme";
  if (eu.has(destination) &&
      (under(host, "europa.eu") && url.pathname.startsWith("/youreurope/citizens/") ||
        under(host, "home-affairs.ec.europa.eu") && url.pathname.includes("/eu-immigration-portal"))) return "authority";
  if (destination !== "FR" && under(host, "diplomatie.gouv.fr") && /^\/fr\/conseils-aux-voyageurs(?:\/|$)/.test(url.pathname)) return "consular";
  const suffix = destination.toLowerCase();
  if ((authorities[destination] ?? []).some((domain) => under(host, domain)) ||
      ["gov.", "gouv.", "go.", "govt."].some((prefix) => under(host, prefix + suffix))) return "authority";
  const academic = academicSuffix[destination];
  if ((academic && host.endsWith("." + academic)) || Object.keys(universities[destination] ?? {}).some((domain) => under(host, domain))) {
    return "university";
  }
}

export function matchesInstitution(url: URL, title: string, destination: string, name: string) {
  const candidates = institutionDomains(destination, name);
  if (candidates.length) return candidates.some((domain) => under(url.hostname, domain));
  return name.trim().length >= 5 && fold(title).includes(fold(name));
}
