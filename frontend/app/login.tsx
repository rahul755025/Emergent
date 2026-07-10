import React, { useState } from "react";
import {
  View, Text, TextInput, Pressable, StyleSheet, KeyboardAvoidingView,
  Platform, ScrollView, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/context/AuthContext";
import { theme } from "@/src/theme";

export default function Login() {
  const { loginWithEmail, registerWithEmail, loginWithGoogle } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr(null);
    if (!email || !pw || (mode === "register" && !name)) {
      setErr("Please fill all fields");
      return;
    }
    setBusy(true);
    try {
      if (mode === "login") await loginWithEmail(email.trim(), pw);
      else await registerWithEmail(name.trim(), email.trim(), pw);
    } catch (e: any) {
      setErr(e.message || "Auth failed");
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setErr(null);
    setBusy(true);
    try { await loginWithGoogle(); } catch (e: any) { setErr(e.message || "Google login failed"); }
    finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brandBox}>
            <View style={styles.logo}>
              <Ionicons name="flash" size={32} color={theme.color.brand} />
            </View>
            <Text style={styles.brandTitle}>MOMENTUM</Text>
            <Text style={styles.brandSub}>Build habits. Beat streaks. Rise together.</Text>
          </View>

          <View style={styles.card}>
            <View style={styles.segment}>
              <Pressable
                testID="login-tab-login"
                onPress={() => setMode("login")}
                style={[styles.segBtn, mode === "login" && styles.segBtnActive]}
              >
                <Text style={[styles.segTxt, mode === "login" && styles.segTxtActive]}>Sign In</Text>
              </Pressable>
              <Pressable
                testID="login-tab-register"
                onPress={() => setMode("register")}
                style={[styles.segBtn, mode === "register" && styles.segBtnActive]}
              >
                <Text style={[styles.segTxt, mode === "register" && styles.segTxtActive]}>Sign Up</Text>
              </Pressable>
            </View>

            {mode === "register" && (
              <View style={styles.field}>
                <Text style={styles.label}>Name</Text>
                <TextInput
                  testID="login-name-input"
                  value={name}
                  onChangeText={setName}
                  placeholder="Your name"
                  placeholderTextColor={theme.color.onSurfaceTertiary}
                  style={styles.input}
                />
              </View>
            )}
            <View style={styles.field}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                testID="login-email-input"
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={theme.color.onSurfaceTertiary}
                autoCapitalize="none"
                keyboardType="email-address"
                style={styles.input}
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Password</Text>
              <TextInput
                testID="login-password-input"
                value={pw}
                onChangeText={setPw}
                placeholder="••••••••"
                placeholderTextColor={theme.color.onSurfaceTertiary}
                secureTextEntry
                style={styles.input}
              />
            </View>

            {err && <Text style={styles.err} testID="login-error">{err}</Text>}

            <Pressable
              testID="login-submit-button"
              onPress={submit}
              disabled={busy}
              style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
            >
              {busy ? <ActivityIndicator color="#fff" /> : (
                <Text style={styles.primaryBtnTxt}>{mode === "login" ? "Sign In" : "Create Account"}</Text>
              )}
            </Pressable>

            <View style={styles.divider}>
              <View style={styles.divLine} />
              <Text style={styles.divTxt}>OR</Text>
              <View style={styles.divLine} />
            </View>

            <Pressable
              testID="login-google-button"
              onPress={google}
              disabled={busy}
              style={({ pressed }) => [styles.googleBtn, pressed && { opacity: 0.85 }]}
            >
              <Ionicons name="logo-google" size={20} color="#fff" />
              <Text style={styles.googleBtnTxt}>Continue with Google</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.surface },
  scroll: { flexGrow: 1, padding: theme.spacing.lg, justifyContent: "center" },
  brandBox: { alignItems: "center", marginBottom: theme.spacing.xxl },
  logo: {
    width: 64, height: 64, borderRadius: theme.radius.lg,
    backgroundColor: theme.color.brandTertiary, alignItems: "center", justifyContent: "center",
    marginBottom: theme.spacing.md,
  },
  brandTitle: { fontSize: 34, fontWeight: "900", color: theme.color.onSurface, letterSpacing: 4 },
  brandSub: { color: theme.color.onSurfaceTertiary, fontSize: 12, letterSpacing: 1, marginTop: 4 },
  card: {
    backgroundColor: theme.color.surfaceSecondary, borderRadius: theme.radius.lg,
    padding: theme.spacing.lg, borderWidth: 1, borderColor: theme.color.border,
  },
  segment: { flexDirection: "row", backgroundColor: theme.color.surfaceTertiary, borderRadius: theme.radius.md, padding: 4, marginBottom: theme.spacing.lg },
  segBtn: { flex: 1, paddingVertical: 10, alignItems: "center", borderRadius: theme.radius.sm },
  segBtnActive: { backgroundColor: theme.color.brand },
  segTxt: { color: theme.color.onSurfaceTertiary, fontWeight: "700" },
  segTxtActive: { color: "#fff" },
  field: { marginBottom: theme.spacing.md },
  label: { color: theme.color.onSurfaceTertiary, fontSize: 11, letterSpacing: 1, marginBottom: 6, textTransform: "uppercase" },
  input: {
    backgroundColor: theme.color.surfaceTertiary, color: theme.color.onSurface, borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md, paddingVertical: 14, fontSize: 15, borderWidth: 1, borderColor: theme.color.border,
  },
  err: { color: theme.color.error, marginBottom: theme.spacing.sm, fontSize: 13 },
  primaryBtn: {
    backgroundColor: theme.color.brand, borderRadius: theme.radius.md,
    paddingVertical: 14, alignItems: "center", marginTop: theme.spacing.sm,
  },
  primaryBtnTxt: { color: "#fff", fontWeight: "800", fontSize: 15, letterSpacing: 0.5 },
  divider: { flexDirection: "row", alignItems: "center", marginVertical: theme.spacing.lg },
  divLine: { flex: 1, height: 1, backgroundColor: theme.color.border },
  divTxt: { color: theme.color.onSurfaceTertiary, marginHorizontal: theme.spacing.md, fontSize: 11, letterSpacing: 1 },
  googleBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
    borderWidth: 1, borderColor: theme.color.borderStrong,
    paddingVertical: 14, borderRadius: theme.radius.md, backgroundColor: theme.color.surfaceTertiary,
  },
  googleBtnTxt: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
