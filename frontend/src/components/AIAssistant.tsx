import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, Pressable, Modal, ScrollView, TextInput, KeyboardAvoidingView, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming, Easing, withSpring, FadeInDown } from "react-native-reanimated";
import { theme, AURORA_GRADIENTS } from "@/src/theme";
import { api } from "@/src/api/client";

export function AIAssistant() {
  const [open, setOpen] = useState(false);
  const [tips, setTips] = useState<any[]>([]);
  const [focus, setFocus] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");

  const glow = useSharedValue(0);
  useEffect(() => {
    glow.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [glow]);
  const glowSt = useAnimatedStyle(() => ({
    shadowOpacity: 0.4 + glow.value * 0.35,
    transform: [{ scale: 1 + glow.value * 0.04 }],
  }));

  const openIt = async () => {
    setOpen(true);
    if (tips.length === 0) {
      setLoading(true);
      try {
        const [t, p] = await Promise.all([api.get("/ai/recommendations"), api.get("/ai/planner")]);
        setTips(t); setFocus(p.focus_suggestion || "");
      } catch (e) { console.log(e); }
      finally { setLoading(false); }
    }
  };

  const [reply, setReply] = useState<string>("");
  const ask = () => {
    const s = q.trim().toLowerCase();
    if (!s) return;
    // Rule-based (no LLM required for MVP)
    if (s.includes("streak")) setReply("Complete one habit today. Freeze tokens auto-cover missed days.");
    else if (s.includes("focus") || s.includes("start")) setReply(focus || "Pick your top task and work in a 25-minute block.");
    else if (s.includes("plan")) setReply("Open the AI Daily Planner card on Home — I've ranked your top tasks and at-risk habits.");
    else setReply("Try: “what should I focus on”, “how do I keep my streak”, or “plan my day”.");
    setQ("");
  };

  return (
    <>
      <Animated.View style={[styles.fab, glowSt]}>
        <Pressable testID="ai-assistant-open" onPress={openIt} style={styles.fabPress}>
          <LinearGradient colors={[theme.color.aiViolet, theme.color.brand, theme.color.brandCyan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.fabGrad}>
            <Ionicons name="sparkles" size={22} color="#fff" />
          </LinearGradient>
        </Pressable>
      </Animated.View>

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
          <View style={styles.modalBg}>
            <View style={styles.sheet}>
              <View style={styles.sheetHead}>
                <View style={styles.aiIcon}>
                  <LinearGradient colors={[theme.color.aiViolet, theme.color.brand]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                  <Ionicons name="sparkles" size={16} color="#fff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sheetTitle}>Momentum AI</Text>
                  <Text style={styles.sheetSub}>Your daily thinking partner</Text>
                </View>
                <Pressable testID="ai-assistant-close" onPress={() => setOpen(false)}>
                  <Ionicons name="close" size={22} color={theme.color.onSurface} />
                </Pressable>
              </View>

              <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
                {focus ? (
                  <View style={styles.focusCard}>
                    <Ionicons name="compass" size={16} color={theme.color.brandCyan} />
                    <Text style={styles.focusTxt}>{focus}</Text>
                  </View>
                ) : null}

                <Text style={styles.section}>SUGGESTIONS</Text>
                {loading ? (
                  <Text style={styles.dim}>Thinking…</Text>
                ) : tips.map((t, i) => (
                  <View key={i} style={styles.tipCard}>
                    <View style={styles.tipIcon}><Ionicons name={t.icon} size={16} color={theme.color.brandCyan} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.tipTitle}>{t.title}</Text>
                      <Text style={styles.tipBody}>{t.body}</Text>
                    </View>
                  </View>
                ))}

                <Text style={styles.section}>ASK ANYTHING</Text>
                <View style={styles.chatRow}>
                  <TextInput
                    testID="ai-assistant-input"
                    value={q}
                    onChangeText={setQ}
                    placeholder="e.g. plan my day"
                    placeholderTextColor={theme.color.onSurfaceTertiary}
                    style={styles.chatInput}
                    onSubmitEditing={ask}
                  />
                  <Pressable testID="ai-assistant-send" onPress={ask} style={styles.chatSend}>
                    <Ionicons name="arrow-up" size={16} color="#fff" />
                  </Pressable>
                </View>
                {reply ? (
                  <Animated.View entering={FadeInDown.duration(280)} style={styles.replyCard}>
                    <Ionicons name="sparkles" size={14} color={theme.color.aiViolet} />
                    <Text style={styles.replyTxt}>{reply}</Text>
                  </Animated.View>
                ) : null}
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute", right: 16, bottom: 84,
    shadowColor: theme.color.aiViolet, shadowOffset: { width: 0, height: 6 }, shadowRadius: 16, shadowOpacity: 0.5,
    elevation: 12,
    zIndex: 20,
  },
  fabPress: { width: 56, height: 56, borderRadius: 28, overflow: "hidden" },
  fabGrad: { flex: 1, alignItems: "center", justifyContent: "center" },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" },
  sheet: { backgroundColor: theme.color.surfaceSecondary, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "88%", borderTopWidth: 1, borderTopColor: theme.color.border },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  aiIcon: { width: 34, height: 34, borderRadius: 17, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  sheetTitle: { color: theme.color.onSurface, fontSize: 15, fontWeight: "900" },
  sheetSub: { color: theme.color.onSurfaceTertiary, fontSize: 11, marginTop: 2 },
  focusCard: { flexDirection: "row", gap: 10, padding: 14, backgroundColor: theme.color.brandTertiary, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.color.brand + "55" },
  focusTxt: { color: theme.color.onSurface, fontSize: 13, flex: 1, lineHeight: 18 },
  section: { color: theme.color.onSurfaceTertiary, fontSize: 10, letterSpacing: 1.5, marginTop: 20, marginBottom: 10, fontWeight: "800" },
  tipCard: { flexDirection: "row", gap: 10, padding: 12, backgroundColor: theme.color.surfaceTertiary, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border, marginBottom: 8 },
  tipIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: theme.color.brandTertiary, alignItems: "center", justifyContent: "center" },
  tipTitle: { color: theme.color.onSurface, fontSize: 13, fontWeight: "800" },
  tipBody: { color: theme.color.onSurfaceSecondary, fontSize: 12, marginTop: 2, lineHeight: 16 },
  dim: { color: theme.color.onSurfaceTertiary, fontSize: 12 },
  chatRow: { flexDirection: "row", gap: 8 },
  chatInput: { flex: 1, backgroundColor: theme.color.surfaceTertiary, color: theme.color.onSurface, padding: 12, borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.border, fontSize: 13 },
  chatSend: { width: 42, backgroundColor: theme.color.brand, borderRadius: theme.radius.md, alignItems: "center", justifyContent: "center" },
  replyCard: { flexDirection: "row", gap: 8, padding: 12, backgroundColor: theme.color.aiViolet + "22", borderRadius: theme.radius.md, borderWidth: 1, borderColor: theme.color.aiViolet + "55", marginTop: 10 },
  replyTxt: { color: theme.color.onSurface, fontSize: 13, flex: 1, lineHeight: 18 },
});
