import type { Metadata } from "next";
import { AnimatedLink as Link } from "../../../components/animated-link";
import { MobilityPlanner } from "../../../components/mobility/mobility-planner";
import { getCountries } from "../../../lib/mobility/countries";

export const metadata: Metadata = {
  title: "Mobilité internationale",
  description: "Préparez votre séjour à l’étranger avec une checklist personnalisée et un assistant local.",
};

export default function MobilityPage() {
  return (
    <div className="module-page">
      <Link className="return-link" href="/">Retour au tableau de bord</Link>
      <MobilityPlanner countries={getCountries()} />
    </div>
  );
}
