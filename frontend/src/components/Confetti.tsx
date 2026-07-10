import React, { useEffect, useMemo } from "react";
import { View, Dimensions } from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing, runOnJS } from "react-native-reanimated";

const COLORS = ["#FF6B00", "#F59E0B", "#10B981", "#3B82F6", "#8B5CF6", "#EC4899"];

type Particle = { left: number; delay: number; color: string; dx: number; rot: number };

export function Confetti({ trigger, onDone }: { trigger: number; onDone?: () => void }) {
  const w = Dimensions.get("window").width;
  const particles: Particle[] = useMemo(() => (
    Array.from({ length: 24 }).map(() => ({
      left: Math.random() * w,
      delay: Math.random() * 150,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      dx: (Math.random() - 0.5) * 200,
      rot: (Math.random() - 0.5) * 720,
    }))
  ), [trigger, w]);

  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
      {particles.map((p, i) => (
        <Piece key={`${trigger}-${i}`} p={p} onDone={i === 0 ? onDone : undefined} />
      ))}
    </View>
  );
}

function Piece({ p, onDone }: { p: Particle; onDone?: () => void }) {
  const y = useSharedValue(-40);
  const x = useSharedValue(0);
  const rot = useSharedValue(0);
  const op = useSharedValue(1);

  useEffect(() => {
    y.value = withTiming(600, { duration: 1300 + p.delay, easing: Easing.in(Easing.cubic) });
    x.value = withTiming(p.dx, { duration: 1300 + p.delay });
    rot.value = withTiming(p.rot, { duration: 1300 + p.delay });
    op.value = withTiming(0, { duration: 1400 + p.delay }, () => {
      if (onDone) runOnJS(onDone)();
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const st = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${rot.value}deg` }],
    opacity: op.value,
  }));

  return (
    <Animated.View
      style={[{
        position: "absolute",
        top: 40,
        left: p.left,
        width: 8, height: 12,
        backgroundColor: p.color,
        borderRadius: 2,
      }, st]}
    />
  );
}
