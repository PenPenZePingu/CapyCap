import { AnimatedLink as Link } from "../components/animated-link";

export default function NotFound() {
  return (
    <div className="module-page">
      <section className="module-header" aria-labelledby="not-found-title">
        <h1 id="not-found-title">Page introuvable</h1>
        <p>Vous pouvez retrouver les neuf rubriques depuis le tableau de bord.</p>
        <Link className="return-link mt-6" href="/">Retour au tableau de bord</Link>
      </section>
    </div>
  );
}
