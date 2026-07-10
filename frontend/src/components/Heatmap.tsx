import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { theme } from "@/src/theme";

export type HeatCell = { date: string; count: number };

export function Heatmap({ data, cellSize = 12, gap = 3 }: { data: HeatCell[]; cellSize?: number; gap?: number }) {
  const color = (c: number) => {
    if (c <= 0) return theme.color.heat0;
    if (c === 1) return theme.color.heat1;
    if (c === 2) return theme.color.heat2;
    if (c === 3) return theme.color.heat3;
    return theme.color.heat4;
  };
  // arrange in weeks (columns) of 7 days
  const weeks: HeatCell[][] = [];
  let cur: HeatCell[] = [];
  data.forEach((d) => {
    cur.push(d);
    if (cur.length === 7) { weeks.push(cur); cur = []; }
  });
  if (cur.length) weeks.push(cur);
  return (
    <View style={styles.wrap}>
      <View style={{ flexDirection: "row", gap }}>
        {weeks.map((wk, wi) => (
          <View key={wi} style={{ gap }}>
            {wk.map((c, di) => (
              <View
                key={di}
                style={{ width: cellSize, height: cellSize, borderRadius: 3, backgroundColor: color(c.count) }}
              />
            ))}
          </View>
        ))}
      </View>
      <View style={styles.legendRow}>
        <Text style={styles.legendTxt}>Less</Text>
        {[0, 1, 2, 3, 4].map(i => (
          <View key={i} style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: color(i) }} />
        ))}
        <Text style={styles.legendTxt}>More</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {},
  legendRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 8 },
  legendTxt: { color: theme.color.onSurfaceTertiary, fontSize: 10, marginHorizontal: 4 },
});
