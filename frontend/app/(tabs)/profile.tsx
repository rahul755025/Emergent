import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { theme } from "@/src/theme";
import { useAuth } from "@/src/context/AuthContext";
import { api } from "@/src/api/client";

export default function Profile() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [badges, setBadges] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const b = await api.get("/analytics/badges");
      setBadges(b);
    } catch (e) { console.log(e); }
    finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading || !user) {
    return <SafeAreaView style={styles.root}><View style={styles.center}><ActivityIndicator color={theme.color.brand} size="large" /></View></SafeAreaView>;
  }

  const unlocked = badges.filter(b => b.unlocked).length;
  const xpToNext = 100 - ((user.xp || 0) % 100);
  const levelPct = ((user.xp || 0) % 100) / 100;

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="profile-screen">
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <LinearGradient
          colors={[theme.color.brand + "40", theme.color.brandSecondary + "20", "transparent"]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View style={styles.avatarLg}>
            <Text style={styles.avatarLgTxt}>{(user.name || "?")[0]?.toUpperCase()}</Text>
          </View>
          <Text style={styles.name} testID="profile-name">{user.name}</Text>
          <Text style={styles.email}>{user.email}</Text>
          <View style={styles.levelBox}>
            <View style={styles.levelRow}>
              <Text style={styles.lvlTxt}>LEVEL {user.level ?? 1}</Text>
              <Text style={styles.lvlTxt}>{xpToNext} XP TO NEXT</Text>
            </View>
            <View style={styles.progBg}>
              <View style={[styles.progFill, { width: `${levelPct * 100}%` }]} />
            </View>
          </View>
        </LinearGradient>

        <View style={styles.statGrid}>
          <View style={styles.stat}>
            <Ionicons name="flame" size={20} color={theme.color.brand} />
            <Text style={styles.statVal}>{user.streak ?? 0}</Text>
            <Text style={styles.statLbl}>STREAK</Text>
          </View>
          <View style={styles.stat}>
            <Ionicons name="star" size={20} color={theme.color.warning} />
            <Text style={styles.statVal}>{user.xp ?? 0}</Text>
            <Text style={styles.statLbl}>XP</Text>
          </View>
          <View style={styles.stat}>
            <Ionicons name="snow" size={20} color={theme.color.info} />
            <Text style={styles.statVal}>{(user as any).freeze_tokens ?? 0}</Text>
            <Text style={styles.statLbl}>FREEZES</Text>
          </View>
          <View style={styles.stat}>
            <Ionicons name="trophy" size={20} color={theme.color.success} />
            <Text style={styles.statVal}>{unlocked}</Text>
            <Text style={styles.statLbl}>BADGES</Text>
          </View>
        </View>

        {/* Quick Access */}
        <Text style={styles.sectionTitle}>MORE TOOLS</Text>
        <View style={styles.toolGrid}>
          <ToolCard testID="tool-recap" icon="sparkles" title="Weekly Recap" onPress={() => router.push("/recap")} />
          <ToolCard testID="tool-tasks" icon="checkbox" title="Tasks" onPress={() => router.push("/(tabs)/tasks")} />
          <ToolCard testID="tool-analytics" icon="bar-chart" title="Analytics" onPress={() => router.push("/(tabs)/analytics")} />
          <ToolCard testID="tool-fitness" icon="fitness" title="Fitness" onPress={() => router.push("/(tabs)/fitness")} />
        </View>

        {/* Badges */}
        <Text style={styles.sectionTitle}>BADGES · {unlocked}/{badges.length}</Text>
        <View style={styles.badgeGrid}>
          {badges.map(b => (
            <View key={b.code} style={[styles.badge, !b.unlocked && { opacity: 0.35 }]} testID={`profile-badge-${b.code}`}>
              <View style={[styles.badgeIcon, b.unlocked && { backgroundColor: theme.color.brand }]}>
                <Ionicons name={b.unlocked ? "trophy" : "lock-closed"} size={22} color={b.unlocked ? "#fff" : theme.color.onSurfaceTertiary} />
              </View>
              <Text style={styles.badgeName} numberOfLines={1}>{b.name}</Text>
              <Text style={styles.badgeDesc} numberOfLines={2}>{b.description}</Text>
            </View>
          ))}
        </View>

        <Pressable testID="profile-logout" onPress={logout} style={styles.logoutBtn}>
          <Ionicons name="log-out-outline" size={18} color={theme.color.error} />
          <Text style={styles.logoutTxt}>Log out</Text>
        </Pressable>
        <Text style={styles.foot}>Momentum · v1.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function ToolCard({ testID, icon, title, onPress }: { testID: string; icon: any; title: string; onPress: () => void }) {
  return (
    <Pressable testID={testID} onPress={onPress} style={styles.toolCard}>
      <View style={styles.toolIcon}><Ionicons name={icon} size={20} color={theme.color.brand} /></View>
      <Text style={styles.toolTitle}>{title}</Text>
      <Ionicons name="chevron-forward" size={16} color={theme.color.onSurfaceTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { paddingBottom: 40 },
  hero: { alignItems: "center", padding: theme.spacing.xl, gap: 6 },
  avatarLg: { width: 90, height: 90, borderRadius: 45, backgroundColor: theme.color.brand, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: theme.color.brandGradientB },
  avatarLgTxt: { color: "#fff", fontSize: 36, fontWeight: "900" },
  name: { color: theme.color.onSurface, fontSize: 22, fontWeight: "900", marginTop: 10 },
  email: { color: theme.color.onSurfaceTertiary, fontSize: 13 },
  levelBox: { width: "100%", marginTop: 16 },
  levelRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  lvlTxt: { color: theme.color.onSurface, fontSize: 11, fontWeight: "800", letterSpacing: 1 },
  progBg: { height: 8, backgroundColor: theme.color.surfaceTertiary, borderRadius: 4, overflow: "hidden" },
  progFill: { height: "100%", backgroundColor: theme.color.brand },
  statGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: theme.spacing.lg, marginTop: theme.spacing.md },
  stat: { flexBasis: "47%", flexGrow: 1, backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.md, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border },
  statVal: { color: theme.color.onSurface, fontSize: 22, fontWeight: "900", marginTop: 6 },
  statLbl: { color: theme.color.onSurfaceTertiary, fontSize: 10, letterSpacing: 0.7 },
  sectionTitle: { color: theme.color.onSurface, fontSize: 12, fontWeight: "800", letterSpacing: 1.5, paddingHorizontal: theme.spacing.lg, marginTop: theme.spacing.xl, marginBottom: theme.spacing.md },
  toolGrid: { paddingHorizontal: theme.spacing.lg, gap: 8 },
  toolCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.md, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border },
  toolIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: theme.color.brandTertiary, alignItems: "center", justifyContent: "center" },
  toolTitle: { color: theme.color.onSurface, flex: 1, fontSize: 14, fontWeight: "700" },
  badgeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: theme.spacing.lg },
  badge: { width: "31%", backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.md, borderRadius: theme.radius.md, alignItems: "center", borderWidth: 1, borderColor: theme.color.border },
  badgeIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: theme.color.surfaceTertiary, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  badgeName: { color: theme.color.onSurface, fontSize: 10, fontWeight: "800", textAlign: "center", letterSpacing: 0.3 },
  badgeDesc: { color: theme.color.onSurfaceTertiary, fontSize: 8, textAlign: "center", marginTop: 3, lineHeight: 11 },
  logoutBtn: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8, marginHorizontal: theme.spacing.lg, marginTop: theme.spacing.xl, padding: theme.spacing.md, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.error + "55", backgroundColor: theme.color.error + "11" },
  logoutTxt: { color: theme.color.error, fontWeight: "800", fontSize: 14 },
  foot: { textAlign: "center", color: theme.color.onSurfaceTertiary, fontSize: 11, marginTop: 16 },
});
