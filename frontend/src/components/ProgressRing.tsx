import React from "react";
import Svg, { Circle, G } from "react-native-svg";
import { View, Text, StyleSheet } from "react-native";
import { theme } from "@/src/theme";

type RingProps = {
  size?: number;
  stroke?: number;
  progress: number;    // 0..1
  color?: string;
  bgColor?: string;
  label?: string;
  value?: string;
  sublabel?: string;
};

export function ProgressRing({
  size = 100,
  stroke = 10,
  progress,
  color = theme.color.brand,
  bgColor = theme.color.surfaceTertiary,
  label,
  value,
  sublabel,
}: RingProps) {
  const p = Math.max(0, Math.min(1, progress));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const dash = c * p;

  return (
    <View style={{ width: size, alignItems: "center" }}>
      <Svg width={size} height={size}>
        <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={bgColor} strokeWidth={stroke} fill="none" />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${dash} ${c}`}
            strokeLinecap="round"
          />
        </G>
      </Svg>
      <View style={styles.center} pointerEvents="none">
        {value && <Text style={styles.value}>{value}</Text>}
        {label && <Text style={styles.label}>{label}</Text>}
      </View>
      {sublabel && <Text style={styles.sub}>{sublabel}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: "absolute", top: 0, left: 0, right: 0, bottom: 24, alignItems: "center", justifyContent: "center" },
  value: { color: theme.color.onSurface, fontSize: 22, fontWeight: "900" },
  label: { color: theme.color.onSurfaceTertiary, fontSize: 10, letterSpacing: 1, marginTop: 2 },
  sub: { color: theme.color.onSurfaceSecondary, fontSize: 11, marginTop: 6 },
});
