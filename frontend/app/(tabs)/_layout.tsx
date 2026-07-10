import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { theme } from "@/src/theme";
import { View } from "react-native";

function TabIcon({ name, color, focused }: { name: any; color: string; focused: boolean }) {
  return (
    <View style={{ alignItems: "center", justifyContent: "center", paddingTop: 4 }}>
      <Ionicons name={name} size={22} color={color} />
      {focused && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color, marginTop: 3 }} />}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: theme.color.surfaceSecondary,
          borderTopColor: theme.color.border,
          borderTopWidth: 1,
          height: 68,
          paddingBottom: 10,
          paddingTop: 6,
        },
        tabBarActiveTintColor: theme.color.brand,
        tabBarInactiveTintColor: theme.color.onSurfaceTertiary,
        tabBarLabelStyle: { fontSize: 10, fontWeight: "700", letterSpacing: 0.5, marginTop: -2 },
      }}
    >
      <Tabs.Screen name="home" options={{ title: "Home",
        tabBarIcon: ({ color, focused }) => <TabIcon name="home" color={color} focused={focused} /> }} />
      <Tabs.Screen name="habits" options={{ title: "Habits",
        tabBarIcon: ({ color, focused }) => <TabIcon name="checkmark-circle" color={color} focused={focused} /> }} />
      <Tabs.Screen name="groups" options={{ title: "Groups",
        tabBarIcon: ({ color, focused }) => <TabIcon name="people" color={color} focused={focused} /> }} />
      <Tabs.Screen name="leaderboard" options={{ title: "Ranks",
        tabBarIcon: ({ color, focused }) => <TabIcon name="trophy" color={color} focused={focused} /> }} />
      <Tabs.Screen name="profile" options={{ title: "Profile",
        tabBarIcon: ({ color, focused }) => <TabIcon name="person" color={color} focused={focused} /> }} />
      {/* Keep legacy screens but hidden from tab bar */}
      <Tabs.Screen name="dashboard" options={{ href: null }} />
      <Tabs.Screen name="tasks" options={{ href: null }} />
      <Tabs.Screen name="analytics" options={{ href: null }} />
      <Tabs.Screen name="fitness" options={{ href: null }} />
    </Tabs>
  );
}
