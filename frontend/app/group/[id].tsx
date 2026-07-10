import React, { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { theme, priorityColor } from "@/src/theme";
import { api } from "@/src/api/client";

export default function GroupDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [grp, setGrp] = useState<any>(null);
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [g, t] = await Promise.all([api.get(`/groups/${id}`), api.get(`/tasks?group_id=${id}`)]);
      setGrp(g); setTasks(t);
    } catch (e) { console.log("group detail err", e); }
    finally { setLoading(false); }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (loading || !grp) {
    return <SafeAreaView style={styles.root}><View style={styles.center}><ActivityIndicator color={theme.color.brand} size="large" /></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="group-detail-screen">
      <View style={styles.header}>
        <Pressable testID="group-back" onPress={() => router.back()} style={styles.hBtn}>
          <Ionicons name="chevron-back" size={22} color={theme.color.onSurface} />
        </Pressable>
        <Text style={styles.hTitle}>GROUP</Text>
        <View style={styles.hBtn} />
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          <View style={styles.gIcon}>
            <Ionicons name={grp.is_public ? "globe" : "lock-closed"} size={24} color="#fff" />
          </View>
          <Text style={styles.gName}>{grp.name}</Text>
          {grp.description ? <Text style={styles.gDesc}>{grp.description}</Text> : null}
          <Text style={styles.gStat}>{grp.members?.length || 0} MEMBERS · {grp.is_public ? "PUBLIC" : "PRIVATE"}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>MEMBERS ({(grp.member_details || []).length})</Text>
          <View style={styles.memberList}>
            {(grp.member_details || []).map((m: any) => (
              <View key={m.user_id} style={styles.member}>
                <View style={styles.avatar}><Text style={styles.avTxt}>{(m.name || "?")[0]?.toUpperCase()}</Text></View>
                <Text style={styles.mName} numberOfLines={1}>{m.name}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>GROUP TASKS ({tasks.length})</Text>
          {tasks.length === 0 ? (
            <Text style={styles.empty}>No tasks assigned to this group yet.</Text>
          ) : (
            tasks.map(t => (
              <Pressable
                key={t.task_id}
                testID={`group-task-${t.task_id}`}
                onPress={() => router.push(`/task/${t.task_id}`)}
                style={styles.task}
              >
                <View style={[styles.dot, { backgroundColor: priorityColor[t.priority] }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.tTitle}>{t.title}</Text>
                  <Text style={styles.tMeta}>{t.status?.replace("_", " ").toUpperCase()}{t.due_date ? ` · ${t.due_date}` : ""}</Text>
                </View>
              </Pressable>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  hBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  hTitle: { color: theme.color.onSurface, fontSize: 12, fontWeight: "800", letterSpacing: 1.5 },
  scroll: { padding: theme.spacing.lg, paddingBottom: 60 },
  hero: { alignItems: "center", padding: theme.spacing.xl, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.color.border },
  gIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: theme.color.brand, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  gName: { color: theme.color.onSurface, fontSize: 22, fontWeight: "900" },
  gDesc: { color: theme.color.onSurfaceSecondary, fontSize: 13, marginTop: 6, textAlign: "center" },
  gStat: { color: theme.color.brand, fontSize: 11, fontWeight: "800", letterSpacing: 1, marginTop: 8 },
  card: { backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.md, borderRadius: theme.radius.lg, marginTop: theme.spacing.md, borderWidth: 1, borderColor: theme.color.border },
  cardTitle: { color: theme.color.onSurface, fontSize: 11, fontWeight: "800", letterSpacing: 1.5, marginBottom: 10 },
  memberList: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  member: { alignItems: "center", width: 60 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.color.brand, alignItems: "center", justifyContent: "center" },
  avTxt: { color: "#fff", fontWeight: "900" },
  mName: { color: theme.color.onSurface, fontSize: 10, marginTop: 4, textAlign: "center" },
  empty: { color: theme.color.onSurfaceTertiary, fontSize: 13, textAlign: "center", paddingVertical: 12 },
  task: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.color.divider },
  dot: { width: 8, height: 8, borderRadius: 4 },
  tTitle: { color: theme.color.onSurface, fontSize: 13, fontWeight: "700" },
  tMeta: { color: theme.color.onSurfaceTertiary, fontSize: 10, marginTop: 2, letterSpacing: 0.5 },
});
