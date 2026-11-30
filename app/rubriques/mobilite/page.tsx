import type { Metadata } from "next";
import { getT } from "../../../lib/i18n/server";
import { PaintedLandscape } from "../../../components/botanical-artwork";
import { MobilityPlanner } from "../../../components/mobility/mobility-planner";
import { getCountries } from "../../../lib/mobility/countries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("Mobilité internationale"),
    description: t("Préparez votre séjour à l’étranger avec une checklist personnalisée et un assistant local."),
  };
}

export default async function MobilityPage() {
  const t = await getT();
  return (
    <div className="module-page painted-world" data-world="mobilite">
      <PaintedLandscape scene="mobilite" />
      <MobilityPlanner countries={getCountries(t.locale)} />
    </div>
  );
}
