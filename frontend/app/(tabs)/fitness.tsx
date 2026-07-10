import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator, RefreshControl, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Pedometer } from "expo-sensors";
import { useFocusEffect } from "expo-router";
import { theme, FITNESS_THEME } from "@/src/theme";
import { api } from "@/src/api/client";
import { ProgressRing } from "@/src/components/ProgressRing";
import { BarChart } from "@/src/components/BarChart";

const STEPS_GOAL = 10000;
const CAL_GOAL = 500;
const STRIDE_M = 0.762; // avg stride length in meters
const CAL_PER_STEP = 0.04;

export default function Fitness() {
  const [today, setToday] = useState<any>({ steps: 0, calories: 0, active_minutes: 0, distance_km: 0 });
  const [history, setHistory] = useState<any[]>([]);
  const [manualSteps, setManualSteps] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pedoAvailable, setPedoAvailable] = useState<boolean | null>(null);
  const [pedoErr, setPedoErr] = useState<string | null>(null);
  const [livePedoSteps, setLivePedoSteps] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const [t, h] = await Promise.all([api.get("/fitness/today"), api.get("/fitness/history?days=7")]);
      setToday(t); setHistory(h);
    } catch (e) { console.log("fitness err", e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Pedometer subscription (live steps since app start)
  useEffect(() => {
    let sub: any;
    (async () => {
      try {
        const ok = await Pedometer.isAvailableAsync();
        setPedoAvailable(ok);
        if (!ok) return;
        if (Platform.OS !== "web") {
          const perm = await Pedometer.requestPermissionsAsync();
          if (!perm.granted) { setPedoErr("Motion permission denied"); return; }
        }
        // Try 24-hour history
        const start = new Date(); start.setHours(0, 0, 0, 0);
        const end = new Date();
        try {
          const past = await Pedometer.getStepCountAsync(start, end);
          if (past?.steps != null) setLivePedoSteps(past.steps);
        } catch {}
        sub = Pedometer.watchStepCount(r => { setLivePedoSteps(r.steps); });
      } catch (e: any) {
        setPedoErr(e?.message || "Pedometer unavailable");
      }
    })();
    return () => { if (sub) sub.remove(); };
  }, []);

  const syncPedometer = async () => {
    if (livePedoSteps == null) return;
    const steps = Math.max(livePedoSteps, today.steps || 0);
    const distance = (steps * STRIDE_M) / 1000;
    const calories = steps * CAL_PER_STEP;
    const active_minutes = Math.round(steps / 100);
    const iso = new Date().toISOString().slice(0, 10);
    await api.post("/fitness/log", { date: iso, steps, calories, distance_km: parseFloat(distance.toFixed(2)), active_minutes });
    load();
  };

  const saveManual = async () => {
    const s = parseInt(manualSteps || "0", 10);
    if (!s || s < 0) return;
    const iso = new Date().toISOString().slice(0, 10);
    const distance = (s * STRIDE_M) / 1000;
    const calories = s * CAL_PER_STEP;
    const active_minutes = Math.round(s / 100);
    await api.post("/fitness/log", { date: iso, steps: s, calories, distance_km: parseFloat(distance.toFixed(2)), active_minutes });
    setManualSteps("");
    load();
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.root}><View style={styles.center}><ActivityIndicator color={theme.color.brand} size="large" /></View></SafeAreaView>
    );
  }

  const stepsShown = Math.max(today.steps || 0, livePedoSteps || 0);
  const stepsPct = stepsShown / STEPS_GOAL;
  const calPct = (today.calories || 0) / CAL_GOAL;
  const EM = FITNESS_THEME;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: EM.surface }]} edges={["top"]} testID="fitness-screen">
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={EM.brand} />}
      >
        <Text style={styles.title}>FITNESS</Text>

        <View style={[styles.hero, { backgroundColor: EM.surfaceSecondary, borderColor: EM.border }]}>
          <View style={{ alignItems: "center" }}>
            <ProgressRing
              size={200} stroke={18}
              progress={stepsPct}
              color={EM.brand}
              value={String(stepsShown)}
              label="STEPS TODAY"
              sublabel={`Goal ${STEPS_GOAL.toLocaleString()}`}
            />
          </View>
        </View>

        <View style={styles.statRow}>
          <View style={styles.stat}>
            <Ionicons name="flame" size={20} color={theme.color.error} />
            <Text style={styles.statVal}>{Math.round(today.calories || 0)}</Text>
            <Text style={styles.statLbl}>KCAL</Text>
          </View>
          <View style={styles.stat}>
            <Ionicons name="map" size={20} color={theme.color.info} />
            <Text style={styles.statVal}>{(today.distance_km || 0).toFixed(2)}</Text>
            <Text style={styles.statLbl}>KM</Text>
          </View>
          <View style={styles.stat}>
            <Ionicons name="time" size={20} color={theme.color.success} />
            <Text style={styles.statVal}>{today.active_minutes || 0}</Text>
            <Text style={styles.statLbl}>MIN</Text>
          </View>
          <View style={styles.stat}>
            <Ionicons name="trending-up" size={20} color={theme.color.brand} />
            <Text style={styles.statVal}>{Math.round(calPct * 100)}%</Text>
            <Text style={styles.statLbl}>CAL GOAL</Text>
          </View>
        </View>

        {/* Pedometer sync */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>DEVICE PEDOMETER</Text>
          {pedoAvailable === false && <Text style={styles.hint}>Pedometer not available on this device. Use manual entry below.</Text>}
          {pedoAvailable === null && <Text style={styles.hint}>Checking pedometer...</Text>}
          {pedoAvailable && (
            <View style={styles.pedoBox}>
              <View style={{ flex: 1 }}>
                <Text style={styles.pedoLive}>{livePedoSteps ?? "—"}</Text>
                <Text style={styles.pedoLbl}>LIVE STEPS DETECTED</Text>
              </View>
              <Pressable testID="fitness-sync-btn" onPress={syncPedometer} style={styles.syncBtn}>
                <Ionicons name="sync" size={16} color="#fff" />
                <Text style={styles.syncBtnTxt}>SYNC</Text>
              </Pressable>
            </View>
          )}
          {pedoErr && <Text style={[styles.hint, { color: theme.color.warning }]}>{pedoErr}</Text>}
        </View>

        {/* Manual entry */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>MANUAL ENTRY</Text>
          <View style={styles.manualRow}>
            <TextInput
              testID="fitness-manual-input"
              value={manualSteps}
              onChangeText={setManualSteps}
              placeholder="Enter step count"
              placeholderTextColor={theme.color.onSurfaceTertiary}
              keyboardType="numeric"
              style={styles.manualInput}
            />
            <Pressable testID="fitness-manual-save" onPress={saveManual} style={styles.manualBtn}>
              <Text style={styles.manualBtnTxt}>LOG</Text>
            </Pressable>
          </View>
        </View>

        {/* History */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>7-DAY HISTORY</Text>
          <View style={{ marginTop: 12 }}>
            {history.length === 0 ? (
              <Text style={styles.hint}>No history yet. Start logging to see your trend.</Text>
            ) : (
              <BarChart data={history.map((h: any) => ({ label: h.date.slice(5), value: h.steps }))} maxHeight={140} />
            )}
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
  hero: { backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.xl, borderRadius: theme.radius.lg, alignItems: "center", borderWidth: 1, borderColor: theme.color.border },
  statRow: { flexDirection: "row", gap: theme.spacing.sm, marginTop: theme.spacing.md },
  stat: { flex: 1, alignItems: "flex-start", backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.md, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border },
  statVal: { color: theme.color.onSurface, fontSize: 18, fontWeight: "900", marginTop: 4 },
  statLbl: { color: theme.color.onSurfaceTertiary, fontSize: 9, letterSpacing: 0.7 },
  card: { backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.lg, borderRadius: theme.radius.lg, marginTop: theme.spacing.md, borderWidth: 1, borderColor: theme.color.border },
  cardTitle: { color: theme.color.onSurface, fontSize: 12, fontWeight: "800", letterSpacing: 1.5 },
  hint: { color: theme.color.onSurfaceTertiary, fontSize: 12, marginTop: 8 },
  pedoBox: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10 },
  pedoLive: { color: theme.color.brand, fontSize: 30, fontWeight: "900" },
  pedoLbl: { color: theme.color.onSurfaceTertiary, fontSize: 10, letterSpacing: 1, marginTop: 2 },
  syncBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: theme.color.brand, paddingVertical: 12, paddingHorizontal: 18, borderRadius: theme.radius.md },
  syncBtnTxt: { color: "#fff", fontWeight: "800", letterSpacing: 1 },
  manualRow: { flexDirection: "row", gap: 10, marginTop: 10 },
  manualInput: { flex: 1, backgroundColor: theme.color.surfaceTertiary, color: theme.color.onSurface, padding: 12, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border },
  manualBtn: { backgroundColor: theme.color.brand, paddingHorizontal: 20, borderRadius: theme.radius.md, justifyContent: "center" },
  manualBtnTxt: { color: "#fff", fontWeight: "800", letterSpacing: 1 },
});
