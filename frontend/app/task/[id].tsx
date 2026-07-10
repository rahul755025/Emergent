import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { theme, priorityColor, statusMeta } from "@/src/theme";
import { api } from "@/src/api/client";

export default function TaskDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [task, setTask] = useState<any>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [newSub, setNewSub] = useState("");
  const [newChk, setNewChk] = useState("");
  const [newComment, setNewComment] = useState("");

  const load = useCallback(async () => {
    try {
      const [t, c] = await Promise.all([api.get(`/tasks/${id}`), api.get(`/tasks/${id}/comments`)]);
      setTask(t); setComments(c);
    } catch (e) { console.log("task detail err", e); }
    finally { setLoading(false); }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const save = async (updates: any) => {
    const fresh = await api.put(`/tasks/${id}`, updates);
    setTask(fresh);
  };

  const addSub = async () => {
    if (!newSub.trim()) return;
    const st = [...(task.subtasks || []), { id: `st_${Date.now()}`, title: newSub.trim(), done: false }];
    setNewSub("");
    await save({ subtasks: st });
  };
  const toggleSub = async (sid: string) => {
    const st = task.subtasks.map((s: any) => s.id === sid ? { ...s, done: !s.done } : s);
    await save({ subtasks: st });
  };
  const delSub = async (sid: string) => {
    await save({ subtasks: task.subtasks.filter((s: any) => s.id !== sid) });
  };
  const addChk = async () => {
    if (!newChk.trim()) return;
    const cl = [...(task.checklist || []), { id: `cl_${Date.now()}`, text: newChk.trim(), done: false }];
    setNewChk("");
    await save({ checklist: cl });
  };
  const toggleChk = async (cid: string) => {
    const cl = task.checklist.map((c: any) => c.id === cid ? { ...c, done: !c.done } : c);
    await save({ checklist: cl });
  };
  const delChk = async (cid: string) => {
    await save({ checklist: task.checklist.filter((c: any) => c.id !== cid) });
  };

  const postComment = async () => {
    if (!newComment.trim()) return;
    await api.post(`/tasks/${id}/comments`, { text: newComment.trim() });
    setNewComment("");
    const c = await api.get(`/tasks/${id}/comments`);
    setComments(c);
  };

  const del = async () => {
    await api.del(`/tasks/${id}`);
    router.back();
  };

  if (loading || !task) {
    return <SafeAreaView style={styles.root}><View style={styles.center}><ActivityIndicator color={theme.color.brand} size="large" /></View></SafeAreaView>;
  }

  const total = (task.subtasks?.length || 0) + (task.checklist?.length || 0);
  const done = (task.subtasks?.filter((s: any) => s.done).length || 0) + (task.checklist?.filter((c: any) => c.done).length || 0);
  const progress = total > 0 ? (done / total) * 100 : 0;

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]} testID="task-detail-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }} keyboardVerticalOffset={20}>
        <View style={styles.header}>
          <Pressable testID="task-back" onPress={() => router.back()} style={styles.hBtn}>
            <Ionicons name="chevron-back" size={22} color={theme.color.onSurface} />
          </Pressable>
          <Text style={styles.hTitle}>TASK</Text>
          <Pressable testID="task-delete-btn" onPress={del} style={styles.hBtn}>
            <Ionicons name="trash" size={20} color={theme.color.error} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.tTitle}>{task.title}</Text>
          {task.description ? <Text style={styles.tDesc}>{task.description}</Text> : null}

          <View style={styles.metaRow}>
            <View style={[styles.chip, { borderColor: priorityColor[task.priority] }]}>
              <Text style={[styles.chipTxt, { color: priorityColor[task.priority] }]}>{task.priority?.toUpperCase()}</Text>
            </View>
            <View style={[styles.chip, { borderColor: statusMeta[task.status]?.color }]}>
              <Text style={[styles.chipTxt, { color: statusMeta[task.status]?.color }]}>{statusMeta[task.status]?.label}</Text>
            </View>
            {task.due_date && (
              <View style={[styles.chip, { borderColor: theme.color.borderStrong }]}>
                <Text style={[styles.chipTxt, { color: theme.color.onSurfaceSecondary }]}>📅 {task.due_date}</Text>
              </View>
            )}
            {task.recurring && task.recurring !== "none" && (
              <View style={[styles.chip, { borderColor: theme.color.borderStrong }]}>
                <Text style={[styles.chipTxt, { color: theme.color.onSurfaceSecondary }]}>🔁 {task.recurring}</Text>
              </View>
            )}
          </View>

          {/* Status control */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>STATUS</Text>
            <View style={styles.statusRow}>
              {(["todo", "in_progress", "done"] as const).map(s => (
                <Pressable
                  key={s}
                  testID={`task-status-${s}`}
                  onPress={() => save({ status: s })}
                  style={[styles.sBtn, task.status === s && { backgroundColor: statusMeta[s].color }]}
                >
                  <Text style={[styles.sBtnTxt, task.status === s && { color: "#fff", fontWeight: "800" }]}>{statusMeta[s].label}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Progress */}
          {total > 0 && (
            <View style={styles.card}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}>
                <Text style={styles.cardTitle}>PROGRESS</Text>
                <Text style={styles.pct}>{done}/{total}</Text>
              </View>
              <View style={styles.progBg}><View style={[styles.progFill, { width: `${progress}%` }]} /></View>
            </View>
          )}

          {/* Subtasks */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>SUBTASKS</Text>
            {(task.subtasks || []).map((s: any) => (
              <View key={s.id} style={styles.item}>
                <Pressable testID={`subtask-toggle-${s.id}`} onPress={() => toggleSub(s.id)} hitSlop={8} style={[styles.mini, s.done && { backgroundColor: theme.color.brand, borderColor: theme.color.brand }]}>
                  {s.done && <Ionicons name="checkmark" size={12} color="#fff" />}
                </Pressable>
                <Text style={[styles.itemTxt, s.done && { textDecorationLine: "line-through", color: theme.color.onSurfaceTertiary }]}>{s.title}</Text>
                <Pressable onPress={() => delSub(s.id)} hitSlop={8}><Ionicons name="close" size={16} color={theme.color.onSurfaceTertiary} /></Pressable>
              </View>
            ))}
            <View style={styles.addRow}>
              <TextInput
                testID="subtask-input"
                value={newSub} onChangeText={setNewSub}
                placeholder="Add subtask"
                placeholderTextColor={theme.color.onSurfaceTertiary}
                style={styles.addInput}
                onSubmitEditing={addSub}
              />
              <Pressable testID="subtask-add" onPress={addSub} style={styles.addBtn}><Ionicons name="add" size={18} color="#fff" /></Pressable>
            </View>
          </View>

          {/* Checklist */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>CHECKLIST</Text>
            {(task.checklist || []).map((c: any) => (
              <View key={c.id} style={styles.item}>
                <Pressable testID={`checklist-toggle-${c.id}`} onPress={() => toggleChk(c.id)} hitSlop={8} style={[styles.mini, c.done && { backgroundColor: theme.color.success, borderColor: theme.color.success }]}>
                  {c.done && <Ionicons name="checkmark" size={12} color="#fff" />}
                </Pressable>
                <Text style={[styles.itemTxt, c.done && { textDecorationLine: "line-through", color: theme.color.onSurfaceTertiary }]}>{c.text}</Text>
                <Pressable onPress={() => delChk(c.id)} hitSlop={8}><Ionicons name="close" size={16} color={theme.color.onSurfaceTertiary} /></Pressable>
              </View>
            ))}
            <View style={styles.addRow}>
              <TextInput
                testID="checklist-input"
                value={newChk} onChangeText={setNewChk}
                placeholder="Add checklist item"
                placeholderTextColor={theme.color.onSurfaceTertiary}
                style={styles.addInput}
                onSubmitEditing={addChk}
              />
              <Pressable testID="checklist-add" onPress={addChk} style={styles.addBtn}><Ionicons name="add" size={18} color="#fff" /></Pressable>
            </View>
          </View>

          {/* Comments */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>COMMENTS ({comments.length})</Text>
            {comments.map(c => (
              <View key={c.comment_id} style={styles.cmt}>
                <View style={styles.avatar}><Text style={styles.avatarTxt}>{(c.user_name || "?")[0]?.toUpperCase()}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cmtName}>{c.user_name || "User"}</Text>
                  <Text style={styles.cmtTxt}>{c.text}</Text>
                </View>
              </View>
            ))}
            <View style={styles.addRow}>
              <TextInput
                testID="comment-input"
                value={newComment} onChangeText={setNewComment}
                placeholder="Add a comment..."
                placeholderTextColor={theme.color.onSurfaceTertiary}
                style={styles.addInput}
                onSubmitEditing={postComment}
              />
              <Pressable testID="comment-send" onPress={postComment} style={styles.addBtn}><Ionicons name="send" size={16} color="#fff" /></Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  hBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: theme.radius.md },
  hTitle: { color: theme.color.onSurface, fontSize: 12, fontWeight: "800", letterSpacing: 1.5 },
  scroll: { padding: theme.spacing.lg, paddingBottom: 60 },
  tTitle: { color: theme.color.onSurface, fontSize: 22, fontWeight: "900" },
  tDesc: { color: theme.color.onSurfaceSecondary, fontSize: 14, marginTop: 6, lineHeight: 20 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: theme.spacing.md },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: theme.radius.pill, borderWidth: 1 },
  chipTxt: { fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  card: { backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.md, borderRadius: theme.radius.lg, marginTop: theme.spacing.md, borderWidth: 1, borderColor: theme.color.border },
  cardTitle: { color: theme.color.onSurface, fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  statusRow: { flexDirection: "row", gap: 6, marginTop: 10 },
  sBtn: { flex: 1, paddingVertical: 10, backgroundColor: theme.color.surfaceTertiary, alignItems: "center", borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border },
  sBtnTxt: { color: theme.color.onSurfaceTertiary, fontSize: 11, letterSpacing: 0.5 },
  pct: { color: theme.color.brand, fontWeight: "800", fontSize: 12 },
  progBg: { height: 8, backgroundColor: theme.color.surfaceTertiary, borderRadius: 4, overflow: "hidden" },
  progFill: { height: "100%", backgroundColor: theme.color.brand },
  item: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.color.divider },
  mini: { width: 18, height: 18, borderRadius: 4, borderWidth: 2, borderColor: theme.color.borderStrong, alignItems: "center", justifyContent: "center" },
  itemTxt: { flex: 1, color: theme.color.onSurface, fontSize: 13 },
  addRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  addInput: { flex: 1, backgroundColor: theme.color.surfaceTertiary, color: theme.color.onSurface, padding: 10, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border, fontSize: 13 },
  addBtn: { width: 42, backgroundColor: theme.color.brand, alignItems: "center", justifyContent: "center", borderRadius: theme.radius.md },
  cmt: { flexDirection: "row", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.color.divider },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: theme.color.brand, alignItems: "center", justifyContent: "center" },
  avatarTxt: { color: "#fff", fontWeight: "900" },
  cmtName: { color: theme.color.brand, fontSize: 11, fontWeight: "800", letterSpacing: 0.5 },
  cmtTxt: { color: theme.color.onSurface, fontSize: 13, marginTop: 2 },
});
