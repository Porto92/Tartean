import { SvgXml } from "react-native-svg";
import { useTheme } from "../theme";
import { logoBlancoXml, logoHorizontalXml } from "./logo-xml";

/** Logo horizontal; en tema oscuro, la versión blanca (el logo en color solo va sobre fondos claros). */
export function Logo({ width }: { width?: number }) {
  const theme = useTheme();
  const w = width ?? theme.size.logoWidth;
  return (
    <SvgXml
      xml={theme.scheme === "dark" ? logoBlancoXml : logoHorizontalXml}
      width={w}
      height={(w * 320) / 900}
      accessibilityRole="image"
      accessibilityLabel="Tartean"
    />
  );
}
