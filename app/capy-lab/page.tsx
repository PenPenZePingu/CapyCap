import { AnimatedLink as Link } from "../../components/animated-link";
import { notFound } from "next/navigation";
import { CapyLab } from "../../components/capy-lab";

export default function CapyLabPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  return (
    <div className="capy-lab">
      <Link className="return-link" href="/">Retour au tableau de bord</Link>
      <div className="module-header" data-accent="lavender">
        <h1>Capy Lab</h1>
        <p>Le registre local des mascottes, des états et des animations du kit.</p>
      </div>
      <CapyLab />
    </div>
  );
}
