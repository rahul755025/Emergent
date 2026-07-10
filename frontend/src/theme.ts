// Momentum design system — Midnight AI (primary 70%) + Aurora Glass accents (20%) + Emerald Fitness (10%)

export const theme = {
  color: {
    // Midnight AI base
    surface: "#05070F",
    surfaceSecondary: "#0D1220",
    surfaceTertiary: "#141A2C",
    surfaceElevated: "#1A2033",
    onSurface: "#FFFFFF",
    onSurfaceSecondary: "#D1D5E4",
    onSurfaceTertiary: "#7B85A3",

    // Primary accent — Electric Blue / Cyan
    brand: "#3B82F6",
    brandSecondary: "#60A5FA",
    brandTertiary: "#0C1B3A",
    brandCyan: "#06B6D4",
    brandGradientA: "#3B82F6",
    brandGradientB: "#06B6D4",

    // AI Assistant accent — violet
    aiViolet: "#7C6BFF",
    aiViolet2: "#A78BFA",

    // Aurora Glass accent colors (used sparingly for hero/AI/achievements)
    auroraPurple: "#7C3AED",
    auroraBlue: "#4F46E5",
    auroraPink: "#EC4899",
    auroraCyan: "#22D3EE",

    // Emerald Fitness accent (fitness tab flips to these)
    emeraldDeep: "#052E20",
    emeraldMid: "#065F46",
    emeraldMint: "#34D399",
    emeraldTeal: "#14B8A6",

    // Status
    success: "#10B981",
    warning: "#F59E0B",
    error: "#EF4444",
    info: "#06B6D4",

    // Structural
    border: "#1F2740",
    borderStrong: "#2A3550",
    divider: "#141A2C",

    // Heatmap (blue ramp for Midnight AI)
    heat0: "#141A2C",
    heat1: "#1A2A4D",
    heat2: "#1E3E80",
    heat3: "#2C5FBF",
    heat4: "#3B82F6",
  },
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 },
  radius: { sm: 8, md: 12, lg: 20, xl: 28, pill: 999 },
  font: { display: "System", text: "System" },
};

// Category colors (kept vibrant for habit variety, tuned toward the Midnight palette)
export const CATEGORY_META: Record<string, { color: string; icon: string; label: string }> = {
  general:   { color: "#7C6BFF", icon: "star",             label: "General" },
  health:    { color: "#10B981", icon: "heart",            label: "Health" },
  fitness:   { color: "#34D399", icon: "barbell",          label: "Fitness" },
  mind:      { color: "#06B6D4", icon: "leaf",             label: "Mindfulness" },
  focus:     { color: "#F59E0B", icon: "bulb",             label: "Focus" },
  learning:  { color: "#3B82F6", icon: "book",             label: "Learning" },
  social:    { color: "#EC4899", icon: "people",           label: "Social" },
  creative:  { color: "#F97316", icon: "brush",            label: "Creative" },
};

export const HABIT_ICONS = [
  "star", "heart", "barbell", "leaf", "bulb", "book", "people", "brush",
  "flame", "water", "moon", "sunny", "musical-notes", "cafe", "walk",
  "bicycle", "restaurant", "school", "code-slash", "flower",
];

export const HABIT_COLORS = [
  "#3B82F6", "#06B6D4", "#7C6BFF", "#10B981", "#34D399",
  "#F59E0B", "#EC4899", "#F97316", "#EF4444", "#A78BFA",
];

export const priorityColor: Record<string, string> = {
  urgent: "#EF4444",
  high: "#F59E0B",
  medium: "#3B82F6",
  low: "#7B85A3",
};

export const statusMeta: Record<string, { label: string; color: string }> = {
  todo: { label: "To Do", color: "#7B85A3" },
  in_progress: { label: "In Progress", color: "#3B82F6" },
  done: { label: "Done", color: "#10B981" },
};

export const REACTIONS = ["🔥", "👏", "💪", "❤️", "🎉"];

// Emerald palette overrides for Fitness screen only
export const FITNESS_THEME = {
  surface: "#0A1912",
  surfaceSecondary: "#0F231A",
  surfaceTertiary: "#152F23",
  brand: "#34D399",
  brandSecondary: "#14B8A6",
  brandTertiary: "#052E20",
  border: "#1F3A2D",
};

// Aurora gradients used sparingly (hero, AI, achievements)
export const AURORA_GRADIENTS: [string, string, string][] = [
  ["#7C3AED", "#4F46E5", "#22D3EE"],
  ["#EC4899", "#7C3AED", "#4F46E5"],
  ["#4F46E5", "#22D3EE", "#34D399"],
];
