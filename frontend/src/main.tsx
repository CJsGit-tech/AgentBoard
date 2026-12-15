import { createRoot } from "react-dom/client";
import { createTheme, MantineProvider, Pill } from "@mantine/core";
import "@mantine/core/styles.css";
import "./style.css";
import "./features/workspace/foundation.css";
import App from "./App";
// V5 foundation loads after feature styles so its tokens and card rules take precedence.
import "./features/workspace/v5.css";
import "./features/workspace/system.css";
import "./features/workspace/shell.css";
import "./features/workspace/surfaces.css";
import "./features/workspace/focus.css";
import { prepareHelp } from "./features/help/support";

const theme = createTheme({
  fontFamily: 'var(--ui)',
  fontSizes: {
    xs: "var(--type-note)", sm: "var(--type-control)", md: "var(--type-body)",
    lg: "var(--type-section)", xl: "var(--type-title)",
  },
  headings: {
    sizes: {
      h1: { fontSize: "var(--type-title)" },
      h2: { fontSize: "var(--type-section)" },
      h3: { fontSize: "var(--type-body)" },
    },
    fontFamily: 'var(--ui)',
    fontWeight: "650",
  },
  primaryColor: "signal",
  primaryShade: 6,
  defaultRadius: "lg",
  components: {
    Pill: Pill.extend({ defaultProps: { removeButtonProps: { "aria-label": "Remove selected item" } } }),
  },
  radius: { xs: "4px", sm: "6px", md: "8px", lg: "12px", xl: "16px" },
  colors: {
    signal: ["#edf5ff", "#dbebff", "#b4d6ff", "#7bb7ff", "#439aff",
      "#2385ff", "#066bf3", "#065ecd", "#094eaa", "#0c4185"],
    graphite: ["#f4f5f7", "#e4e7eb", "#cbd1d9", "#a7b0bc", "#7e8897",
      "#5b6472", "#434b57", "#2f353f", "#1f242c", "#11151b"],
    // A few existing controls still refer to Mantine's old color name.
    forest: ["#f4f5f7", "#e4e7eb", "#cbd1d9", "#a7b0bc", "#7e8897",
      "#5b6472", "#434b57", "#2f353f", "#1f242c", "#11151b"],
  },
});

void prepareHelp().then(() => createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} forceColorScheme="light">
    <App />
  </MantineProvider>,
));
