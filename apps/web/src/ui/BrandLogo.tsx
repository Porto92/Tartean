import logoLight from "@tartean/design-tokens/assets/tartean-logo-horizontal.svg";
import logoDark from "@tartean/design-tokens/assets/tartean-logo-horizontal-oscuro.svg";

/**
 * Logo horizontal que se adapta al tema: texto ciruela en claro y texto claro en oscuro.
 * Se decide por CSS con [data-theme] para no depender del estado de React.
 */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <>
      <img className={["brand-logo", "brand-logo--light", className].filter(Boolean).join(" ")} src={logoLight} alt="Tartean" />
      <img className={["brand-logo", "brand-logo--dark", className].filter(Boolean).join(" ")} src={logoDark} alt="" aria-hidden="true" />
    </>
  );
}
