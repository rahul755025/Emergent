export const theme = {
  color: {
    surface: "#0F0F10",
    surfaceSecondary: "#1A1A1C",
    surfaceTertiary: "#242427",
    onSurface: "#FFFFFF",
    onSurfaceSecondary: "#E5E5E7",
    onSurfaceTertiary: "#9B9BA1",
    brand: "#FF6B00",
    brandSecondary: "#FF8A33",
    brandTertiary: "#4A2400",
    success: "#00E676",
    warning: "#FFC107",
    error: "#FF3D00",
    info: "#00B0FF",
    border: "#2A2A2E",
    borderStrong: "#3A3A40",
    divider: "#242427",
  },
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 },
  radius: { sm: 6, md: 12, lg: 20, pill: 999 },
  font: {
    display: "System",
    text: "System",
  },
};

export const priorityColor: Record<string, string> = {
  urgent: "#FF3D00",
  high: "#FF6B00",
  medium: "#FFC107",
  low: "#00B0FF",
};

export const statusMeta: Record<string, { label: string; color: string }> = {
  todo: { label: "To Do", color: "#9B9BA1" },
  in_progress: { label: "In Progress", color: "#FF6B00" },
  done: { label: "Done", color: "#00E676" },
};
