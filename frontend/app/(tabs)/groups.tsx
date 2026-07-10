import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, Modal, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { theme } from "@/src/theme";
import { api } from "@/src/api/client";

export default function Groups() {
  const router = useRouter();
  const [scope, setScope] = useState<"mine" | "public">("mine");
  const [groups, setGroups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [gName, setGName] = useState("");
  const [gDesc, setGDesc] = useState("");
  const [gPublic, setGPublic] = useState(true);

  const load = useCallback(async () => {
    try {
      const g = await api.get(`/groups?scope=${scope}`);
      setGroups(g);
    } catch (e) { console.log(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, [scope]);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  const create = async () => {
    if (!gName.trim()) return;
    await api.post("/groups", { name: gName.trim(), description: gDesc.trim(), is_public: gPublic });
    setGName(""); setGDesc(""); setGPublic(true); setShowNew(false);
    load();
  };
  const join = async (id: string) => { await api.post(`/groups/${id}/join`); load(); };

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="groups-screen">
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Groups</Text>
          <Text style={styles.subtitle}>Collaborate. Challenge. Grow.</Text>
        </View>
        <Pressable testID="groups-add" onPress={() => setShowNew(true)} style={styles.fab}>
          <Ionicons name="add" size={22} color="#fff" />
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
        {(["mine", "public"] as const).map(s => (
          <Pressable
            key={s}
            testID={`groups-scope-${s}`}
            onPress={() => setScope(s)}
            style={[styles.chip, scope === s && styles.chipActive]}
          >
            <Text style={[styles.chipTxt, scope === s && styles.chipTxtActive]}>{s === "mine" ? "MY GROUPS" : "DISCOVER"}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={theme.color.brand} size="large" /></View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: theme.spacing.lg, paddingBottom: 60 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={theme.color.brand} />}
        >
          {groups.length === 0 ? (
            <View style={styles.empty}>
              <View style={styles.emptyIcon}><Ionicons name="people-outline" size={44} color={theme.color.brand} /></View>
              <Text style={styles.emptyTitle}>No groups {scope === "mine" ? "yet" : "found"}</Text>
              <Text style={styles.emptySub}>{scope === "mine" ? "Create or discover public groups to collaborate" : "Come back later"}</Text>
              {scope === "mine" && (
                <Pressable testID="groups-empty-create" onPress={() => setShowNew(true)} style={styles.emptyBtn}>
                  <Text style={styles.emptyBtnTxt}>+ Create Group</Text>
                </Pressable>
              )}
            </View>
          ) : groups.map(g => (
            <Pressable
              key={g.group_id}
              testID={`group-card-${g.group_id}`}
              onPress={() => router.push(`/group/${g.group_id}`)}
              style={styles.gCard}
            >
              <View style={styles.gIcon}><Ionicons name={g.is_public ? "globe" : "lock-closed"} size={20} color="#fff" /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gName}>{g.name}</Text>
                {g.description ? <Text style={styles.gDesc} numberOfLines={1}>{g.description}</Text> : null}
                <View style={styles.gMeta}>
                  <Text style={styles.gMetaTxt}>👥 {g.members?.length || 0}</Text>
                  <Text style={[styles.gTag, { color: g.is_public ? theme.color.success : theme.color.warning }]}>{g.is_public ? "PUBLIC" : "PRIVATE"}</Text>
                </View>
              </View>
              {scope === "public" && (
                <Pressable testID={`group-join-${g.group_id}`} onPress={() => join(g.group_id)} style={styles.joinBtn}>
                  <Text style={styles.joinTxt}>JOIN</Text>
                </Pressable>
              )}
            </Pressable>
          ))}
        </ScrollView>
      )}

      <Modal visible={showNew} animationType="slide" transparent onRequestClose={() => setShowNew(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
          <View style={styles.modalBg}>
            <View style={styles.modalCard}>
              <View style={styles.modalHead}>
                <Text style={styles.modalTitle}>NEW GROUP</Text>
                <Pressable testID="new-group-close" onPress={() => setShowNew(false)}><Ionicons name="close" size={22} color={theme.color.onSurface} /></Pressable>
              </View>
              <TextInput
                testID="new-group-name"
                value={gName} onChangeText={setGName}
                placeholder="Group name *"
                placeholderTextColor={theme.color.onSurfaceTertiary}
                style={styles.input}
              />
              <TextInput
                testID="new-group-desc"
                value={gDesc} onChangeText={setGDesc}
                placeholder="Description"
                placeholderTextColor={theme.color.onSurfaceTertiary}
                style={styles.input}
              />
              <Pressable testID="new-group-public" onPress={() => setGPublic(!gPublic)} style={styles.toggleRow}>
                <View style={[styles.toggleBox, gPublic && { backgroundColor: theme.color.brand, borderColor: theme.color.brand }]}>
                  {gPublic && <Ionicons name="checkmark" size={14} color="#fff" />}
                </View>
                <Text style={styles.toggleTxt}>Public group (anyone can join)</Text>
              </Pressable>
              <Pressable testID="new-group-create" onPress={create} style={styles.createBtn}>
                <Text style={styles.createBtnTxt}>CREATE</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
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
  chip: { flexShrink: 0, height: 36, paddingHorizontal: 14, borderRadius: theme.radius.pill, backgroundColor: theme.color.surfaceSecondary, borderWidth: 1, borderColor: theme.color.border, justifyContent: "center" },
  chipActive: { backgroundColor: theme.color.brand, borderColor: theme.color.brand },
  chipTxt: { color: theme.color.onSurfaceTertiary, fontSize: 11, fontWeight: "800", letterSpacing: 0.7 },
  chipTxtActive: { color: "#fff" },
  empty: { alignItems: "center", paddingVertical: 60, gap: 8 },
  emptyIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: theme.color.brandTertiary, alignItems: "center", justifyContent: "center" },
  emptyTitle: { color: theme.color.onSurface, fontSize: 17, fontWeight: "800", marginTop: 6 },
  emptySub: { color: theme.color.onSurfaceTertiary, fontSize: 13, textAlign: "center" },
  emptyBtn: { marginTop: 12, backgroundColor: theme.color.brand, paddingHorizontal: 20, paddingVertical: 12, borderRadius: theme.radius.pill },
  emptyBtnTxt: { color: "#fff", fontWeight: "800", letterSpacing: 0.5 },
  gCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.md, borderRadius: theme.radius.lg, marginBottom: 10, borderWidth: 1, borderColor: theme.color.border },
  gIcon: { width: 48, height: 48, borderRadius: theme.radius.md, backgroundColor: theme.color.brand, alignItems: "center", justifyContent: "center" },
  gName: { color: theme.color.onSurface, fontSize: 15, fontWeight: "800" },
  gDesc: { color: theme.color.onSurfaceTertiary, fontSize: 12, marginTop: 2 },
  gMeta: { flexDirection: "row", gap: 12, marginTop: 6 },
  gMetaTxt: { color: theme.color.onSurfaceTertiary, fontSize: 11 },
  gTag: { fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },
  joinBtn: { backgroundColor: theme.color.brand, paddingHorizontal: 14, paddingVertical: 8, borderRadius: theme.radius.pill },
  joinTxt: { color: "#fff", fontWeight: "800", fontSize: 11, letterSpacing: 0.5 },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: theme.color.surfaceSecondary, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: theme.spacing.lg },
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: theme.spacing.md },
  modalTitle: { color: theme.color.onSurface, fontSize: 14, fontWeight: "900", letterSpacing: 1 },
  input: { backgroundColor: theme.color.surfaceTertiary, color: theme.color.onSurface, padding: 14, borderRadius: theme.radius.md, marginBottom: 10, borderWidth: 1, borderColor: theme.color.border },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 },
  toggleBox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: theme.color.borderStrong, alignItems: "center", justifyContent: "center" },
  toggleTxt: { color: theme.color.onSurface, fontSize: 13 },
  createBtn: { backgroundColor: theme.color.brand, padding: 14, borderRadius: theme.radius.md, alignItems: "center", marginTop: theme.spacing.md, marginBottom: theme.spacing.md },
  createBtnTxt: { color: "#fff", fontWeight: "900", letterSpacing: 1 },
});
