import React, { useEffect } from "react";
import { View, Pressable, StyleSheet, Text, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withSequence, withTiming, Easing } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { theme } from "@/src/theme";

type Props = {
  done: boolean;
  color?: string;
  size?: number;
  onToggle: () => void;
  testID?: string;
};

export function HabitCheck({ done, color = theme.color.brand, size = 44, onToggle, testID }: Props) {
  const scale = useSharedValue(1);
  const check = useSharedValue(done ? 1 : 0);

  useEffect(() => {
    check.value = withTiming(done ? 1 : 0, { duration: 240, easing: Easing.out(Easing.cubic) });
  }, [done, check]);

  const outer = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    backgroundColor: check.value > 0.5 ? color : "transparent",
    borderColor: check.value > 0.5 ? color : theme.color.borderStrong,
  }));
  const inner = useAnimatedStyle(() => ({
    opacity: check.value,
    transform: [{ scale: check.value }],
  }));

  const handle = () => {
    scale.value = withSequence(withSpring(0.85, { damping: 6 }), withSpring(1, { damping: 8 }));
    if (Platform.OS !== "web") { try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); } catch {} }
    onToggle();
  };

  return (
    <Pressable testID={testID} onPress={handle} hitSlop={8}>
      <Animated.View style={[styles.outer, { width: size, height: size, borderRadius: size / 2 }, outer]}>
        <Animated.View style={inner}>
          <Ionicons name="checkmark" size={size * 0.55} color="#fff" />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

export function StreakFlame({ count, size = 14 }: { count: number; size?: number }) {
  const s = useSharedValue(1);
  useEffect(() => {
    if (count > 0) {
      s.value = withSequence(withSpring(1.15, { damping: 4 }), withSpring(1, { damping: 6 }));
    }
  }, [count, s]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  if (count <= 0) return null;
  return (
    <Animated.View style={[{ flexDirection: "row", alignItems: "center", gap: 3 }, st]}>
      <Ionicons name="flame" size={size} color={theme.color.brand} />
      <Text style={{ color: theme.color.brand, fontWeight: "800", fontSize: size - 2 }}>{count}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outer: {
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
