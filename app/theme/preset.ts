import { definePreset } from "@primeuix/themes";
import Aura from "@primeuix/themes/aura";

/** Aura, tightened for a dense desktop application: corporate blue, slate surfaces, small radii and compact controls */
const EnterprisePreset = definePreset(Aura, {
  primitive: {
    borderRadius: { none: "0", xs: "2px", sm: "3px", md: "4px", lg: "6px", xl: "8px" }
  },
  semantic: {
    primary: {
      50: "{blue.50}",
      100: "{blue.100}",
      200: "{blue.200}",
      300: "{blue.300}",
      400: "{blue.400}",
      500: "{blue.600}",
      600: "{blue.700}",
      700: "{blue.800}",
      800: "{blue.900}",
      900: "{blue.950}",
      950: "{blue.950}"
    },
    formField: {
      paddingX: "0.625rem",
      paddingY: "0.375rem",
      sm: { fontSize: "0.875rem", paddingX: "0.5rem", paddingY: "0.25rem" }
    },
    list: { option: { padding: "0.375rem 0.625rem" } },
    navigation: { item: { padding: "0.375rem 0.625rem" } },
    colorScheme: {
      light: {
        surface: {
          0: "#ffffff",
          50: "{slate.50}",
          100: "{slate.100}",
          200: "{slate.200}",
          300: "{slate.300}",
          400: "{slate.400}",
          500: "{slate.500}",
          600: "{slate.600}",
          700: "{slate.700}",
          800: "{slate.800}",
          900: "{slate.900}",
          950: "{slate.950}"
        }
      }
    }
  },
  components: {
    button: { root: { paddingX: "0.75rem", paddingY: "0.375rem", gap: "0.375rem", iconOnlyWidth: "2rem" } },
    datatable: {
      headerCell: { padding: "0.4rem 0.75rem" },
      bodyCell: { padding: "0.3rem 0.75rem" },
      header: { padding: "0.5rem 0.75rem" },
      columnTitle: { fontWeight: "600" }
    },
    treetable: {
      headerCell: { padding: "0.4rem 0.75rem" },
      bodyCell: { padding: "0.2rem 0.75rem" },
      columnTitle: { fontWeight: "600" },
      nodeToggleButton: { size: "1.5rem" }
    },
    paginator: { root: { padding: "0.25rem 0.5rem" }, navButton: { width: "1.75rem", height: "1.75rem" } },
    dialog: {
      header: { padding: "0.75rem 1rem" },
      title: { fontSize: "1rem" },
      content: { padding: "0 1rem 1rem 1rem" },
      footer: { padding: "0 1rem 0.75rem 1rem", gap: "0.5rem" }
    },
    panel: { header: { padding: "0.5rem 0.75rem" }, toggleableHeader: { padding: "0.25rem 0.75rem" }, content: { padding: "0 0.75rem 0.75rem 0.75rem" } },
    tag: { root: { fontSize: "0.75rem", fontWeight: "600", padding: "0.125rem 0.5rem" } },
    toast: { content: { padding: "0.625rem 0.75rem" } }
  }
});

export default {
  preset: EnterprisePreset,
  options: { darkModeSelector: ".my-app-dark" }
};
