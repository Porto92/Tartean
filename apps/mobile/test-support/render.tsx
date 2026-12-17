import type { ReactElement } from "react";
import { render } from "@testing-library/react-native";
import { ThemeProvider } from "../src/theme";
import { ActivationProvider } from "../src/activation/ActivationProvider";

export const renderThemed = (ui: ReactElement) =>
  render(
    <ThemeProvider scheme="light">
      <ActivationProvider>{ui}</ActivationProvider>
    </ThemeProvider>,
  );
