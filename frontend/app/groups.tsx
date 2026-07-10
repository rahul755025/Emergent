import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, Modal, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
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
  const [showNew, setShowNew] = useState(false);
  const [gName, setGName] = useState("");
  const [gDesc, setGDesc] = useState("");
  const [gPublic, setGPublic] = useState(true);

  const load = useCallback(async () => {
    try {
      const g = await api.get(`/groups?scope=${scope}`);
      setGroups(g);
    } catch (e) { console.log("groups err", e); }
    finally { setLoading(false); }
  }, [scope]);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  const create = async () => {
    if (!gName.trim()) return;
    await api.post("/groups", { name: gName.trim(), description: gDesc.trim(), is_public: gPublic });
    setGName(""); setGDesc(""); setGPublic(true); setShowNew(false);
    load();
  };

  const join = async (id: string) => {
    await api.post(`/groups/${id}/join`);
    load();
  };

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="groups-screen">
      <View style={styles.header}>
        <Pressable testID="groups-back" onPress={() => router.back()} style={styles.hBtn}>
          <Ionicons name="chevron-back" size={22} color={theme.color.onSurface} />
        </Pressable>
        <Text style={styles.title}>GROUPS</Text>
        <Pressable testID="groups-add" onPress={() => setShowNew(true)} style={styles.hBtn}>
          <Ionicons name="add" size={22} color={theme.color.brand} />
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
        <ScrollView contentContainerStyle={{ padding: theme.spacing.lg, paddingBottom: 60 }}>
          {groups.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="people-outline" size={60} color={theme.color.onSurfaceTertiary} />
              <Text style={styles.emptyTitle}>No groups</Text>
              <Text style={styles.emptySub}>{scope === "mine" ? "Create or join a group to collaborate" : "No public groups yet"}</Text>
              {scope === "mine" && (
                <Pressable testID="groups-empty-create" onPress={() => setShowNew(true)} style={styles.emptyBtn}>
                  <Text style={styles.emptyBtnTxt}>+ CREATE GROUP</Text>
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
              <View style={styles.gIcon}><Ionicons name={g.is_public ? "globe" : "lock-closed"} size={18} color="#fff" /></View>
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
              <Pressable
                testID="new-group-public"
                onPress={() => setGPublic(!gPublic)}
                style={styles.toggleRow}
              >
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
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  hBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: theme.radius.md },
  title: { color: theme.color.onSurface, fontSize: 16, fontWeight: "900", letterSpacing: 1 },
  chipsRow: { gap: 8, padding: theme.spacing.md, paddingRight: theme.spacing.lg },
  chip: { flexShrink: 0, height: 36, paddingHorizontal: 14, borderRadius: theme.radius.pill, backgroundColor: theme.color.surfaceSecondary, borderWidth: 1, borderColor: theme.color.border, justifyContent: "center" },
  chipActive: { backgroundColor: theme.color.brand, borderColor: theme.color.brand },
  chipTxt: { color: theme.color.onSurfaceTertiary, fontSize: 11, fontWeight: "800", letterSpacing: 0.7 },
  chipTxtActive: { color: "#fff" },
  empty: { alignItems: "center", paddingVertical: 60, gap: 8 },
  emptyTitle: { color: theme.color.onSurface, fontSize: 18, fontWeight: "800" },
  emptySub: { color: theme.color.onSurfaceTertiary, fontSize: 13, textAlign: "center" },
  emptyBtn: { marginTop: theme.spacing.md, backgroundColor: theme.color.brand, paddingHorizontal: 20, paddingVertical: 12, borderRadius: theme.radius.md },
  emptyBtnTxt: { color: "#fff", fontWeight: "800", letterSpacing: 1 },
  gCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: theme.color.surfaceSecondary, padding: theme.spacing.md, borderRadius: theme.radius.md, marginBottom: 10, borderWidth: 1, borderColor: theme.color.border },
  gIcon: { width: 44, height: 44, borderRadius: theme.radius.md, backgroundColor: theme.color.brand, alignItems: "center", justifyContent: "center" },
  gName: { color: theme.color.onSurface, fontSize: 15, fontWeight: "800" },
  gDesc: { color: theme.color.onSurfaceTertiary, fontSize: 12, marginTop: 2 },
  gMeta: { flexDirection: "row", gap: 12, marginTop: 6 },
  gMetaTxt: { color: theme.color.onSurfaceTertiary, fontSize: 11 },
  gTag: { fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },
  joinBtn: { backgroundColor: theme.color.brand, paddingHorizontal: 14, paddingVertical: 8, borderRadius: theme.radius.md },
  joinTxt: { color: "#fff", fontWeight: "800", fontSize: 11, letterSpacing: 0.5 },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: theme.color.surfaceSecondary, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: theme.spacing.lg },
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: theme.spacing.md },
  modalTitle: { color: theme.color.onSurface, fontSize: 16, fontWeight: "900", letterSpacing: 1 },
  input: { backgroundColor: theme.color.surfaceTertiary, color: theme.color.onSurface, padding: 14, borderRadius: theme.radius.md, marginBottom: 10, borderWidth: 1, borderColor: theme.color.border },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 },
  toggleBox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: theme.color.borderStrong, alignItems: "center", justifyContent: "center" },
  toggleTxt: { color: theme.color.onSurface, fontSize: 13 },
  createBtn: { backgroundColor: theme.color.brand, padding: 14, borderRadius: theme.radius.md, alignItems: "center", marginTop: theme.spacing.md, marginBottom: theme.spacing.md },
  createBtnTxt: { color: "#fff", fontWeight: "900", letterSpacing: 1 },
});
