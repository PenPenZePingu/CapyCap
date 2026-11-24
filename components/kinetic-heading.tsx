type KineticHeadingProps = {
  id: string;
  first: string;
  second: string;
  accessibleTitle?: string;
};

export function KineticHeading({ id, first, second, accessibleTitle }: KineticHeadingProps) {
  return (
    <h1 className="hero-title" id={id} aria-label={accessibleTitle}>
      <span className="first-line">{first}</span>{" "}
      <span className="second-line">{second}</span>
    </h1>
  );
}
