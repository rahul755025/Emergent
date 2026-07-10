export const theme = {
  color: {
    surface: "#0B0B0F",
    surfaceSecondary: "#15151C",
    surfaceTertiary: "#1F1F28",
    surfaceElevated: "#2A2A35",
    onSurface: "#FFFFFF",
    onSurfaceSecondary: "#D8D8E0",
    onSurfaceTertiary: "#8A8A96",
    brand: "#FF6B00",             // Ember
    brandSecondary: "#FF8A33",
    brandTertiary: "#3B1A00",
    brandGradientA: "#FF6B00",
    brandGradientB: "#FF9E44",
    accentPurple: "#8B5CF6",      // for reactions/highlights
    accentPink: "#EC4899",
    accentGreen: "#10B981",
    accentBlue: "#3B82F6",
    accentYellow: "#F59E0B",
    success: "#10B981",
    warning: "#F59E0B",
    error: "#EF4444",
    info: "#3B82F6",
    border: "#26262F",
    borderStrong: "#3A3A45",
    divider: "#1F1F28",
    // Heatmap scale (0 -> 4+)
    heat0: "#1A1A22",
    heat1: "#3B1A00",
    heat2: "#7A2E00",
    heat3: "#CC5000",
    heat4: "#FF8A33",
  },
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 },
  radius: { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 },
  font: { display: "System", text: "System" },
};

export const CATEGORY_META: Record<string, { color: string; icon: string; label: string }> = {
  general:   { color: "#8B5CF6", icon: "star", label: "General" },
  health:    { color: "#10B981", icon: "heart", label: "Health" },
  fitness:   { color: "#EF4444", icon: "barbell", label: "Fitness" },
  mind:      { color: "#3B82F6", icon: "leaf", label: "Mindfulness" },
  focus:     { color: "#F59E0B", icon: "bulb", label: "Focus" },
  learning:  { color: "#EC4899", icon: "book", label: "Learning" },
  social:    { color: "#06B6D4", icon: "people", label: "Social" },
  creative:  { color: "#F97316", icon: "brush", label: "Creative" },
};

export const HABIT_ICONS = [
  "star", "heart", "barbell", "leaf", "bulb", "book", "people", "brush",
  "flame", "water", "moon", "sunny", "musical-notes", "cafe", "walk",
  "bicycle", "restaurant", "school", "code-slash", "flower",
];

export const HABIT_COLORS = [
  "#FF6B00", "#8B5CF6", "#10B981", "#EF4444", "#3B82F6",
  "#F59E0B", "#EC4899", "#06B6D4", "#F97316", "#84CC16",
];

export const priorityColor: Record<string, string> = {
  urgent: "#EF4444",
  high: "#FF6B00",
  medium: "#F59E0B",
  low: "#3B82F6",
};

export const statusMeta: Record<string, { label: string; color: string }> = {
  todo: { label: "To Do", color: "#8A8A96" },
  in_progress: { label: "In Progress", color: "#FF6B00" },
  done: { label: "Done", color: "#10B981" },
};

export const REACTIONS = ["🔥", "👏", "💪", "❤️", "🎉"];
