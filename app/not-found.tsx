import { getT } from "../lib/i18n/server";
import { AnimatedLink as Link } from "../components/animated-link";

export default async function NotFound() {
  const t = await getT();
  return (
    <div className="module-page">
      <section className="module-header" aria-labelledby="not-found-title">
        <h1 id="not-found-title">{t("Page introuvable")}</h1>
        <p>{t("Vous pouvez retrouver les neuf rubriques depuis le tableau de bord.")}</p>
        <Link className="return-link mt-6" href="/">{t("Retour au tableau de bord")}</Link>
      </section>
    </div>
  );
}
