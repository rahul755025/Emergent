import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, RefreshControl, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { theme, priorityColor } from "@/src/theme";
import { useAuth } from "@/src/context/AuthContext";
import { api } from "@/src/api/client";
import { ProgressRing } from "@/src/components/ProgressRing";

const STEPS_GOAL = 10000;
const CAL_GOAL = 500;

export default function Dashboard() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [summary, setSummary] = useState<any>(null);
  const [smart, setSmart] = useState<any[]>([]);
  const [fitness, setFitness] = useState<any>({ steps: 0, calories: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, sm, f] = await Promise.all([
        api.get("/analytics/summary"),
        api.get("/tasks/smart/today"),
        api.get("/fitness/today"),
      ]);
      setSummary(s);
      setSmart(sm);
      setFitness(f);
    } catch (e) { console.log("dashboard load err", e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = () => { setRefreshing(true); load(); };

  const toggleTask = async (t: any) => {
    const next = t.status === "done" ? "todo" : "done";
    await api.put(`/tasks/${t.task_id}`, { status: next });
    load();
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.center}><ActivityIndicator color={theme.color.brand} size="large" /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="dashboard-screen">
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.color.brand} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.hi}>Welcome back,</Text>
            <Text style={styles.name} testID="dashboard-user-name">{user?.name || "User"}</Text>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              testID="dashboard-groups-button"
              onPress={() => router.push("/groups")}
              style={styles.iconBtn}
            >
              <Ionicons name="people" size={20} color={theme.color.onSurface} />
            </Pressable>
            <Pressable
              testID="dashboard-logout-button"
              onPress={logout}
              style={styles.iconBtn}
            >
              <Ionicons name="log-out-outline" size={20} color={theme.color.onSurface} />
            </Pressable>
          </View>
        </View>

        {/* Stats Row */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Ionicons name="flame" size={18} color={theme.color.brand} />
            <Text style={styles.statVal} testID="dashboard-streak">{summary?.streak ?? 0}</Text>
            <Text style={styles.statLbl}>DAY STREAK</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="star" size={18} color={theme.color.warning} />
            <Text style={styles.statVal}>{summary?.xp ?? 0}</Text>
            <Text style={styles.statLbl}>XP · LVL {summary?.level ?? 1}</Text>
          </View>
          <View style={styles.statCard}>
            <Ionicons name="checkmark-done" size={18} color={theme.color.success} />
            <Text style={styles.statVal}>{summary?.done ?? 0}</Text>
            <Text style={styles.statLbl}>DONE</Text>
          </View>
        </View>

        {/* Fitness Rings */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>ACTIVITY TODAY</Text>
            <Pressable onPress={() => router.push("/(tabs)/fitness")}>
              <Text style={styles.link}>Open →</Text>
            </Pressable>
          </View>
          <View style={styles.ringsRow}>
            <ProgressRing
              size={110} stroke={12}
              progress={(fitness.steps || 0) / STEPS_GOAL}
              color={theme.color.brand}
              value={String(fitness.steps || 0)}
              label="STEPS"
              sublabel={`Goal ${STEPS_GOAL}`}
            />
            <ProgressRing
              size={110} stroke={12}
              progress={(fitness.calories || 0) / CAL_GOAL}
              color={theme.color.success}
              value={String(Math.round(fitness.calories || 0))}
              label="KCAL"
              sublabel={`Goal ${CAL_GOAL}`}
            />
          </View>
        </View>

        {/* Suggestion */}
        {summary?.suggestion && (
          <View style={styles.suggestionCard}>
            <Ionicons name="bulb" size={18} color={theme.color.warning} />
            <Text style={styles.suggestionTxt} testID="dashboard-suggestion">{summary.suggestion}</Text>
          </View>
        )}

        {/* Today's Focus */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>TODAY&apos;S FOCUS</Text>
            <Pressable testID="dashboard-add-task" onPress={() => router.push("/(tabs)/tasks?new=1")}>
              <Ionicons name="add-circle" size={22} color={theme.color.brand} />
            </Pressable>
          </View>
          {smart.length === 0 ? (
            <Text style={styles.empty}>No tasks yet. Tap + to create your first one.</Text>
          ) : (
            smart.map(t => (
              <Pressable
                key={t.task_id}
                testID={`dashboard-task-${t.task_id}`}
                onPress={() => router.push(`/task/${t.task_id}`)}
                style={styles.taskRow}
              >
                <Pressable
                  testID={`dashboard-toggle-${t.task_id}`}
                  onPress={() => toggleTask(t)}
                  hitSlop={8}
                  style={[styles.checkbox, t.status === "done" && { backgroundColor: theme.color.brand, borderColor: theme.color.brand }]}
                >
                  {t.status === "done" && <Ionicons name="checkmark" size={14} color="#fff" />}
                </Pressable>
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={[styles.taskTitle, t.status === "done" && { textDecorationLine: "line-through", color: theme.color.onSurfaceTertiary }]}
                  >
                    {t.title}
                  </Text>
                  {(t.due_date || t.priority) && (
                    <View style={styles.metaRow}>
                      <View style={[styles.chip, { backgroundColor: priorityColor[t.priority] + "22", borderColor: priorityColor[t.priority] }]}>
                        <Text style={[styles.chipTxt, { color: priorityColor[t.priority] }]}>{t.priority?.toUpperCase()}</Text>
                      </View>
                      {t.due_date && <Text style={styles.due}>{t.due_date}</Text>}
                    </View>
                  )}
                </View>
              </Pressable>
            ))
          )}
        </View>

        {/* Progress */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>OVERALL PROGRESS</Text>
          <View style={styles.progWrap}>
            <View style={styles.progBg}>
              <View style={[styles.progFill, { width: `${summary?.completion_rate ?? 0}%` }]} />
            </View>
            <Text style={styles.progTxt}>{summary?.completion_rate ?? 0}%</Text>
          </View>
          <View style={styles.progMeta}>
            <Text style={styles.progMetaTxt}>{summary?.done ?? 0} done · {summary?.in_progress ?? 0} active · {summary?.todo ?? 0} pending</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { padding: theme.spacing.lg, paddingBottom: theme.spacing.xxl },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: theme.spacing.lg },
  hi: { color: theme.color.onSurfaceTertiary, fontSize: 12, letterSpacing: 1 },
  name: { color: theme.color.onSurface, fontSize: 24, fontWeight: "900", marginTop: 2 },
  iconBtn: { width: 40, height: 40, borderRadius: theme.radius.md, backgroundColor: theme.color.surfaceSecondary, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.color.border },
  statsRow: { flexDirection: "row", gap: theme.spacing.sm, marginBottom: theme.spacing.md },
  statCard: { flex: 1, backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.md, borderRadius: theme.radius.md, alignItems: "flex-start", borderWidth: 1, borderColor: theme.color.border },
  statVal: { color: theme.color.onSurface, fontSize: 22, fontWeight: "900", marginTop: 6 },
  statLbl: { color: theme.color.onSurfaceTertiary, fontSize: 9, letterSpacing: 1, marginTop: 2 },
  card: { backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.lg, padding: theme.spacing.lg, marginTop: theme.spacing.md, borderWidth: 1, borderColor: theme.color.border },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: theme.spacing.md },
  cardTitle: { color: theme.color.onSurface, fontSize: 12, fontWeight: "800", letterSpacing: 1.5 },
  link: { color: theme.color.brand, fontSize: 12, fontWeight: "700" },
  ringsRow: { flexDirection: "row", justifyContent: "space-around", alignItems: "center" },
  suggestionCard: { flexDirection: "row", gap: 10, backgroundColor: theme.color.brandTertiary, borderRadius: theme.radius.md, padding: theme.spacing.md, marginTop: theme.spacing.md, borderWidth: 1, borderColor: theme.color.brand + "55" },
  suggestionTxt: { flex: 1, color: theme.color.onSurface, fontSize: 13, lineHeight: 18 },
  empty: { color: theme.color.onSurfaceTertiary, fontSize: 13, textAlign: "center", paddingVertical: theme.spacing.md },
  taskRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.color.divider },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: theme.color.borderStrong, alignItems: "center", justifyContent: "center" },
  taskTitle: { color: theme.color.onSurface, fontSize: 14, fontWeight: "600" },
  metaRow: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 4 },
  chip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1 },
  chipTxt: { fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },
  due: { color: theme.color.onSurfaceTertiary, fontSize: 11 },
  progWrap: { flexDirection: "row", alignItems: "center", gap: 12 },
  progBg: { flex: 1, height: 10, backgroundColor: theme.color.surfaceTertiary, borderRadius: 5, overflow: "hidden" },
  progFill: { height: "100%", backgroundColor: theme.color.brand, borderRadius: 5 },
  progTxt: { color: theme.color.onSurface, fontWeight: "900", fontSize: 16, width: 50, textAlign: "right" },
  progMeta: { marginTop: 8 },
  progMetaTxt: { color: theme.color.onSurfaceTertiary, fontSize: 11 },
});
