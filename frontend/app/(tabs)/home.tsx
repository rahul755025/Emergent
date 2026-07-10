import React, { useCallback, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, Pressable, RefreshControl, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter, useFocusEffect } from "expo-router";
import Animated, { FadeInDown, FadeIn } from "react-native-reanimated";
import { theme, CATEGORY_META, REACTIONS } from "@/src/theme";
import { useAuth } from "@/src/context/AuthContext";
import { api } from "@/src/api/client";
import { ProgressRing } from "@/src/components/ProgressRing";
import { HabitCheck, StreakFlame } from "@/src/components/HabitCheck";
import { Heatmap } from "@/src/components/Heatmap";
import { Confetti } from "@/src/components/Confetti";

export default function Home() {
  const { user, refresh } = useAuth();
  const router = useRouter();
  const [habitsToday, setHabitsToday] = useState<any>({ habits: [], total: 0, done: 0, pct: 0 });
  const [activity, setActivity] = useState<any[]>([]);
  const [heatmap, setHeatmap] = useState<any[]>([]);
  const [leaders, setLeaders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const [ht, af, hm, lb] = await Promise.all([
        api.get("/habits/today"),
        api.get("/activity/feed?limit=8"),
        api.get("/habits/heatmap?days=28"),
        api.get("/leaderboard?scope=global"),
      ]);
      setHabitsToday(ht);
      setActivity(af);
      setHeatmap(hm);
      setLeaders(lb.slice(0, 3));
    } catch (e) { console.log("home load", e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggleHabit = async (h: any) => {
    // optimistic
    const wasDone = h.done_today;
    setHabitsToday((s: any) => {
      const habits = s.habits.map((x: any) => x.habit_id === h.habit_id ? { ...x, done_today: !wasDone } : x);
      const done = habits.filter((x: any) => x.done_today).length;
      return { ...s, habits, done, pct: habits.length ? (done / habits.length * 100) : 0 };
    });
    try {
      if (!wasDone) {
        await api.post(`/habits/${h.habit_id}/complete`);
        setConfettiKey(k => k + 1);
      } else {
        await api.post(`/habits/${h.habit_id}/uncomplete`);
      }
      refresh();
      load();
    } catch (e) { load(); }
  };

  const react = async (aid: string, emoji: string) => {
    try {
      await api.post(`/activity/${aid}/react`, { emoji });
      setActivity(a => a.map(x => x.activity_id === aid ? { ...x, reactions: { ...(x.reactions || {}), [emoji]: (x.reactions?.[emoji] || 0) + 1 } } : x));
    } catch {}
  };

  if (loading) {
    return <SafeAreaView style={styles.root}><View style={styles.center}><ActivityIndicator color={theme.color.brand} size="large" /></View></SafeAreaView>;
  }

  const greeting = getGreeting();
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="home-screen">
      {/* Sticky top nav */}
      <View style={styles.topNav}>
        <View style={styles.brand}>
          <View style={styles.logo}><Ionicons name="flash" size={16} color="#fff" /></View>
          <Text style={styles.brandTxt}>MOMENTUM</Text>
        </View>
        <View style={styles.topRight}>
          <Pressable testID="home-notif-btn" onPress={() => router.push("/notifications")} style={styles.streakPill}>
            <Ionicons name="notifications-outline" size={16} color={theme.color.onSurface} />
          </Pressable>
          <View style={styles.streakPill} testID="home-streak-pill">
            <Ionicons name="flame" size={14} color={theme.color.brand} />
            <Text style={styles.streakTxt}>{user?.streak ?? 0}</Text>
          </View>
          <Pressable testID="home-avatar" onPress={() => router.push("/(tabs)/profile")} style={styles.avatar}>
            <Text style={styles.avatarTxt}>{(user?.name || "?")[0]?.toUpperCase()}</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={theme.color.brand} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <Animated.View entering={FadeInDown.duration(400)} style={styles.hero}>
          <LinearGradient
            colors={[theme.color.brandGradientA + "22", theme.color.brandGradientB + "11", "transparent"]}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={styles.heroGrad}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.greetSmall}>{greeting},</Text>
              <Text style={styles.greetName} testID="home-greeting">{user?.name?.split(" ")[0] || "Friend"}</Text>
              <Text style={styles.greetDate}>{today}</Text>
              <View style={styles.miniStats}>
                <View style={styles.miniStat}><Text style={styles.miniVal}>{user?.xp ?? 0}</Text><Text style={styles.miniLbl}>XP</Text></View>
                <View style={styles.miniDot} />
                <View style={styles.miniStat}><Text style={styles.miniVal}>Lv {user?.level ?? 1}</Text><Text style={styles.miniLbl}>LEVEL</Text></View>
                <View style={styles.miniDot} />
                <View style={styles.miniStat}><Text style={styles.miniVal}>❄️ {user?.freeze_tokens ?? 0}</Text><Text style={styles.miniLbl}>FREEZES</Text></View>
              </View>
            </View>
            <ProgressRing
              size={110} stroke={12}
              progress={(habitsToday.pct || 0) / 100}
              color={theme.color.brand}
              bgColor={theme.color.surfaceTertiary}
              value={`${Math.round(habitsToday.pct || 0)}%`}
              label="TODAY"
            />
          </LinearGradient>
        </Animated.View>

        {/* Today's Habits */}
        <Section title="TODAY'S HABITS" action={
          <Pressable testID="home-add-habit" onPress={() => router.push("/(tabs)/habits?new=1")}>
            <View style={styles.addPill}><Ionicons name="add" size={14} color="#fff" /><Text style={styles.addPillTxt}>ADD</Text></View>
          </Pressable>
        }>
          {habitsToday.habits.length === 0 ? (
            <EmptyState
              icon="checkmark-circle-outline"
              title="No habits yet"
              subtitle="Build momentum with your first habit"
              cta="Create Habit"
              onCta={() => router.push("/(tabs)/habits?new=1")}
            />
          ) : (
            <View style={{ gap: 10 }}>
              {habitsToday.habits.slice(0, 5).map((h: any, idx: number) => {
                const meta = CATEGORY_META[h.category] || CATEGORY_META.general;
                return (
                  <Animated.View key={h.habit_id} entering={FadeInDown.delay(idx * 60).duration(380)}>
                    <Pressable
                      testID={`home-habit-${h.habit_id}`}
                      onPress={() => router.push(`/(tabs)/habits`)}
                      style={[styles.habitCard, h.done_today && styles.habitCardDone]}
                    >
                      <View style={[styles.habitIcon, { backgroundColor: (h.color || meta.color) + "22" }]}>
                        <Ionicons name={(h.icon as any) || meta.icon} size={20} color={h.color || meta.color} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.habitName, h.done_today && styles.habitNameDone]}>{h.name}</Text>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 3 }}>
                          <StreakFlame count={h.streak || 0} />
                          <Text style={styles.habitMeta}>{meta.label}</Text>
                        </View>
                      </View>
                      <HabitCheck
                        testID={`home-habit-check-${h.habit_id}`}
                        done={!!h.done_today}
                        color={h.color || meta.color}
                        onToggle={() => toggleHabit(h)}
                        size={40}
                      />
                    </Pressable>
                  </Animated.View>
                );
              })}
              {habitsToday.habits.length > 5 && (
                <Pressable testID="home-see-all-habits" onPress={() => router.push("/(tabs)/habits")} style={styles.seeAll}>
                  <Text style={styles.seeAllTxt}>See all {habitsToday.habits.length} habits →</Text>
                </Pressable>
              )}
            </View>
          )}
        </Section>

        {/* Activity Feed */}
        <Section title="FRIENDS ACTIVITY">
          {activity.length === 0 ? (
            <EmptyState
              icon="people-outline"
              title="No activity yet"
              subtitle="Join a group to see friends' wins"
              cta="Find Groups"
              onCta={() => router.push("/(tabs)/groups")}
              compact
            />
          ) : (
            <View style={{ gap: 10 }}>
              {activity.slice(0, 5).map((a, idx) => (
                <Animated.View key={a.activity_id} entering={FadeIn.delay(idx * 40).duration(300)} style={styles.activityCard}>
                  <View style={styles.activityHead}>
                    <View style={[styles.avatar, styles.avatarSm]}>
                      <Text style={styles.avatarTxt}>{(a.user_name || "?")[0]?.toUpperCase()}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.activityName}>{a.user_name || "Someone"}</Text>
                      <Text style={styles.activityTime}>{timeAgo(a.created_at)}</Text>
                    </View>
                  </View>
                  <View style={styles.activityBody}>
                    {a.type === "habit_complete" ? (
                      <View style={styles.activityRow}>
                        <View style={[styles.habitIcon, { backgroundColor: (a.meta?.habit_color || theme.color.brand) + "22", width: 28, height: 28 }]}>
                          <Ionicons name={(a.meta?.habit_icon as any) || "star"} size={14} color={a.meta?.habit_color || theme.color.brand} />
                        </View>
                        <Text style={styles.activityTxt}>
                          Completed <Text style={styles.activityBold}>{a.meta?.habit_name || "a habit"}</Text>
                          {a.meta?.streak > 1 ? ` · 🔥 ${a.meta.streak} day streak` : ""}
                        </Text>
                      </View>
                    ) : (
                      <Text style={styles.activityTxt}>Finished a task: <Text style={styles.activityBold}>{a.meta?.task_title || "task"}</Text> · +{a.meta?.xp || 0} XP</Text>
                    )}
                  </View>
                  <View style={styles.activityReactions}>
                    {REACTIONS.map(em => {
                      const cnt = a.reactions?.[em] || 0;
                      return (
                        <Pressable
                          key={em}
                          testID={`react-${a.activity_id}-${em}`}
                          onPress={() => react(a.activity_id, em)}
                          style={[styles.reactPill, cnt > 0 && styles.reactPillActive]}
                        >
                          <Text style={styles.reactEm}>{em}</Text>
                          {cnt > 0 && <Text style={styles.reactCnt}>{cnt}</Text>}
                        </Pressable>
                      );
                    })}
                  </View>
                </Animated.View>
              ))}
            </View>
          )}
        </Section>

        {/* Weekly progress heatmap */}
        <Section title="LAST 28 DAYS">
          <View style={{ alignItems: "center" }}>
            <Heatmap data={heatmap} />
          </View>
        </Section>

        {/* Leaderboard preview */}
        <Section title="TOP THIS WEEK" action={
          <Pressable testID="home-leaderboard-see" onPress={() => router.push("/(tabs)/leaderboard")}>
            <Text style={styles.linkTxt}>See all →</Text>
          </Pressable>
        }>
          {leaders.length === 0 ? (
            <EmptyState icon="trophy-outline" title="Be the first" subtitle="Complete habits to climb the ranks" compact />
          ) : (
            <View style={{ gap: 8 }}>
              {leaders.map((l, i) => (
                <View key={l.user_id} style={[styles.leaderRow, l.is_me && styles.leaderRowMe]}>
                  <View style={[styles.rankMedal, i === 0 && { backgroundColor: "#F59E0B" }, i === 1 && { backgroundColor: "#8A8A96" }, i === 2 && { backgroundColor: "#B45309" }]}>
                    <Text style={styles.rankTxt}>{i + 1}</Text>
                  </View>
                  <View style={[styles.avatar, styles.avatarSm]}>
                    <Text style={styles.avatarTxt}>{(l.name || "?")[0]?.toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.leaderName}>{l.name}{l.is_me ? " (You)" : ""}</Text>
                    <Text style={styles.leaderMeta}>Lv {l.level} · {l.streak}d streak</Text>
                  </View>
                  <Text style={styles.leaderXp}>{l.xp} XP</Text>
                </View>
              ))}
            </View>
          )}
        </Section>

        <View style={{ height: 20 }} />
      </ScrollView>
      <Confetti trigger={confettiKey} />
    </SafeAreaView>
  );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
}

