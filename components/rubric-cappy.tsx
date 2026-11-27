import Image from "next/image";

export function RubricCappy({ scene, hero = false }: { scene: string; hero?: boolean }) {
  return <Image src={"/capy/rubriques/" + scene + ".webp"} alt="" width={448} height={448}
    sizes={hero ? "(max-width: 720px) 47vw, 345px" : "(max-width: 520px) 34vw, (max-width: 870px) 22vw, 195px"}
    loading={hero ? "eager" : "lazy"} fetchPriority={hero ? "high" : undefined} />;
}
