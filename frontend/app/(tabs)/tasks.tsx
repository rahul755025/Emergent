import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, Pressable, FlatList, Modal, TextInput,
  KeyboardAvoidingView, Platform, ActivityIndicator, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { theme, priorityColor, statusMeta } from "@/src/theme";
import { api } from "@/src/api/client";

type ViewMode = "list" | "kanban" | "calendar" | "timeline";
const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
const RECURRING = ["none", "daily", "weekly", "monthly"] as const;

export default function Tasks() {
  const params = useLocalSearchParams<{ new?: string }>();
  const router = useRouter();
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [mode, setMode] = useState<ViewMode>("list");
  const [showNew, setShowNew] = useState(false);
  const [nt, setNt] = useState<any>(defaultNew());

  function defaultNew() {
    return { title: "", description: "", priority: "medium", due_date: "", recurring: "none", tags: [] as string[] };
  }

  const load = useCallback(async () => {
    try {
      const t = await api.get("/tasks");
      setTasks(t);
    } catch (e) { console.log("tasks err", e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    if (params.new === "1") {
      setShowNew(true);
      router.setParams({ new: undefined as any });
    }
  }, [params.new, router]);

  const create = async () => {
    if (!nt.title.trim()) return;
    const body: any = { ...nt };
    if (body.recurring === "none") delete body.recurring;
    if (!body.due_date) delete body.due_date;
    await api.post("/tasks", body);
    setShowNew(false);
    setNt(defaultNew());
    load();
  };

  const toggleStatus = async (t: any, status: string) => {
    await api.put(`/tasks/${t.task_id}`, { status });
    load();
  };

  const del = async (t: any) => {
    await api.del(`/tasks/${t.task_id}`);
    load();
  };

  const grouped = useMemo(() => ({
    todo: tasks.filter(t => t.status === "todo"),
    in_progress: tasks.filter(t => t.status === "in_progress"),
    done: tasks.filter(t => t.status === "done"),
  }), [tasks]);

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="tasks-screen">
      <View style={styles.stickyHeader}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>TASKS</Text>
          <Pressable testID="tasks-add-fab" onPress={() => setShowNew(true)} style={styles.fab}>
            <Ionicons name="add" size={22} color="#fff" />
          </Pressable>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {(["list", "kanban", "calendar", "timeline"] as ViewMode[]).map(m => (
            <Pressable
              key={m}
              testID={`tasks-view-${m}`}
              onPress={() => setMode(m)}
              style={[styles.chip, mode === m && styles.chipActive]}
            >
              <Text style={[styles.chipTxt, mode === m && styles.chipTxtActive]}>{m.toUpperCase()}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={theme.color.brand} size="large" /></View>
      ) : (
        <>
          {mode === "list" && (
            <FlatList
              data={tasks}
              keyExtractor={i => i.task_id}
              contentContainerStyle={styles.listPad}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={theme.color.brand} />}
              ListEmptyComponent={<EmptyState onCreate={() => setShowNew(true)} />}
              renderItem={({ item }) => (
                <TaskCard t={item} onPress={() => router.push(`/task/${item.task_id}`)} onToggle={s => toggleStatus(item, s)} onDelete={() => del(item)} />
              )}
            />
          )}

          {mode === "kanban" && (
            <ScrollView horizontal contentContainerStyle={styles.kanbanScroll} showsHorizontalScrollIndicator={false}>
              {(["todo", "in_progress", "done"] as const).map(col => (
                <View key={col} style={styles.kanCol}>
                  <View style={styles.kanHead}>
                    <View style={[styles.kanDot, { backgroundColor: statusMeta[col].color }]} />
                    <Text style={styles.kanTitle}>{statusMeta[col].label}</Text>
                    <Text style={styles.kanCount}>{grouped[col].length}</Text>
                  </View>
                  <ScrollView contentContainerStyle={{ paddingBottom: 40, gap: 8 }}>
                    {grouped[col].length === 0 ? (
                      <Text style={styles.kanEmpty}>No tasks</Text>
                    ) : grouped[col].map(t => (
                      <TaskCard key={t.task_id} t={t} compact onPress={() => router.push(`/task/${t.task_id}`)} onToggle={s => toggleStatus(t, s)} onDelete={() => del(t)} />
                    ))}
                  </ScrollView>
                </View>
              ))}
            </ScrollView>
          )}

          {mode === "calendar" && <CalendarView tasks={tasks} onOpen={id => router.push(`/task/${id}`)} />}
          {mode === "timeline" && <TimelineView tasks={tasks} onOpen={id => router.push(`/task/${id}`)} />}
        </>
      )}

      {/* New Task Modal */}
      <Modal visible={showNew} animationType="slide" transparent onRequestClose={() => setShowNew(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
          <View style={styles.modalBg}>
            <View style={styles.modalCard}>
              <View style={styles.modalHead}>
                <Text style={styles.modalTitle}>NEW TASK</Text>
                <Pressable testID="new-task-close" onPress={() => setShowNew(false)}>
                  <Ionicons name="close" size={22} color={theme.color.onSurface} />
                </Pressable>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled">
                <TextInput
                  testID="new-task-title"
                  value={nt.title}
                  onChangeText={v => setNt({ ...nt, title: v })}
                  placeholder="Task title *"
                  placeholderTextColor={theme.color.onSurfaceTertiary}
                  style={styles.input}
                />
                <TextInput
                  testID="new-task-desc"
                  value={nt.description}
                  onChangeText={v => setNt({ ...nt, description: v })}
                  placeholder="Description (optional)"
                  placeholderTextColor={theme.color.onSurfaceTertiary}
                  multiline
                  style={[styles.input, { height: 80, textAlignVertical: "top" }]}
                />
                <TextInput
                  testID="new-task-due"
                  value={nt.due_date}
                  onChangeText={v => setNt({ ...nt, due_date: v })}
                  placeholder="Due date YYYY-MM-DD (optional)"
                  placeholderTextColor={theme.color.onSurfaceTertiary}
                  style={styles.input}
                />
                <Text style={styles.miniLbl}>PRIORITY</Text>
                <View style={styles.rowChips}>
                  {PRIORITIES.map(p => (
                    <Pressable
                      key={p}
                      testID={`new-task-priority-${p}`}
                      onPress={() => setNt({ ...nt, priority: p })}
                      style={[styles.rChip, nt.priority === p && { backgroundColor: priorityColor[p] + "33", borderColor: priorityColor[p] }]}
                    >
                      <Text style={[styles.rChipTxt, nt.priority === p && { color: priorityColor[p] }]}>{p.toUpperCase()}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.miniLbl}>RECURRING</Text>
                <View style={styles.rowChips}>
                  {RECURRING.map(r => (
                    <Pressable
                      key={r}
                      testID={`new-task-recurring-${r}`}
                      onPress={() => setNt({ ...nt, recurring: r })}
                      style={[styles.rChip, nt.recurring === r && { backgroundColor: theme.color.brandTertiary, borderColor: theme.color.brand }]}
                    >
                      <Text style={[styles.rChipTxt, nt.recurring === r && { color: theme.color.brand }]}>{r.toUpperCase()}</Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable testID="new-task-create" onPress={create} style={styles.createBtn}>
                  <Text style={styles.createBtnTxt}>CREATE TASK</Text>
                </Pressable>
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function TaskCard({ t, onPress, onToggle, onDelete, compact }: any) {
  const nextStatus = t.status === "todo" ? "in_progress" : t.status === "in_progress" ? "done" : "todo";
  return (
    <Pressable testID={`task-card-${t.task_id}`} onPress={onPress} style={[styles.tCard, compact && { padding: 10 }]}>
      <View style={styles.tRow}>
        <Pressable testID={`task-toggle-${t.task_id}`} onPress={() => onToggle(nextStatus)} hitSlop={8} style={[styles.check, t.status === "done" && { backgroundColor: theme.color.brand, borderColor: theme.color.brand }]}>
          {t.status === "done" && <Ionicons name="checkmark" size={12} color="#fff" />}
          {t.status === "in_progress" && <View style={{ width: 8, height: 8, backgroundColor: theme.color.brand, borderRadius: 2 }} />}
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={[styles.tTitle, t.status === "done" && { textDecorationLine: "line-through", color: theme.color.onSurfaceTertiary }]}>{t.title}</Text>
          <View style={styles.tMeta}>
            <View style={[styles.pChip, { borderColor: priorityColor[t.priority] }]}>
              <Text style={[styles.pChipTxt, { color: priorityColor[t.priority] }]}>{t.priority?.toUpperCase()}</Text>
            </View>
            {t.due_date && <Text style={styles.tDue}>📅 {t.due_date}</Text>}
            {t.recurring && <Text style={styles.tDue}>🔁 {t.recurring}</Text>}
            {(t.subtasks?.length > 0 || t.checklist?.length > 0) && (
              <Text style={styles.tDue}>✓ {(t.subtasks?.filter((s: any) => s.done).length || 0) + (t.checklist?.filter((c: any) => c.done).length || 0)}/{(t.subtasks?.length || 0) + (t.checklist?.length || 0)}</Text>
            )}
          </View>
        </View>
        <Pressable testID={`task-delete-${t.task_id}`} onPress={onDelete} hitSlop={8}>
          <Ionicons name="trash-outline" size={16} color={theme.color.onSurfaceTertiary} />
        </Pressable>
      </View>
    </Pressable>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <View style={styles.emptyBox}>
      <Ionicons name="folder-open-outline" size={56} color={theme.color.onSurfaceTertiary} />
      <Text style={styles.emptyTitle}>No tasks yet</Text>
      <Text style={styles.emptySub}>Create your first task to get started</Text>
      <Pressable testID="empty-create-btn" onPress={onCreate} style={styles.emptyBtn}>
        <Text style={styles.emptyBtnTxt}>+ CREATE TASK</Text>
      </Pressable>
    </View>
  );
}

function CalendarView({ tasks, onOpen }: { tasks: any[]; onOpen: (id: string) => void }) {
  const [monthOffset, setMonthOffset] = useState(0);
  const base = new Date();
  base.setDate(1); base.setMonth(base.getMonth() + monthOffset);
  const year = base.getFullYear();
  const month = base.getMonth();
  const first = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const byDate: Record<string, any[]> = {};
  tasks.forEach(t => {
    if (t.due_date) {
      if (!byDate[t.due_date]) byDate[t.due_date] = [];
      byDate[t.due_date].push(t);
    }
  });

  const [selected, setSelected] = useState<string | null>(null);
  const cells: (number | null)[] = [];
  for (let i = 0; i < first; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <ScrollView contentContainerStyle={{ padding: theme.spacing.lg, paddingBottom: 60 }}>
      <View style={styles.calNav}>
        <Pressable testID="cal-prev" onPress={() => setMonthOffset(o => o - 1)}><Ionicons name="chevron-back" size={22} color={theme.color.onSurface} /></Pressable>
        <Text style={styles.calMonth}>{base.toLocaleString("default", { month: "long" })} {year}</Text>
        <Pressable testID="cal-next" onPress={() => setMonthOffset(o => o + 1)}><Ionicons name="chevron-forward" size={22} color={theme.color.onSurface} /></Pressable>
      </View>
      <View style={styles.calGrid}>
        {["S","M","T","W","T","F","S"].map((d, i) => <Text key={i} style={styles.calDayHdr}>{d}</Text>)}
        {cells.map((d, i) => {
          const iso = d ? `${year}-${String(month+1).padStart(2,"0")}-${String(d).padStart(2,"0")}` : null;
          const has = iso && byDate[iso]?.length > 0;
          return (
            <Pressable
              key={i}
              disabled={!d}
              onPress={() => iso && setSelected(iso)}
              style={[styles.calCell, selected === iso && { backgroundColor: theme.color.brand }]}
            >
              {d && <Text style={[styles.calCellTxt, selected === iso && { color: "#fff", fontWeight: "800" }]}>{d}</Text>}
              {has && <View style={[styles.calDot, selected === iso && { backgroundColor: "#fff" }]} />}
            </Pressable>
          );
        })}
      </View>
      {selected && (
        <View style={{ marginTop: theme.spacing.lg }}>
          <Text style={styles.calSelTitle}>{selected}</Text>
          {(byDate[selected] || []).length === 0 ? (
            <Text style={styles.emptySub}>No tasks on this day</Text>
          ) : byDate[selected].map(t => (
            <Pressable key={t.task_id} onPress={() => onOpen(t.task_id)} style={styles.calTask}>
              <View style={[styles.calTaskDot, { backgroundColor: priorityColor[t.priority] }]} />
              <Text style={styles.calTaskTxt}>{t.title}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function TimelineView({ tasks, onOpen }: { tasks: any[]; onOpen: (id: string) => void }) {
  const sorted = [...tasks].filter(t => t.due_date).sort((a, b) => (a.due_date > b.due_date ? 1 : -1));
  const grouped: Record<string, any[]> = {};
  sorted.forEach(t => { (grouped[t.due_date] = grouped[t.due_date] || []).push(t); });
  const dates = Object.keys(grouped);

  return (
    <ScrollView contentContainerStyle={{ padding: theme.spacing.lg, paddingBottom: 60 }}>
      {dates.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No dated tasks</Text>
          <Text style={styles.emptySub}>Add a due date to see tasks on the timeline</Text>
        </View>
      ) : dates.map(d => (
        <View key={d} style={styles.tlRow}>
          <View style={styles.tlLeft}>
            <View style={styles.tlDot} />
            <View style={styles.tlLine} />
          </View>
          <View style={{ flex: 1, paddingBottom: theme.spacing.lg }}>
            <Text style={styles.tlDate}>{d}</Text>
            {grouped[d].map(t => (
              <Pressable key={t.task_id} onPress={() => onOpen(t.task_id)} style={styles.tlItem}>
                <View style={[styles.pChip, { borderColor: priorityColor[t.priority] }]}>
                  <Text style={[styles.pChipTxt, { color: priorityColor[t.priority] }]}>{t.priority?.[0]?.toUpperCase()}</Text>
                </View>
                <Text style={[styles.tlTitle, t.status === "done" && { textDecorationLine: "line-through", color: theme.color.onSurfaceTertiary }]} numberOfLines={1}>{t.title}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  stickyHeader: { backgroundColor: theme.color.surface, paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: theme.spacing.md },
  title: { color: theme.color.onSurface, fontSize: 24, fontWeight: "900", letterSpacing: 1 },
  fab: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.color.brand, alignItems: "center", justifyContent: "center" },
  chipsRow: { gap: 8, paddingBottom: theme.spacing.md, paddingRight: theme.spacing.lg },
  chip: { flexShrink: 0, height: 36, paddingHorizontal: 14, borderRadius: theme.radius.pill, backgroundColor: theme.color.surfaceSecondary, borderWidth: 1, borderColor: theme.color.border, justifyContent: "center" },
  chipActive: { backgroundColor: theme.color.brand, borderColor: theme.color.brand },
  chipTxt: { color: theme.color.onSurfaceTertiary, fontSize: 11, fontWeight: "800", letterSpacing: 0.7 },
  chipTxtActive: { color: "#fff" },
  listPad: { padding: theme.spacing.lg, gap: 10, paddingBottom: 60 },
  tCard: { backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.md, padding: theme.spacing.md, borderWidth: 1, borderColor: theme.color.border },
  tRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: theme.color.borderStrong, alignItems: "center", justifyContent: "center" },
  tTitle: { color: theme.color.onSurface, fontSize: 14, fontWeight: "700" },
  tMeta: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6, flexWrap: "wrap" },
  pChip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1 },
  pChipTxt: { fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },
  tDue: { color: theme.color.onSurfaceTertiary, fontSize: 11 },
  emptyBox: { alignItems: "center", paddingVertical: 60, gap: 8 },
  emptyTitle: { color: theme.color.onSurface, fontSize: 18, fontWeight: "800" },
  emptySub: { color: theme.color.onSurfaceTertiary, fontSize: 13 },
  emptyBtn: { marginTop: theme.spacing.md, backgroundColor: theme.color.brand, paddingHorizontal: 20, paddingVertical: 12, borderRadius: theme.radius.md },
  emptyBtnTxt: { color: "#fff", fontWeight: "800", letterSpacing: 1 },
  kanbanScroll: { padding: theme.spacing.md, gap: theme.spacing.md, paddingBottom: 40 },
  kanCol: { width: 260, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.lg, padding: theme.spacing.md, borderWidth: 1, borderColor: theme.color.border },
  kanHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: theme.spacing.md },
  kanDot: { width: 8, height: 8, borderRadius: 4 },
  kanTitle: { color: theme.color.onSurface, flex: 1, fontWeight: "800", fontSize: 12, letterSpacing: 1 },
  kanCount: { color: theme.color.onSurfaceTertiary, fontSize: 11, fontWeight: "700" },
  kanEmpty: { color: theme.color.onSurfaceTertiary, fontSize: 12, textAlign: "center", paddingVertical: 20 },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: theme.color.surfaceSecondary, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: theme.spacing.lg, maxHeight: "85%" },
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: theme.spacing.md },
  modalTitle: { color: theme.color.onSurface, fontSize: 16, fontWeight: "900", letterSpacing: 1 },
  input: { backgroundColor: theme.color.surfaceTertiary, color: theme.color.onSurface, padding: 14, borderRadius: theme.radius.md, marginBottom: 10, borderWidth: 1, borderColor: theme.color.border, fontSize: 14 },
  miniLbl: { color: theme.color.onSurfaceTertiary, fontSize: 10, letterSpacing: 1, marginTop: 8, marginBottom: 6 },
  rowChips: { flexDirection: "row", gap: 6, flexWrap: "wrap", marginBottom: 6 },
  rChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: theme.radius.pill, backgroundColor: theme.color.surfaceTertiary, borderWidth: 1, borderColor: theme.color.border },
  rChipTxt: { color: theme.color.onSurfaceTertiary, fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
  createBtn: { backgroundColor: theme.color.brand, padding: 14, borderRadius: theme.radius.md, alignItems: "center", marginTop: theme.spacing.md, marginBottom: theme.spacing.lg },
  createBtnTxt: { color: "#fff", fontWeight: "900", letterSpacing: 1 },
  calNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: theme.spacing.md },
  calMonth: { color: theme.color.onSurface, fontSize: 16, fontWeight: "800", letterSpacing: 1 },
  calGrid: { flexDirection: "row", flexWrap: "wrap" },
  calDayHdr: { width: "14.28%", textAlign: "center", color: theme.color.onSurfaceTertiary, fontSize: 10, fontWeight: "700", paddingVertical: 6 },
  calCell: { width: "14.28%", aspectRatio: 1, alignItems: "center", justifyContent: "center", borderRadius: 8 },
  calCellTxt: { color: theme.color.onSurface, fontSize: 13 },
  calDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: theme.color.brand, position: "absolute", bottom: 6 },
  calSelTitle: { color: theme.color.brand, fontSize: 14, fontWeight: "800", marginBottom: 10 },
  calTask: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: theme.color.surfaceSecondary, padding: 12, borderRadius: theme.radius.md, marginBottom: 6, borderWidth: 1, borderColor: theme.color.border },
  calTaskDot: { width: 8, height: 8, borderRadius: 4 },
  calTaskTxt: { color: theme.color.onSurface, flex: 1, fontSize: 13, fontWeight: "600" },
  tlRow: { flexDirection: "row", gap: 12 },
  tlLeft: { width: 20, alignItems: "center" },
  tlDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: theme.color.brand, marginTop: 6 },
  tlLine: { width: 2, flex: 1, backgroundColor: theme.color.border, marginTop: 4 },
  tlDate: { color: theme.color.brand, fontSize: 12, fontWeight: "800", letterSpacing: 1, marginBottom: 6 },
  tlItem: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: theme.color.surfaceSecondary, padding: 12, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border, marginBottom: 6 },
  tlTitle: { color: theme.color.onSurface, fontSize: 13, fontWeight: "600", flex: 1 },
});
