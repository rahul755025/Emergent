import React, { useCallback, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, Pressable, RefreshControl, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter, useFocusEffect } from "expo-router";
import Animated, { FadeInDown, FadeIn } from "react-native-reanimated";
import { theme, CATEGORY_META, REACTIONS, priorityColor } from "@/src/theme";
import { useAuth } from "@/src/context/AuthContext";
import { api } from "@/src/api/client";
import { ScoreRing } from "@/src/components/ScoreRing";
import { ProgressRing } from "@/src/components/ProgressRing";
import { HabitCheck, StreakFlame } from "@/src/components/HabitCheck";
import { Heatmap } from "@/src/components/Heatmap";
import { Confetti } from "@/src/components/Confetti";
import { AIAssistant } from "@/src/components/AIAssistant";
import { BarChart } from "@/src/components/BarChart";

const STEPS_GOAL = 10000;
const CAL_GOAL = 500;

export default function Home() {
  const { user, refresh } = useAuth();
  const router = useRouter();
  const [score, setScore] = useState<any>(null);
  const [planner, setPlanner] = useState<any>({ top_tasks: [], top_habits: [], focus_suggestion: "" });
  const [tips, setTips] = useState<any[]>([]);
  const [fitness, setFitness] = useState<any>({ steps: 0, calories: 0 });
  const [activity, setActivity] = useState<any[]>([]);
  const [habitsToday, setHabitsToday] = useState<any>({ habits: [], done: 0, total: 0 });
  const [heatmap, setHeatmap] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const [sc, pl, tp, fn, ac, ht, hm, an, sm] = await Promise.all([
        api.get("/productivity/score"),
        api.get("/ai/planner"),
        api.get("/ai/recommendations"),
        api.get("/fitness/today"),
        api.get("/activity/feed?limit=6"),
        api.get("/habits/today"),
        api.get("/habits/heatmap?days=28"),
        api.get("/analytics/summary"),
        api.get("/tasks/smart/today"),
      ]);
      setScore(sc); setPlanner(pl); setTips(tp); setFitness(fn); setActivity(ac);
      setHabitsToday(ht); setHeatmap(hm); setAnalytics(an); setTasks(sm);
    } catch (e) { console.log("home load", e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const toggleHabit = async (h: any) => {
    const wasDone = h.done_today;
    setHabitsToday((s: any) => {
      const habits = s.habits.map((x: any) => x.habit_id === h.habit_id ? { ...x, done_today: !wasDone } : x);
      return { ...s, habits, done: habits.filter((x: any) => x.done_today).length };
    });
    try {
      if (!wasDone) { await api.post(`/habits/${h.habit_id}/complete`); setConfettiKey(k => k + 1); }
      else { await api.post(`/habits/${h.habit_id}/uncomplete`); }
      refresh(); load();
    } catch { load(); }
  };

  const toggleTask = async (t: any) => {
    const next = t.status === "done" ? "todo" : "done";
    setTasks(list => list.map(x => x.task_id === t.task_id ? { ...x, status: next } : x));
    try { await api.put(`/tasks/${t.task_id}`, { status: next }); if (next === "done") setConfettiKey(k => k + 1); refresh(); load(); }
    catch { load(); }
  };

  const react = async (aid: string, emoji: string) => {
    setActivity(a => a.map(x => x.activity_id === aid ? { ...x, reactions: { ...(x.reactions || {}), [emoji]: (x.reactions?.[emoji] || 0) + 1 } } : x));
    try { await api.post(`/activity/${aid}/react`, { emoji }); } catch {}
  };

  if (loading) {
    return <SafeAreaView style={styles.root}><View style={styles.center}><ActivityIndicator color={theme.color.brand} size="large" /></View></SafeAreaView>;
  }

  const greeting = getGreeting();
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const scoreBand = score?.band || "warming";
  const scoreColor = scoreBand === "excellent" ? theme.color.brandCyan : scoreBand === "strong" ? theme.color.brand : scoreBand === "steady" ? "#F59E0B" : theme.color.onSurfaceTertiary;

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="home-screen">
      {/* Sticky top nav */}
      <View style={styles.topNav}>
        <View style={styles.brand}>
          <View style={styles.logo}>
            <LinearGradient colors={[theme.color.brand, theme.color.brandCyan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <Ionicons name="flash" size={16} color="#fff" />
          </View>
          <Text style={styles.brandTxt}>MOMENTUM</Text>
        </View>
        <View style={styles.topRight}>
          <Pressable testID="home-notif-btn" onPress={() => router.push("/notifications")} style={styles.iconPill}>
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
        {/* 1. Personalized Greeting */}
        <Animated.View entering={FadeInDown.duration(400)} style={styles.greetBox}>
          <Text style={styles.greetSmall}>{greeting},</Text>
          <Text style={styles.greetName} testID="home-greeting">{user?.name?.split(" ")[0] || "Friend"}</Text>
          <Text style={styles.greetDate}>{today}</Text>
        </Animated.View>

        {/* 2. Productivity Score */}
        <Animated.View entering={FadeInDown.duration(500).delay(80)}>
          <LinearGradient colors={["rgba(59,130,246,0.15)", "rgba(6,182,212,0.05)", "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.scoreCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionLabel}>PRODUCTIVITY SCORE</Text>
              <Text style={[styles.scoreBig, { color: scoreColor }]} testID="home-productivity-score">{score?.score ?? 0}</Text>
              <Text style={styles.scoreBand}>{(scoreBand || "").toUpperCase()}</Text>
              <View style={{ marginTop: 10 }}>
                <BarChart data={(score?.trend || []).map((t: any) => ({ label: t.label, value: t.score }))} color={theme.color.brand} maxHeight={54} />
              </View>
            </View>
            <ScoreRing size={110} stroke={12} progress={(score?.score || 0) / 100} colorFrom={theme.color.brand} colorTo={theme.color.brandCyan}>
              <Text style={styles.ringValue}>{score?.score ?? 0}</Text>
              <Text style={styles.ringLbl}>OF 100</Text>
            </ScoreRing>
          </LinearGradient>
        </Animated.View>

        {/* 3. AI Daily Planner */}
        <Section title="AI DAILY PLANNER" icon="sparkles" iconColor={theme.color.aiViolet}>
          <LinearGradient colors={[theme.color.aiViolet + "22", theme.color.brand + "11", "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.aiCard}>
            <View style={styles.aiRow}>
              <Ionicons name="compass" size={16} color={theme.color.aiViolet2} />
              <Text style={styles.aiTxt} testID="home-ai-focus">{planner.focus_suggestion || "Focus on your top task first."}</Text>
            </View>
            {planner.top_tasks?.length > 0 && (
              <View style={{ marginTop: 12 }}>
                <Text style={styles.plannerLbl}>TOP TASKS</Text>
                {planner.top_tasks.slice(0, 2).map((t: any) => (
                  <Pressable key={t.task_id} testID={`planner-task-${t.task_id}`} onPress={() => router.push(`/task/${t.task_id}`)} style={styles.plannerItem}>
                    <View style={[styles.plannerDot, { backgroundColor: priorityColor[t.priority] }]} />
                    <Text style={styles.plannerTxt} numberOfLines={1}>{t.title}</Text>
                    <Text style={[styles.plannerPrio, { color: priorityColor[t.priority] }]}>{t.priority?.toUpperCase()}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {planner.top_habits?.length > 0 && (
              <View style={{ marginTop: 8 }}>
                <Text style={styles.plannerLbl}>AT-RISK HABITS</Text>
                {planner.top_habits.slice(0, 2).map((h: any) => (
                  <View key={h.habit_id} style={styles.plannerItem}>
                    <View style={[styles.plannerDot, { backgroundColor: h.color || theme.color.brand }]} />
                    <Text style={styles.plannerTxt} numberOfLines={1}>{h.name}</Text>
                    <StreakFlame count={h.streak || 0} size={11} />
                  </View>
                ))}
              </View>
            )}
          </LinearGradient>
        </Section>

        {/* 4. Today's Tasks */}
        <Section title="TODAY'S TASKS" action={
          <Pressable testID="home-tasks-see" onPress={() => router.push("/(tabs)/tasks")}>
            <Text style={styles.linkTxt}>All →</Text>
          </Pressable>
        }>
          {tasks.length === 0 ? (
            <EmptyState icon="checkbox-outline" title="No tasks queued" subtitle="Add one to see it here" cta="Add Task" onCta={() => router.push("/(tabs)/tasks?new=1")} compact />
          ) : (
            <View style={{ gap: 8 }}>
              {tasks.slice(0, 3).map((t: any, i: number) => (
                <Animated.View key={t.task_id} entering={FadeInDown.delay(i * 50).duration(300)}>
                  <Pressable testID={`home-task-${t.task_id}`} onPress={() => router.push(`/task/${t.task_id}`)} style={styles.taskCard}>
                    <Pressable testID={`home-task-toggle-${t.task_id}`} onPress={() => toggleTask(t)} hitSlop={8}
                      style={[styles.taskCheck, t.status === "done" && { backgroundColor: theme.color.brand, borderColor: theme.color.brand }]}>
                      {t.status === "done" && <Ionicons name="checkmark" size={12} color="#fff" />}
                    </Pressable>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.taskTitle, t.status === "done" && styles.taskDone]} numberOfLines={1}>{t.title}</Text>
                      <View style={styles.taskMeta}>
                        <View style={[styles.taskChip, { borderColor: priorityColor[t.priority] }]}>
                          <Text style={[styles.taskChipTxt, { color: priorityColor[t.priority] }]}>{t.priority?.toUpperCase()}</Text>
                        </View>
                        {t.due_date && <Text style={styles.taskDue}>{t.due_date}</Text>}
                      </View>
                    </View>
                  </Pressable>
                </Animated.View>
              ))}
            </View>
          )}
        </Section>

        {/* 5. AI Recommendations */}
        <Section title="AI RECOMMENDATIONS" icon="bulb" iconColor={theme.color.aiViolet2}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {tips.map((tip, i) => (
              <Animated.View key={i} entering={FadeIn.delay(i * 60).duration(300)} style={styles.recCard}>
                <View style={styles.recIcon}><Ionicons name={tip.icon} size={16} color={theme.color.brandCyan} /></View>
                <Text style={styles.recTitle} numberOfLines={2}>{tip.title}</Text>
                <Text style={styles.recBody} numberOfLines={3}>{tip.body}</Text>
              </Animated.View>
            ))}
          </ScrollView>
        </Section>

        {/* 6. Fitness Overview (Emerald sub-theme) */}
        <Section title="FITNESS TODAY" action={
          <Pressable testID="home-fitness-see" onPress={() => router.push("/(tabs)/fitness")}>
            <Text style={[styles.linkTxt, { color: theme.color.emeraldMint }]}>Open →</Text>
          </Pressable>
        }>
          <LinearGradient colors={[theme.color.emeraldMid + "33", theme.color.emeraldDeep + "88", "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fitCard}>
            <View style={styles.fitRingsRow}>
              <View style={styles.fitRingCol}>
                <ProgressRing size={78} stroke={9} progress={(fitness.steps || 0) / STEPS_GOAL} color={theme.color.emeraldMint} bgColor={theme.color.surfaceTertiary} value={String(fitness.steps || 0)} label="STEPS" />
              </View>
              <View style={styles.fitRingCol}>
                <ProgressRing size={78} stroke={9} progress={(fitness.calories || 0) / CAL_GOAL} color={theme.color.emeraldTeal} bgColor={theme.color.surfaceTertiary} value={String(Math.round(fitness.calories || 0))} label="KCAL" />
              </View>
              <View style={styles.fitRingCol}>
                <ProgressRing size={78} stroke={9} progress={Math.min((fitness.active_minutes || 0) / 30, 1)} color={theme.color.brandCyan} bgColor={theme.color.surfaceTertiary} value={String(fitness.active_minutes || 0)} label="MIN" />
              </View>
            </View>
          </LinearGradient>
        </Section>

        {/* 7. Team Activity Feed */}
        <Section title="TEAM ACTIVITY">
          {activity.length === 0 ? (
            <EmptyState icon="people-outline" title="Quiet in here" subtitle="Join a group to see friends' wins" cta="Find Groups" onCta={() => router.push("/(tabs)/groups")} compact />
          ) : (
            <View style={{ gap: 8 }}>
              {activity.slice(0, 3).map((a: any, i: number) => (
                <Animated.View key={a.activity_id} entering={FadeIn.delay(i * 40).duration(280)} style={styles.actCard}>
                  <View style={styles.actHead}>
                    <View style={styles.avatarSm}><Text style={styles.avatarTxt}>{(a.user_name || "?")[0]?.toUpperCase()}</Text></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.actName}>{a.user_name}</Text>
                      <Text style={styles.actTime}>{timeAgo(a.created_at)}</Text>
                    </View>
                  </View>
                  <Text style={styles.actBody}>
                    {a.type === "habit_complete"
                      ? <>Completed <Text style={styles.actBold}>{a.meta?.habit_name || "a habit"}</Text>{a.meta?.streak > 1 ? ` · 🔥 ${a.meta.streak}d` : ""}</>
                      : <>Finished task: <Text style={styles.actBold}>{a.meta?.task_title || "task"}</Text> · +{a.meta?.xp || 0} XP</>}
                  </Text>
                  <View style={styles.actRx}>
                    {REACTIONS.map(em => {
                      const cnt = a.reactions?.[em] || 0;
                      return (
                        <Pressable key={em} testID={`react-${a.activity_id}-${em}`} onPress={() => react(a.activity_id, em)}
                          style={[styles.rxPill, cnt > 0 && styles.rxPillActive]}>
                          <Text style={styles.rxEm}>{em}</Text>
                          {cnt > 0 && <Text style={styles.rxCnt}>{cnt}</Text>}
                        </Pressable>
                      );
                    })}
                  </View>
                </Animated.View>
              ))}
            </View>
          )}
        </Section>

        {/* 8. Habit Tracking */}
        <Section title="HABITS TODAY" action={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Text style={styles.doneMeta}>{habitsToday.done}/{habitsToday.total}</Text>
            <Pressable testID="home-habits-add" onPress={() => router.push("/(tabs)/habits?new=1")}>
              <View style={styles.addPill}><Ionicons name="add" size={12} color="#fff" /><Text style={styles.addPillTxt}>ADD</Text></View>
            </Pressable>
          </View>
        }>
          {habitsToday.habits.length === 0 ? (
            <EmptyState icon="checkmark-circle-outline" title="No habits yet" subtitle="Small habits, big momentum" cta="Add Habit" onCta={() => router.push("/(tabs)/habits?new=1")} compact />
          ) : (
            <View style={{ gap: 8 }}>
              {habitsToday.habits.slice(0, 4).map((h: any, i: number) => {
                const meta = CATEGORY_META[h.category] || CATEGORY_META.general;
                return (
                  <Animated.View key={h.habit_id} entering={FadeInDown.delay(i * 40).duration(280)}>
                    <View style={[styles.habitCard, h.done_today && { opacity: 0.7 }]}>
                      <View style={[styles.habitIcon, { backgroundColor: (h.color || meta.color) + "22" }]}>
                        <Ionicons name={(h.icon as any) || meta.icon} size={18} color={h.color || meta.color} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.habitName, h.done_today && styles.taskDone]} numberOfLines={1}>{h.name}</Text>
                        <View style={{ flexDirection: "row", gap: 8, marginTop: 3 }}>
                          <StreakFlame count={h.streak || 0} size={11} />
                          <Text style={styles.habitMetaTxt}>{meta.label}</Text>
                        </View>
                      </View>
                      <HabitCheck testID={`home-habit-check-${h.habit_id}`} done={!!h.done_today} color={h.color || meta.color} onToggle={() => toggleHabit(h)} size={36} />
                    </View>
                  </Animated.View>
                );
              })}
            </View>
          )}
        </Section>

        {/* 9. Productivity Analytics */}
        <Section title="LAST 28 DAYS" action={
          <Pressable testID="home-analytics-see" onPress={() => router.push("/(tabs)/analytics")}>
            <Text style={styles.linkTxt}>Details →</Text>
          </Pressable>
        }>
          <View style={styles.analyticsCard}>
            <View style={{ alignItems: "center" }}>
              <Heatmap data={heatmap} />
            </View>
            {analytics && (
              <View style={styles.anStats}>
                <View style={styles.anStat}><Text style={styles.anVal}>{analytics.done ?? 0}</Text><Text style={styles.anLbl}>TASKS DONE</Text></View>
                <View style={styles.anDivider} />
                <View style={styles.anStat}><Text style={styles.anVal}>{analytics.completion_rate ?? 0}%</Text><Text style={styles.anLbl}>COMPLETION</Text></View>
                <View style={styles.anDivider} />
                <View style={styles.anStat}><Text style={styles.anVal}>{user?.xp ?? 0}</Text><Text style={styles.anLbl}>TOTAL XP</Text></View>
              </View>
            )}
          </View>
        </Section>

        {/* 10. Upcoming Events (from tasks with due dates) */}
        <Section title="UPCOMING">
          {(planner.top_tasks || []).filter((t: any) => t.due_date).slice(0, 3).length === 0 ? (
            <EmptyState icon="calendar-outline" title="Clear schedule" subtitle="No upcoming due dates" compact />
          ) : (
            <View style={{ gap: 8 }}>
              {planner.top_tasks.filter((t: any) => t.due_date).slice(0, 3).map((t: any, i: number) => (
                <Animated.View key={t.task_id} entering={FadeInDown.delay(i * 40).duration(280)}>
                  <Pressable testID={`upcoming-${t.task_id}`} onPress={() => router.push(`/task/${t.task_id}`)} style={styles.upCard}>
                    <View style={styles.upDate}>
                      <Text style={styles.upDay}>{new Date(t.due_date).getDate()}</Text>
                      <Text style={styles.upMon}>{new Date(t.due_date).toLocaleDateString(undefined, { month: "short" }).toUpperCase()}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.taskTitle} numberOfLines={1}>{t.title}</Text>
                      <Text style={styles.taskMetaTxt}>{t.priority?.toUpperCase()}{t.recurring ? ` · ↻ ${t.recurring}` : ""}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={theme.color.onSurfaceTertiary} />
                  </Pressable>
                </Animated.View>
              ))}
            </View>
          )}
        </Section>

        <View style={{ height: 100 }} />
      </ScrollView>

      <Confetti trigger={confettiKey} />
      <AIAssistant />
    </SafeAreaView>
  );
}

function Section({ title, action, icon, iconColor, children }: { title: string; action?: React.ReactNode; icon?: any; iconColor?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {icon && <Ionicons name={icon} size={13} color={iconColor || theme.color.brand} />}
          <Text style={styles.sectionTitle}>{title}</Text>
        </View>
        {action}
      </View>
      {children}
    </View>
  );
}

function EmptyState({ icon, title, subtitle, cta, onCta, compact }: { icon: any; title: string; subtitle: string; cta?: string; onCta?: () => void; compact?: boolean }) {
  return (
    <View style={[styles.empty, compact && { paddingVertical: 24 }]}>
      <View style={styles.emptyIcon}><Ionicons name={icon} size={compact ? 22 : 30} color={theme.color.brand} /></View>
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
  logo: { width: 28, height: 28, borderRadius: 8, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  brandTxt: { color: theme.color.onSurface, fontSize: 15, fontWeight: "900", letterSpacing: 2 },
  topRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconPill: { width: 34, height: 34, borderRadius: 17, backgroundColor: theme.color.surfaceSecondary, borderWidth: 1, borderColor: theme.color.border, alignItems: "center", justifyContent: "center" },
  streakPill: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 10, height: 34, borderRadius: theme.radius.pill,
    backgroundColor: theme.color.surfaceSecondary, borderWidth: 1, borderColor: theme.color.border,
  },
  streakTxt: { color: theme.color.brand, fontWeight: "800", fontSize: 12 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.color.brand, alignItems: "center", justifyContent: "center" },
  avatarSm: { width: 30, height: 30, borderRadius: 15, backgroundColor: theme.color.brand, alignItems: "center", justifyContent: "center" },
  avatarTxt: { color: "#fff", fontWeight: "900" },

  greetBox: { paddingHorizontal: theme.spacing.lg, marginTop: theme.spacing.md },
  greetSmall: { color: theme.color.onSurfaceTertiary, fontSize: 12, letterSpacing: 0.5 },
  greetName: { color: theme.color.onSurface, fontSize: 28, fontWeight: "900", marginTop: 2 },
  greetDate: { color: theme.color.onSurfaceSecondary, fontSize: 12, marginTop: 2 },

  scoreCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    marginHorizontal: theme.spacing.lg, marginTop: theme.spacing.md,
    padding: theme.spacing.lg, borderRadius: theme.radius.xl,
    borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surfaceSecondary,
  },
  sectionLabel: { color: theme.color.onSurfaceTertiary, fontSize: 10, letterSpacing: 1.2, fontWeight: "800" },
  scoreBig: { fontSize: 56, fontWeight: "900", lineHeight: 60, marginTop: 4 },
  scoreBand: { color: theme.color.onSurfaceSecondary, fontSize: 11, letterSpacing: 1, fontWeight: "800", marginTop: -2 },
  ringValue: { color: theme.color.onSurface, fontSize: 24, fontWeight: "900" },
  ringLbl: { color: theme.color.onSurfaceTertiary, fontSize: 9, letterSpacing: 1, marginTop: 2 },

  section: { paddingHorizontal: theme.spacing.lg, marginTop: theme.spacing.xl },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: theme.spacing.md },
  sectionTitle: { color: theme.color.onSurface, fontSize: 11, fontWeight: "800", letterSpacing: 1.5 },
  linkTxt: { color: theme.color.brand, fontWeight: "700", fontSize: 12 },
  doneMeta: { color: theme.color.onSurfaceTertiary, fontSize: 11, fontWeight: "700" },
  addPill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: theme.color.brand, paddingHorizontal: 10, paddingVertical: 5, borderRadius: theme.radius.pill },
  addPillTxt: { color: "#fff", fontWeight: "800", fontSize: 10, letterSpacing: 0.7 },

  aiCard: { padding: theme.spacing.md, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.color.aiViolet + "44", backgroundColor: theme.color.surfaceSecondary },
  aiRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  aiTxt: { color: theme.color.onSurface, fontSize: 13, flex: 1, lineHeight: 18 },
  plannerLbl: { color: theme.color.aiViolet2, fontSize: 9, letterSpacing: 1.2, fontWeight: "800", marginTop: 4, marginBottom: 6 },
  plannerItem: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
  plannerDot: { width: 6, height: 6, borderRadius: 3 },
  plannerTxt: { color: theme.color.onSurface, fontSize: 13, flex: 1 },
  plannerPrio: { fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },

  taskCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: theme.spacing.md, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border },
  taskCheck: { width: 20, height: 20, borderRadius: 5, borderWidth: 2, borderColor: theme.color.borderStrong, alignItems: "center", justifyContent: "center" },
  taskTitle: { color: theme.color.onSurface, fontSize: 14, fontWeight: "700" },
  taskDone: { textDecorationLine: "line-through", color: theme.color.onSurfaceTertiary },
  taskMeta: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  taskMetaTxt: { color: theme.color.onSurfaceTertiary, fontSize: 10, letterSpacing: 0.5 },
  taskChip: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5, borderWidth: 1 },
  taskChipTxt: { fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },
  taskDue: { color: theme.color.onSurfaceTertiary, fontSize: 11 },

  recCard: { width: 200, backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.md, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border, gap: 8 },
  recIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: theme.color.brandTertiary, alignItems: "center", justifyContent: "center" },
  recTitle: { color: theme.color.onSurface, fontSize: 12, fontWeight: "800" },
  recBody: { color: theme.color.onSurfaceTertiary, fontSize: 11, lineHeight: 15 },

  fitCard: { padding: theme.spacing.lg, borderRadius: theme.radius.xl, borderWidth: 1, borderColor: theme.color.emeraldMid + "55" },
  fitRingsRow: { flexDirection: "row", justifyContent: "space-around", alignItems: "center" },
  fitRingCol: { alignItems: "center" },

  actCard: { padding: theme.spacing.md, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border },
  actHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  actName: { color: theme.color.onSurface, fontSize: 13, fontWeight: "800" },
  actTime: { color: theme.color.onSurfaceTertiary, fontSize: 10 },
  actBody: { color: theme.color.onSurfaceSecondary, fontSize: 13, marginTop: 6, paddingLeft: 40 },
  actBold: { color: theme.color.onSurface, fontWeight: "800" },
  actRx: { flexDirection: "row", gap: 6, marginTop: 8, paddingLeft: 40, flexWrap: "wrap" },
  rxPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 7, paddingVertical: 3, borderRadius: theme.radius.pill, backgroundColor: theme.color.surfaceTertiary, borderWidth: 1, borderColor: theme.color.border },
  rxPillActive: { backgroundColor: theme.color.brandTertiary, borderColor: theme.color.brand },
  rxEm: { fontSize: 12 },
  rxCnt: { color: theme.color.brand, fontSize: 10, fontWeight: "800" },

  habitCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: theme.spacing.md, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border },
  habitIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  habitName: { color: theme.color.onSurface, fontSize: 14, fontWeight: "700" },
  habitMetaTxt: { color: theme.color.onSurfaceTertiary, fontSize: 11 },

  analyticsCard: { padding: theme.spacing.md, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.color.border, alignItems: "center" },
  anStats: { flexDirection: "row", justifyContent: "space-around", alignItems: "center", alignSelf: "stretch", marginTop: theme.spacing.md, paddingTop: theme.spacing.md, borderTopWidth: 1, borderTopColor: theme.color.divider },
  anStat: { alignItems: "center", flex: 1 },
  anVal: { color: theme.color.onSurface, fontSize: 18, fontWeight: "900" },
  anLbl: { color: theme.color.onSurfaceTertiary, fontSize: 9, letterSpacing: 0.8, marginTop: 2 },
  anDivider: { width: 1, height: 24, backgroundColor: theme.color.borderStrong },

  upCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: theme.spacing.md, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border },
  upDate: { width: 44, height: 44, borderRadius: 10, backgroundColor: theme.color.brandTertiary, alignItems: "center", justifyContent: "center" },
  upDay: { color: theme.color.onSurface, fontSize: 15, fontWeight: "900" },
  upMon: { color: theme.color.brand, fontSize: 9, letterSpacing: 0.7, fontWeight: "800" },

  empty: { alignItems: "center", paddingVertical: 28, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.color.border, gap: 6 },
  emptyIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: theme.color.brandTertiary, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  emptyTitle: { color: theme.color.onSurface, fontSize: 14, fontWeight: "800" },
  emptySub: { color: theme.color.onSurfaceTertiary, fontSize: 12, textAlign: "center", paddingHorizontal: 20 },
  emptyBtn: { marginTop: 8, backgroundColor: theme.color.brand, paddingHorizontal: 16, paddingVertical: 9, borderRadius: theme.radius.pill },
  emptyBtnTxt: { color: "#fff", fontWeight: "800", fontSize: 12, letterSpacing: 0.5 },
});
