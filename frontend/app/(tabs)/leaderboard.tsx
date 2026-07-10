import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import Animated, { FadeInUp } from "react-native-reanimated";
import { theme } from "@/src/theme";
import { api } from "@/src/api/client";
import { StreakFlame } from "@/src/components/HabitCheck";

export default function Leaderboard() {
  const [scope, setScope] = useState<"global" | "group">("global");
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [groups, setGroups] = useState<any[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const gs = await api.get("/groups?scope=mine");
      setGroups(gs);
      if (scope === "global") {
        const r = await api.get("/leaderboard?scope=global");
        setRows(r);
      } else {
        const gid = selectedGroup || gs[0]?.group_id;
        if (gid) {
          setSelectedGroup(gid);
          const r = await api.get(`/leaderboard?scope=group&group_id=${gid}`);
          setRows(r);
        } else {
          setRows([]);
        }
      }
    } catch (e) { console.log(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, [scope, selectedGroup]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const top3 = rows.slice(0, 3);
  const rest = rows.slice(3);

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="leaderboard-screen">
      <View style={styles.header}>
        <Text style={styles.title}>Leaderboard</Text>
        <Text style={styles.subtitle}>Rise. Compete. Repeat.</Text>
      </View>

      <View style={styles.scopeRow}>
        <Pressable testID="lb-scope-global" onPress={() => { setScope("global"); setLoading(true); }} style={[styles.scopeBtn, scope === "global" && styles.scopeBtnActive]}>
          <Ionicons name="globe" size={14} color={scope === "global" ? "#fff" : theme.color.onSurfaceTertiary} />
          <Text style={[styles.scopeTxt, scope === "global" && styles.scopeTxtActive]}>GLOBAL</Text>
        </Pressable>
        <Pressable testID="lb-scope-group" onPress={() => { setScope("group"); setLoading(true); }} style={[styles.scopeBtn, scope === "group" && styles.scopeBtnActive]}>
          <Ionicons name="people" size={14} color={scope === "group" ? "#fff" : theme.color.onSurfaceTertiary} />
          <Text style={[styles.scopeTxt, scope === "group" && styles.scopeTxtActive]}>MY GROUPS</Text>
        </Pressable>
      </View>

      {scope === "group" && groups.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.grpRow}>
          {groups.map(g => (
            <Pressable
              key={g.group_id}
              testID={`lb-group-${g.group_id}`}
              onPress={() => { setSelectedGroup(g.group_id); setLoading(true); }}
              style={[styles.grpChip, selectedGroup === g.group_id && styles.grpChipActive]}
            >
              <Text style={[styles.grpChipTxt, selectedGroup === g.group_id && { color: "#fff" }]}>{g.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={theme.color.brand} size="large" /></View>
      ) : rows.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}><Ionicons name="trophy-outline" size={44} color={theme.color.brand} /></View>
          <Text style={styles.emptyTitle}>No ranks yet</Text>
          <Text style={styles.emptySub}>{scope === "group" ? "Join a group to compete with friends" : "Complete habits and tasks to appear here"}</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={theme.color.brand} />}
        >
          {top3.length > 0 && (
            <View style={styles.podium}>
              {top3[1] && <PodiumSlot rank={2} u={top3[1]} h={140} />}
              {top3[0] && <PodiumSlot rank={1} u={top3[0]} h={170} />}
              {top3[2] && <PodiumSlot rank={3} u={top3[2]} h={110} />}
            </View>
          )}
          <View style={{ gap: 8, marginTop: theme.spacing.xl }}>
            {rest.map((r, i) => (
              <Animated.View key={r.user_id} entering={FadeInUp.delay(i * 40).duration(280)}>
                <View style={[styles.row, r.is_me && styles.rowMe]}>
                  <Text style={styles.rank}>#{r.rank}</Text>
                  <View style={[styles.avatar, r.is_me && { borderColor: theme.color.brand, borderWidth: 2 }]}>
                    <Text style={styles.avatarTxt}>{(r.name || "?")[0]?.toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{r.name}{r.is_me ? " (You)" : ""}</Text>
                    <View style={styles.metaRow}>
                      <StreakFlame count={r.streak || 0} size={11} />
                      <Text style={styles.meta}>Lv {r.level}</Text>
                    </View>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={styles.xp}>{scope === "group" ? `${r.weekly_completions || 0}` : `${r.xp}`}</Text>
                    <Text style={styles.xpLbl}>{scope === "group" ? "WEEK" : "XP"}</Text>
                  </View>
                </View>
              </Animated.View>
            ))}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function PodiumSlot({ rank, u, h }: { rank: number; u: any; h: number }) {
  const color = rank === 1 ? "#F59E0B" : rank === 2 ? "#8A8A96" : "#B45309";
  const icon = rank === 1 ? "trophy" : "medal";
  return (
    <View style={styles.podSlot}>
      <View style={[styles.avatar, { width: rank === 1 ? 60 : 48, height: rank === 1 ? 60 : 48, borderRadius: rank === 1 ? 30 : 24, borderColor: color, borderWidth: 3 }]}>
        <Text style={[styles.avatarTxt, { fontSize: rank === 1 ? 22 : 18 }]}>{(u.name || "?")[0]?.toUpperCase()}</Text>
      </View>
      <Text style={styles.podName} numberOfLines={1}>{u.name}</Text>
      <Text style={styles.podXp}>{u.xp} XP</Text>
      <View style={[styles.podBar, { height: h, backgroundColor: color + "33", borderColor: color }]}>
        <Ionicons name={icon as any} size={22} color={color} />
        <Text style={[styles.podRank, { color }]}>#{rank}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md, paddingBottom: theme.spacing.sm },
  title: { color: theme.color.onSurface, fontSize: 26, fontWeight: "900" },
  subtitle: { color: theme.color.onSurfaceTertiary, fontSize: 12, marginTop: 2 },
  scopeRow: { flexDirection: "row", gap: 8, paddingHorizontal: theme.spacing.lg, marginTop: theme.spacing.md },
  scopeBtn: { flexDirection: "row", alignItems: "center", gap: 6, flex: 1, paddingVertical: 10, borderRadius: theme.radius.pill, backgroundColor: theme.color.surfaceSecondary, borderWidth: 1, borderColor: theme.color.border, justifyContent: "center" },
  scopeBtnActive: { backgroundColor: theme.color.brand, borderColor: theme.color.brand },
  scopeTxt: { color: theme.color.onSurfaceTertiary, fontWeight: "800", fontSize: 11, letterSpacing: 0.7 },
  scopeTxtActive: { color: "#fff" },
  grpRow: { gap: 8, paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md },
  grpChip: { flexShrink: 0, height: 32, paddingHorizontal: 12, borderRadius: theme.radius.pill, backgroundColor: theme.color.surfaceSecondary, borderWidth: 1, borderColor: theme.color.border, justifyContent: "center" },
  grpChipActive: { backgroundColor: theme.color.brand, borderColor: theme.color.brand },
  grpChipTxt: { color: theme.color.onSurfaceTertiary, fontSize: 12, fontWeight: "700" },
  scroll: { padding: theme.spacing.lg, paddingBottom: 40 },
  podium: { flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 8, marginTop: theme.spacing.lg },
  podSlot: { alignItems: "center", flex: 1, maxWidth: 110 },
  podName: { color: theme.color.onSurface, fontSize: 12, fontWeight: "800", marginTop: 6, maxWidth: 100 },
  podXp: { color: theme.color.brand, fontSize: 11, fontWeight: "800", marginTop: 2 },
  podBar: { width: "100%", borderTopLeftRadius: 12, borderTopRightRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "flex-start", paddingTop: 12, marginTop: 8, gap: 4 },
  podRank: { fontSize: 22, fontWeight: "900" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: theme.spacing.md, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border },
  rowMe: { borderColor: theme.color.brand, backgroundColor: theme.color.brandTertiary + "30" },
  rank: { color: theme.color.onSurfaceTertiary, fontWeight: "900", fontSize: 13, width: 32 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.color.brand, alignItems: "center", justifyContent: "center" },
  avatarTxt: { color: "#fff", fontWeight: "900" },
  name: { color: theme.color.onSurface, fontSize: 14, fontWeight: "800" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  meta: { color: theme.color.onSurfaceTertiary, fontSize: 11 },
  xp: { color: theme.color.brand, fontWeight: "900", fontSize: 16 },
  xpLbl: { color: theme.color.onSurfaceTertiary, fontSize: 9, letterSpacing: 0.7 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: 40, gap: 8 },
  emptyIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: theme.color.brandTertiary, alignItems: "center", justifyContent: "center" },
  emptyTitle: { color: theme.color.onSurface, fontSize: 17, fontWeight: "800", marginTop: 6 },
  emptySub: { color: theme.color.onSurfaceTertiary, fontSize: 13, textAlign: "center" },
});
