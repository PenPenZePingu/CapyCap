import { getT } from "../../lib/i18n/server";
import { AnimatedLink as Link } from "../../components/animated-link";
import { notFound } from "next/navigation";
import { CapyLab } from "../../components/capy-lab";

export default async function CapyLabPage() {
  const t = await getT();
  if (process.env.NODE_ENV !== "development") notFound();

  return (
    <div className="capy-lab">
      <Link className="return-link" href="/">{t("Retour au tableau de bord")}</Link>
      <div className="module-header" data-accent="lavender">
        <h1>Capy Lab</h1>
        <p>{t("Le registre local des mascottes, des états et des animations du kit.")}</p>
      </div>
      <CapyLab />
    </div>
  );
}
