import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, Pressable, Modal, TextInput,
  KeyboardAvoidingView, Platform, ActivityIndicator, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import { theme, CATEGORY_META, HABIT_ICONS, HABIT_COLORS } from "@/src/theme";
import { api } from "@/src/api/client";
import { useAuth } from "@/src/context/AuthContext";
import { HabitCheck, StreakFlame } from "@/src/components/HabitCheck";
import { Confetti } from "@/src/components/Confetti";

const CATS = Object.keys(CATEGORY_META);

export default function Habits() {
  const { refresh } = useAuth();
  const params = useLocalSearchParams<{ new?: string }>();
  const router = useRouter();
  const [habits, setHabits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [confetti, setConfetti] = useState(0);
  const [filter, setFilter] = useState<string>("all");

  const [nh, setNh] = useState<any>(defaultNew());
  function defaultNew() { return { name: "", icon: "star", color: HABIT_COLORS[0], category: "general", target_days_per_week: 7 }; }

  const load = useCallback(async () => {
    try {
      const h = await api.get("/habits");
      setHabits(h);
    } catch (e) { console.log(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    if (params.new === "1") { setShowNew(true); router.setParams({ new: undefined as any }); }
  }, [params.new, router]);

  const create = async () => {
    if (!nh.name.trim()) return;
    await api.post("/habits", nh);
    setShowNew(false); setNh(defaultNew()); load();
  };

  const toggle = async (h: any) => {
    const wasDone = h.done_today;
    setHabits(list => list.map(x => x.habit_id === h.habit_id ? { ...x, done_today: !wasDone } : x));
    try {
      if (!wasDone) { await api.post(`/habits/${h.habit_id}/complete`); setConfetti(c => c + 1); }
      else { await api.post(`/habits/${h.habit_id}/uncomplete`); }
      refresh(); load();
    } catch { load(); }
  };

  const del = async (h: any) => {
    await api.del(`/habits/${h.habit_id}`); load();
  };

  const filtered = filter === "all" ? habits : habits.filter(h => h.category === filter);

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="habits-screen">
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Habits</Text>
          <Text style={styles.subtitle}>{habits.filter(h => h.done_today).length} of {habits.length} done today</Text>
        </View>
        <Pressable testID="habits-fab" onPress={() => setShowNew(true)} style={styles.fab}>
          <Ionicons name="add" size={22} color="#fff" />
        </Pressable>
      </View>

      <ScrollView
        horizontal showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        <Pressable testID="habits-cat-all" onPress={() => setFilter("all")} style={[styles.chip, filter === "all" && styles.chipActive]}>
          <Text style={[styles.chipTxt, filter === "all" && styles.chipTxtActive]}>ALL</Text>
        </Pressable>
        {CATS.map(cat => {
          const meta = CATEGORY_META[cat];
          return (
            <Pressable
              key={cat}
              testID={`habits-cat-${cat}`}
              onPress={() => setFilter(cat)}
              style={[styles.chip, filter === cat && { backgroundColor: meta.color + "33", borderColor: meta.color }]}
            >
              <Ionicons name={meta.icon as any} size={12} color={filter === cat ? meta.color : theme.color.onSurfaceTertiary} />
              <Text style={[styles.chipTxt, filter === cat && { color: meta.color }]}>{meta.label.toUpperCase()}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={theme.color.brand} size="large" /></View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listPad}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={theme.color.brand} />}
        >
          {filtered.length === 0 ? (
            <View style={styles.empty}>
              <View style={styles.emptyIcon}><Ionicons name="checkmark-circle-outline" size={40} color={theme.color.brand} /></View>
              <Text style={styles.emptyTitle}>No habits {filter !== "all" ? `in ${CATEGORY_META[filter]?.label}` : "yet"}</Text>
              <Text style={styles.emptySub}>Start small. One habit at a time.</Text>
              <Pressable testID="habits-empty-cta" onPress={() => setShowNew(true)} style={styles.emptyBtn}>
                <Text style={styles.emptyBtnTxt}>+ Create Habit</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {filtered.map((h, idx) => {
                const meta = CATEGORY_META[h.category] || CATEGORY_META.general;
                return (
                  <Animated.View key={h.habit_id} entering={FadeInDown.delay(idx * 40).duration(300)}>
                    <View style={[styles.card, h.done_today && { opacity: 0.7 }]}>
                      <View style={[styles.icoBox, { backgroundColor: (h.color || meta.color) + "22" }]}>
                        <Ionicons name={(h.icon as any) || meta.icon} size={22} color={h.color || meta.color} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.name, h.done_today && { textDecorationLine: "line-through", color: theme.color.onSurfaceTertiary }]}>{h.name}</Text>
                        <View style={styles.metaRow}>
                          <StreakFlame count={h.streak || 0} size={12} />
                          <View style={styles.dot} />
                          <Text style={styles.meta}>Best {h.best_streak || 0}d</Text>
                          <View style={styles.dot} />
                          <Text style={styles.meta}>{h.total_completions || 0} total</Text>
                        </View>
                      </View>
                      <View style={{ alignItems: "center", gap: 4 }}>
                        <HabitCheck
                          testID={`habit-check-${h.habit_id}`}
                          done={!!h.done_today}
                          color={h.color || meta.color}
                          onToggle={() => toggle(h)}
                        />
                        <Pressable testID={`habit-del-${h.habit_id}`} onPress={() => del(h)} hitSlop={6}>
                          <Ionicons name="trash-outline" size={14} color={theme.color.onSurfaceTertiary} />
                        </Pressable>
                      </View>
                    </View>
                  </Animated.View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}

      <NewHabitModal
        visible={showNew}
        onClose={() => setShowNew(false)}
        onCreate={create}
        nh={nh}
        setNh={setNh}
      />
      <Confetti trigger={confetti} />
    </SafeAreaView>
  );
}

function NewHabitModal({ visible, onClose, onCreate, nh, setNh }: any) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>NEW HABIT</Text>
              <Pressable testID="habit-modal-close" onPress={onClose}><Ionicons name="close" size={22} color={theme.color.onSurface} /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <TextInput
                testID="habit-name-input"
                value={nh.name}
                onChangeText={(v: string) => setNh({ ...nh, name: v })}
                placeholder="Habit name (e.g. Read 10 pages)"
                placeholderTextColor={theme.color.onSurfaceTertiary}
                style={styles.input}
              />

              <Text style={styles.miniLbl}>CATEGORY</Text>
              <View style={styles.gridRow}>
                {Object.entries(CATEGORY_META).map(([k, m]) => (
                  <Pressable
                    key={k}
                    testID={`habit-cat-${k}`}
                    onPress={() => setNh({ ...nh, category: k, color: m.color, icon: m.icon })}
                    style={[styles.gridChip, nh.category === k && { backgroundColor: m.color + "33", borderColor: m.color }]}
                  >
                    <Ionicons name={m.icon as any} size={14} color={nh.category === k ? m.color : theme.color.onSurfaceTertiary} />
                    <Text style={[styles.gridChipTxt, nh.category === k && { color: m.color }]}>{m.label}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.miniLbl}>ICON</Text>
              <View style={styles.iconGrid}>
                {HABIT_ICONS.map(ic => (
                  <Pressable
                    key={ic}
                    testID={`habit-icon-${ic}`}
                    onPress={() => setNh({ ...nh, icon: ic })}
                    style={[styles.iconChip, nh.icon === ic && { backgroundColor: nh.color, borderColor: nh.color }]}
                  >
                    <Ionicons name={ic as any} size={18} color={nh.icon === ic ? "#fff" : theme.color.onSurfaceSecondary} />
                  </Pressable>
                ))}
              </View>

              <Text style={styles.miniLbl}>COLOR</Text>
              <View style={styles.colorGrid}>
                {HABIT_COLORS.map(c => (
                  <Pressable
                    key={c}
                    testID={`habit-color-${c}`}
                    onPress={() => setNh({ ...nh, color: c })}
                    style={[styles.colorChip, { backgroundColor: c }, nh.color === c && styles.colorChipActive]}
                  />
                ))}
              </View>

              <Pressable testID="habit-create-btn" onPress={onCreate} style={styles.createBtn}>
                <Text style={styles.createBtnTxt}>CREATE HABIT</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md, paddingBottom: theme.spacing.sm },
  title: { color: theme.color.onSurface, fontSize: 26, fontWeight: "900" },
  subtitle: { color: theme.color.onSurfaceTertiary, fontSize: 12, marginTop: 2 },
  fab: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.color.brand, alignItems: "center", justifyContent: "center" },
  chipsRow: { gap: 8, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm, paddingRight: theme.spacing.xl },
  chip: { flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 14, borderRadius: theme.radius.pill, backgroundColor: theme.color.surfaceSecondary, borderWidth: 1, borderColor: theme.color.border, justifyContent: "center" },
  chipActive: { backgroundColor: theme.color.brand, borderColor: theme.color.brand },
  chipTxt: { color: theme.color.onSurfaceTertiary, fontSize: 11, fontWeight: "800", letterSpacing: 0.7 },
  chipTxtActive: { color: "#fff" },
  listPad: { paddingHorizontal: theme.spacing.lg, paddingBottom: 40 },
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: theme.spacing.md, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.color.border },
  icoBox: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  name: { color: theme.color.onSurface, fontSize: 15, fontWeight: "700" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 },
  meta: { color: theme.color.onSurfaceTertiary, fontSize: 11 },
  dot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: theme.color.borderStrong },
  empty: { alignItems: "center", paddingVertical: 60, gap: 8 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: theme.color.brandTertiary, alignItems: "center", justifyContent: "center" },
  emptyTitle: { color: theme.color.onSurface, fontSize: 17, fontWeight: "800", marginTop: 6 },
  emptySub: { color: theme.color.onSurfaceTertiary, fontSize: 13, textAlign: "center" },
  emptyBtn: { marginTop: 12, backgroundColor: theme.color.brand, paddingHorizontal: 20, paddingVertical: 12, borderRadius: theme.radius.pill },
  emptyBtnTxt: { color: "#fff", fontWeight: "800", letterSpacing: 0.5 },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: theme.color.surfaceSecondary, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: theme.spacing.lg, maxHeight: "88%" },
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: theme.spacing.md },
  modalTitle: { color: theme.color.onSurface, fontSize: 14, fontWeight: "900", letterSpacing: 1 },
  input: { backgroundColor: theme.color.surfaceTertiary, color: theme.color.onSurface, padding: 14, borderRadius: theme.radius.md, marginBottom: 8, borderWidth: 1, borderColor: theme.color.border, fontSize: 14 },
  miniLbl: { color: theme.color.onSurfaceTertiary, fontSize: 10, letterSpacing: 1, marginTop: 12, marginBottom: 8 },
  gridRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  gridChip: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: theme.radius.pill, backgroundColor: theme.color.surfaceTertiary, borderWidth: 1, borderColor: theme.color.border },
  gridChipTxt: { color: theme.color.onSurfaceTertiary, fontSize: 11, fontWeight: "700" },
  iconGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  iconChip: { width: 38, height: 38, borderRadius: 10, backgroundColor: theme.color.surfaceTertiary, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.color.border },
  colorGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  colorChip: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: "transparent" },
  colorChipActive: { borderColor: theme.color.onSurface, transform: [{ scale: 1.1 }] },
  createBtn: { backgroundColor: theme.color.brand, padding: 14, borderRadius: theme.radius.md, alignItems: "center", marginTop: theme.spacing.lg, marginBottom: theme.spacing.md },
  createBtnTxt: { color: "#fff", fontWeight: "900", letterSpacing: 1 },
});
