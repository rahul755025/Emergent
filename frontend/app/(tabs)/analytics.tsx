import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { theme, priorityColor } from "@/src/theme";
import { api } from "@/src/api/client";
import { BarChart } from "@/src/components/BarChart";

export default function Analytics() {
  const [summary, setSummary] = useState<any>(null);
  const [badges, setBadges] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, b] = await Promise.all([api.get("/analytics/summary"), api.get("/analytics/badges")]);
      setSummary(s); setBadges(b);
    } catch (e) { console.log("analytics err", e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) {
    return (
      <SafeAreaView style={styles.root}><View style={styles.center}><ActivityIndicator color={theme.color.brand} size="large" /></View></SafeAreaView>
    );
  }

  const prioTotal = Object.values(summary?.priority_breakdown || {}).reduce((a: any, v: any) => a + v, 0) as number;

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="analytics-screen">
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={theme.color.brand} />}
      >
        <Text style={styles.title}>ANALYTICS</Text>

        {/* KPI grid */}
        <View style={styles.kpiGrid}>
          <View style={styles.kpi}><Text style={styles.kpiVal}>{summary.total}</Text><Text style={styles.kpiLbl}>TOTAL</Text></View>
          <View style={styles.kpi}><Text style={[styles.kpiVal, { color: theme.color.success }]}>{summary.done}</Text><Text style={styles.kpiLbl}>DONE</Text></View>
          <View style={styles.kpi}><Text style={[styles.kpiVal, { color: theme.color.brand }]}>{summary.in_progress}</Text><Text style={styles.kpiLbl}>ACTIVE</Text></View>
          <View style={styles.kpi}><Text style={[styles.kpiVal, { color: theme.color.info }]}>{summary.completion_rate}%</Text><Text style={styles.kpiLbl}>RATE</Text></View>
        </View>

        {/* Weekly chart */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>LAST 7 DAYS</Text>
          <View style={{ marginTop: 12 }}>
            <BarChart data={(summary.daily_completions || []).map((d: any) => ({ label: d.label, value: d.completed }))} />
          </View>
        </View>

        {/* Monthly */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>LAST 4 WEEKS</Text>
          <View style={{ marginTop: 12 }}>
            <BarChart color={theme.color.info} data={(summary.weekly_completions || []).map((d: any) => ({ label: d.label, value: d.completed }))} />
          </View>
        </View>

        {/* Priority breakdown */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>PRIORITY BREAKDOWN</Text>
          {Object.entries(summary.priority_breakdown || {}).map(([k, v]: any) => {
            const pct = prioTotal > 0 ? (v / prioTotal) * 100 : 0;
            return (
              <View key={k} style={styles.prioRow}>
                <Text style={[styles.prioLabel, { color: priorityColor[k] }]}>{k.toUpperCase()}</Text>
                <View style={styles.prioBarBg}>
                  <View style={[styles.prioBarFill, { width: `${pct}%`, backgroundColor: priorityColor[k] }]} />
                </View>
                <Text style={styles.prioCount}>{v}</Text>
              </View>
            );
          })}
        </View>

        {/* Suggestion */}
        {summary.suggestion && (
          <View style={styles.suggest}>
            <Ionicons name="bulb" size={20} color={theme.color.warning} />
            <Text style={styles.suggestTxt}>{summary.suggestion}</Text>
          </View>
        )}

        {/* Badges */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>BADGES</Text>
            <Text style={styles.badgeCount}>{badges.filter(b => b.unlocked).length} / {badges.length}</Text>
          </View>
          <View style={styles.badgeGrid}>
            {badges.map(b => (
              <View key={b.code} style={[styles.badge, !b.unlocked && { opacity: 0.35 }]} testID={`badge-${b.code}`}>
                <View style={[styles.badgeIcon, b.unlocked && { backgroundColor: theme.color.brand }]}>
                  <Ionicons name={b.unlocked ? "trophy" : "lock-closed"} size={22} color={b.unlocked ? "#fff" : theme.color.onSurfaceTertiary} />
                </View>
                <Text style={styles.badgeName} numberOfLines={1}>{b.name}</Text>
                <Text style={styles.badgeDesc} numberOfLines={2}>{b.description}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { padding: theme.spacing.lg, paddingBottom: theme.spacing.xxxl },
  title: { color: theme.color.onSurface, fontSize: 24, fontWeight: "900", letterSpacing: 1, marginBottom: theme.spacing.lg },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm },
  kpi: { flexBasis: "48%", flexGrow: 1, backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.md, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border },
  kpiVal: { color: theme.color.onSurface, fontSize: 28, fontWeight: "900" },
  kpiLbl: { color: theme.color.onSurfaceTertiary, fontSize: 10, letterSpacing: 1, marginTop: 4 },
  card: { backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.lg, borderRadius: theme.radius.lg, marginTop: theme.spacing.md, borderWidth: 1, borderColor: theme.color.border },
  cardTitle: { color: theme.color.onSurface, fontSize: 12, fontWeight: "800", letterSpacing: 1.5 },
  prioRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10 },
  prioLabel: { fontSize: 10, fontWeight: "800", width: 70, letterSpacing: 0.5 },
  prioBarBg: { flex: 1, height: 8, backgroundColor: theme.color.surfaceTertiary, borderRadius: 4, overflow: "hidden" },
  prioBarFill: { height: "100%", borderRadius: 4 },
  prioCount: { color: theme.color.onSurface, width: 24, textAlign: "right", fontWeight: "700", fontSize: 12 },
  suggest: { flexDirection: "row", gap: 10, alignItems: "center", padding: theme.spacing.md, backgroundColor: theme.color.brandTertiary, borderRadius: theme.radius.md, marginTop: theme.spacing.md, borderWidth: 1, borderColor: theme.color.brand + "55" },
  suggestTxt: { color: theme.color.onSurface, fontSize: 13, flex: 1, lineHeight: 18 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  badgeCount: { color: theme.color.brand, fontSize: 12, fontWeight: "800" },
  badgeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 },
  badge: { width: "31%", backgroundColor: theme.color.surfaceTertiary, padding: theme.spacing.md, borderRadius: theme.radius.md, alignItems: "center", borderWidth: 1, borderColor: theme.color.border },
  badgeIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.color.surfaceSecondary, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  badgeName: { color: theme.color.onSurface, fontSize: 11, fontWeight: "800", textAlign: "center", letterSpacing: 0.3 },
  badgeDesc: { color: theme.color.onSurfaceTertiary, fontSize: 9, textAlign: "center", marginTop: 3, lineHeight: 12 },
});