function EmptyState({ icon, title, subtitle, cta, onCta, compact }: { icon: any; title: string; subtitle: string; cta?: string; onCta?: () => void; compact?: boolean }) {
  return (
    <View style={[styles.empty, compact && { paddingVertical: 20 }]}>
      <View style={styles.emptyIcon}><Ionicons name={icon} size={compact ? 24 : 34} color={theme.color.brand} /></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptySub}>{subtitle}</Text>
      {cta && onCta && (
        <Pressable testID="empty-cta" onPress={onCta} style={styles.emptyBtn}>
          <Text style={styles.emptyBtnTxt}>{cta}</Text>
        </Pressable>
      )}
    </View>
  );
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function timeAgo(iso: string) {
  if (!iso) return "";
  const d = new Date(iso);
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { paddingBottom: 32 },
  topNav: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md,
    borderBottomWidth: 1, borderBottomColor: theme.color.border, backgroundColor: theme.color.surface,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  logo: { width: 28, height: 28, borderRadius: 8, backgroundColor: theme.color.brand, alignItems: "center", justifyContent: "center" },
  brandTxt: { color: theme.color.onSurface, fontSize: 15, fontWeight: "900", letterSpacing: 2 },
  topRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  streakPill: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: theme.radius.pill,
    backgroundColor: theme.color.surfaceSecondary, borderWidth: 1, borderColor: theme.color.border,
  },
  streakTxt: { color: theme.color.brand, fontWeight: "800", fontSize: 12 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.color.brand, alignItems: "center", justifyContent: "center" },
  avatarSm: { width: 32, height: 32, borderRadius: 16 },
  avatarTxt: { color: "#fff", fontWeight: "900" },
  hero: { paddingHorizontal: theme.spacing.lg, marginTop: theme.spacing.md },
  heroGrad: {
    flexDirection: "row", alignItems: "center", gap: 12,
    padding: theme.spacing.lg, borderRadius: theme.radius.xl,
    borderWidth: 1, borderColor: theme.color.border,
    backgroundColor: theme.color.surfaceSecondary,
  },
  greetSmall: { color: theme.color.onSurfaceTertiary, fontSize: 12, letterSpacing: 0.5 },
  greetName: { color: theme.color.onSurface, fontSize: 26, fontWeight: "900", marginTop: 2 },
  greetDate: { color: theme.color.onSurfaceSecondary, fontSize: 12, marginTop: 2 },
  miniStats: { flexDirection: "row", alignItems: "center", marginTop: 14, gap: 10 },
  miniStat: { alignItems: "flex-start" },
  miniVal: { color: theme.color.onSurface, fontSize: 13, fontWeight: "800" },
  miniLbl: { color: theme.color.onSurfaceTertiary, fontSize: 9, letterSpacing: 0.7 },
  miniDot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: theme.color.borderStrong },
  section: { paddingHorizontal: theme.spacing.lg, marginTop: theme.spacing.xl },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: theme.spacing.md },
  sectionTitle: { color: theme.color.onSurface, fontSize: 12, fontWeight: "800", letterSpacing: 1.5 },
  addPill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: theme.color.brand, paddingHorizontal: 10, paddingVertical: 6, borderRadius: theme.radius.pill },
  addPillTxt: { color: "#fff", fontWeight: "800", fontSize: 10, letterSpacing: 0.7 },
  linkTxt: { color: theme.color.brand, fontWeight: "700", fontSize: 12 },
  habitCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    padding: theme.spacing.md, backgroundColor: theme.color.surfaceSecondary,
    borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.color.border,
  },
  habitCardDone: { opacity: 0.7 },
  habitIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  habitName: { color: theme.color.onSurface, fontSize: 15, fontWeight: "700" },
  habitNameDone: { textDecorationLine: "line-through", color: theme.color.onSurfaceTertiary },
  habitMeta: { color: theme.color.onSurfaceTertiary, fontSize: 11 },
  seeAll: { alignItems: "center", paddingVertical: 10 },
  seeAllTxt: { color: theme.color.onSurfaceTertiary, fontSize: 12 },
  empty: { alignItems: "center", paddingVertical: 32, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.color.border, gap: 6 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: theme.color.brandTertiary, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  emptyTitle: { color: theme.color.onSurface, fontSize: 15, fontWeight: "800" },
  emptySub: { color: theme.color.onSurfaceTertiary, fontSize: 12, textAlign: "center", paddingHorizontal: 20 },
  emptyBtn: { marginTop: 10, backgroundColor: theme.color.brand, paddingHorizontal: 16, paddingVertical: 10, borderRadius: theme.radius.pill },
  emptyBtnTxt: { color: "#fff", fontWeight: "800", fontSize: 12, letterSpacing: 0.5 },
  activityCard: { backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.md, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.color.border },
  activityHead: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  activityName: { color: theme.color.onSurface, fontSize: 13, fontWeight: "800" },
  activityTime: { color: theme.color.onSurfaceTertiary, fontSize: 10 },
  activityBody: { paddingLeft: 42 },
  activityRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  activityTxt: { color: theme.color.onSurfaceSecondary, fontSize: 13, flex: 1 },
  activityBold: { color: theme.color.onSurface, fontWeight: "800" },
  activityReactions: { flexDirection: "row", gap: 6, marginTop: 10, paddingLeft: 42, flexWrap: "wrap" },
  reactPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: theme.radius.pill, backgroundColor: theme.color.surfaceTertiary, borderWidth: 1, borderColor: theme.color.border },
  reactPillActive: { backgroundColor: theme.color.brandTertiary, borderColor: theme.color.brand },
  reactEm: { fontSize: 12 },
  reactCnt: { color: theme.color.brand, fontSize: 11, fontWeight: "800" },
  leaderRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border },
  leaderRowMe: { borderColor: theme.color.brand, backgroundColor: theme.color.brandTertiary + "40" },
  rankMedal: { width: 24, height: 24, borderRadius: 12, backgroundColor: theme.color.surfaceTertiary, alignItems: "center", justifyContent: "center" },
  rankTxt: { color: "#fff", fontWeight: "900", fontSize: 12 },
  leaderName: { color: theme.color.onSurface, fontSize: 13, fontWeight: "700" },
  leaderMeta: { color: theme.color.onSurfaceTertiary, fontSize: 10 },
  leaderXp: { color: theme.color.brand, fontWeight: "800", fontSize: 13 },
});
