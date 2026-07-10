import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { theme } from "@/src/theme";
import { api } from "@/src/api/client";

export default function Notifications() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try { setItems(await api.get("/notifications")); }
    catch (e) { console.log(e); }
    finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]} testID="notifications-screen">
      <View style={styles.header}>
        <Pressable testID="notif-back" onPress={() => router.back()} style={styles.hBtn}><Ionicons name="chevron-back" size={22} color={theme.color.onSurface} /></Pressable>
        <Text style={styles.title}>Notifications</Text>
        <View style={styles.hBtn} />
      </View>
      {loading ? (
        <View style={styles.center}><ActivityIndicator color={theme.color.brand} size="large" /></View>
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}><Ionicons name="notifications-outline" size={44} color={theme.color.brand} /></View>
          <Text style={styles.emptyTitle}>All caught up</Text>
          <Text style={styles.emptySub}>Reactions and comments from friends will show up here</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll}>
          {items.map(n => (
            <View key={n.id} style={styles.card}>
              <View style={styles.dot} />
              <View style={{ flex: 1 }}>
                {n.type === "comment" ? (
                  <>
                    <Text style={styles.cardTxt}><Text style={styles.bold}>{n.from}</Text> commented on your activity</Text>
                    <Text style={styles.cardSub}>"{n.text}"</Text>
                  </>
                ) : (
                  <Text style={styles.cardTxt}>You got {n.count}× <Text style={styles.bold}>{n.emoji}</Text> reactions on your activity</Text>
                )}
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  hBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  title: { color: theme.color.onSurface, fontSize: 16, fontWeight: "900" },
  scroll: { padding: theme.spacing.lg, gap: 10, paddingBottom: 40 },
  card: { flexDirection: "row", gap: 10, padding: theme.spacing.md, backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.color.brand, marginTop: 6 },
  cardTxt: { color: theme.color.onSurface, fontSize: 13 },
  cardSub: { color: theme.color.onSurfaceTertiary, fontSize: 12, marginTop: 4 },
  bold: { fontWeight: "800" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: 40, gap: 8 },
  emptyIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: theme.color.brandTertiary, alignItems: "center", justifyContent: "center" },
  emptyTitle: { color: theme.color.onSurface, fontSize: 17, fontWeight: "800", marginTop: 6 },
  emptySub: { color: theme.color.onSurfaceTertiary, fontSize: 13, textAlign: "center" },
});
