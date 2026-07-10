import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { theme } from "@/src/theme";

export type BarDatum = { label: string; value: number };

export function BarChart({ data, maxHeight = 120, color = theme.color.brand }: { data: BarDatum[]; maxHeight?: number; color?: string; }) {
  const max = Math.max(1, ...data.map(d => d.value));
  return (
    <View>
      <View style={[styles.row, { height: maxHeight }]}>
        {data.map((d, i) => {
          const h = (d.value / max) * maxHeight;
          return (
            <View key={i} style={styles.col}>
              <View style={styles.barBox}>
                {d.value > 0 && (
                  <View style={[styles.bar, { height: h, backgroundColor: color }]}>
                    <Text style={styles.barVal}>{d.value}</Text>
                  </View>
                )}
              </View>
            </View>
          );
        })}
      </View>
      <View style={styles.row}>
        {data.map((d, i) => (
          <View key={i} style={styles.col}>
            <Text style={styles.lbl}>{d.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end" },
  col: { flex: 1, alignItems: "center" },
  barBox: { width: "60%", justifyContent: "flex-end", alignItems: "center", height: "100%" },
  bar: { width: "100%", borderTopLeftRadius: 6, borderTopRightRadius: 6, justifyContent: "flex-start", alignItems: "center", paddingTop: 3 },
  barVal: { color: "#fff", fontSize: 9, fontWeight: "700" },
  lbl: { color: theme.color.onSurfaceTertiary, fontSize: 10, marginTop: 6, letterSpacing: 0.5 },
});
