import type { Metadata } from "next";
import { MobilityPlanner } from "../../../components/mobility/mobility-planner";
import { getCountries } from "../../../lib/mobility/countries";

export const metadata: Metadata = {
  title: "Mobilité internationale",
  description: "Préparez votre séjour à l’étranger avec une checklist personnalisée et un assistant local.",
};

export default function MobilityPage() {
  return (
    <div className="module-page painted-world" data-world="mobilite">
      <MobilityPlanner countries={getCountries()} />
    </div>
  );
}
