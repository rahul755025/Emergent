import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import Animated, { FadeInUp } from "react-native-reanimated";
import { theme } from "@/src/theme";
import { api } from "@/src/api/client";
import { useAuth } from "@/src/context/AuthContext";

export default function Recap() {
  const { user } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try { setData(await api.get("/recap/weekly")); }
      catch (e) { console.log(e); }
      finally { setLoading(false); }
    })();
  }, []);

  if (loading || !data) {
    return <SafeAreaView style={styles.root}><View style={styles.center}><ActivityIndicator color={theme.color.brand} size="large" /></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]} testID="recap-screen">
      <View style={styles.header}>
        <Pressable testID="recap-back" onPress={() => router.back()} style={styles.hBtn}><Ionicons name="chevron-back" size={22} color={theme.color.onSurface} /></Pressable>
        <Text style={styles.hTitle}>WEEKLY RECAP</Text>
        <View style={styles.hBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Shareable card */}
        <LinearGradient
          colors={[theme.color.brandGradientA, theme.color.brandGradientB]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={styles.card}
        >
          <Text style={styles.cardBrand}>MOMENTUM · Weekly Recap</Text>
          <Text style={styles.cardName}>{user?.name}</Text>
          <Text style={styles.cardDate}>Week of {data.week_start}</Text>
          <View style={styles.bigStat}>
            <Text style={styles.bigVal}>{data.habit_completions}</Text>
            <Text style={styles.bigLbl}>habit wins this week</Text>
          </View>
          <View style={styles.grid}>
            <StatBox label="Streak" value={`${data.streak}d`} icon="flame" />
            <StatBox label="Tasks" value={String(data.tasks_done)} icon="checkmark-done" />
            <StatBox label="Steps" value={data.total_steps.toLocaleString()} icon="walk" />
            <StatBox label="Active" value={`${data.active_days}/7`} icon="calendar" />
          </View>
          <Text style={styles.brand}>@momentum · Level {data.level}</Text>
        </LinearGradient>

        {/* Highlights */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>HIGHLIGHTS</Text>
          {data.highlights.map((h: string, i: number) => (
            <Animated.View key={i} entering={FadeInUp.delay(i * 80).duration(400)} style={styles.highlight}>
              <Ionicons name="sparkles" size={16} color={theme.color.brand} />
              <Text style={styles.highlightTxt}>{h}</Text>
            </Animated.View>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>YOUR NUMBERS</Text>
          <NumberRow icon="flame" label="Total XP" value={String(data.xp)} />
          <NumberRow icon="fitness" label="Calories burned" value={String(data.total_calories)} />
          <NumberRow icon="trending-up" label="Current level" value={String(data.level)} />
        </View>

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function StatBox({ label, value, icon }: any) {
  return (
    <View style={styles.statBox}>
      <Ionicons name={icon} size={16} color="#fff" />
      <Text style={styles.statVal}>{value}</Text>
      <Text style={styles.statLbl}>{label}</Text>
    </View>
  );
}
function NumberRow({ icon, label, value }: any) {
  return (
    <View style={styles.numRow}>
      <View style={styles.numIcon}><Ionicons name={icon} size={16} color={theme.color.brand} /></View>
      <Text style={styles.numLbl}>{label}</Text>
      <Text style={styles.numVal}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  hBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  hTitle: { color: theme.color.onSurface, fontSize: 12, fontWeight: "800", letterSpacing: 1.5 },
  scroll: { padding: theme.spacing.lg, paddingBottom: 40 },
  card: { padding: theme.spacing.xl, borderRadius: theme.radius.xl, alignItems: "center", gap: 8 },
  cardBrand: { color: "#fff", fontSize: 10, letterSpacing: 2, fontWeight: "800", opacity: 0.8 },
  cardName: { color: "#fff", fontSize: 22, fontWeight: "900", marginTop: 4 },
  cardDate: { color: "#fff", fontSize: 11, opacity: 0.9 },
  bigStat: { alignItems: "center", marginVertical: 20 },
  bigVal: { color: "#fff", fontSize: 60, fontWeight: "900", lineHeight: 60 },
  bigLbl: { color: "#fff", fontSize: 13, opacity: 0.9, marginTop: 4 },
  grid: { flexDirection: "row", gap: 8, marginTop: 4 },
  statBox: { flex: 1, backgroundColor: "rgba(0,0,0,0.2)", padding: 10, borderRadius: theme.radius.md, alignItems: "center", gap: 4 },
  statVal: { color: "#fff", fontSize: 15, fontWeight: "900" },
  statLbl: { color: "#fff", fontSize: 9, letterSpacing: 0.5, opacity: 0.9 },
  brand: { color: "#fff", fontSize: 10, letterSpacing: 1.5, marginTop: 16, opacity: 0.7 },
  section: { marginTop: theme.spacing.xl },
  sectionTitle: { color: theme.color.onSurface, fontSize: 12, fontWeight: "800", letterSpacing: 1.5, marginBottom: theme.spacing.md },
  highlight: { flexDirection: "row", alignItems: "center", gap: 10, padding: theme.spacing.md, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border, marginBottom: 8 },
  highlightTxt: { color: theme.color.onSurface, fontSize: 13, flex: 1, lineHeight: 18 },
  numRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: theme.spacing.md, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border, marginBottom: 8 },
  numIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: theme.color.brandTertiary, alignItems: "center", justifyContent: "center" },
  numLbl: { color: theme.color.onSurfaceSecondary, fontSize: 13, flex: 1 },
  numVal: { color: theme.color.onSurface, fontSize: 15, fontWeight: "900" },
});
