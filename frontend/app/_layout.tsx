import "@/lib/livekit";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/inter";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuthGuard } from "@/lib/auth";
import { LocaleProvider } from "@/lib/i18n";
import { colors } from "@/lib/theme";
import { useCentered } from "@/components/ResponsiveTabBar";

export default function RootLayout() {
  // No `initial` prop: the provider resolves stored choice → device language → fr.
  return (
    <LocaleProvider>
      <AuthProvider>
        <SafeAreaProvider>
          <StatusBar style="dark" />
          <Routes />
        </SafeAreaProvider>
      </AuthProvider>
    </LocaleProvider>
  );
}

function Routes() {
  // Redirects to /sign-in without a session, and away from it with one.
  const status = useAuthGuard();
  // Pushed screens are centred on wide web windows; the tab groups centre
  // their own scenes, so their top bar can still span the window.
  const centered = useCentered();
  // Inter, the design's typeface. On a load error, render anyway: the
  // system font is a better fallback than a blank screen.
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });
  if (status === "loading" || (!fontsLoaded && !fontError)) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  return (
        <Stack
          screenOptions={({ route }) => ({
            headerShown: false,
            contentStyle: [
              { backgroundColor: colors.background },
              route.name.startsWith("(") ? undefined : centered,
            ],
            animation: "slide_from_right",
          })}
        >
          <Stack.Screen name="sign-in" options={{ animation: "fade" }} />
          <Stack.Screen name="forgot-password" />

          {/* Learner side */}
          <Stack.Screen name="index" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="teacher/[id]" />
          <Stack.Screen name="lesson/[id]" />
          <Stack.Screen name="book/[id]" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="review/[id]" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="quiz/[id]" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="course/[id]" />
          <Stack.Screen name="courses" />
          <Stack.Screen name="groups" />
          <Stack.Screen name="group/[id]" />
          <Stack.Screen name="t/[id]" />
          <Stack.Screen name="notifications" />

          {/* Account settings, reached from Profile */}
          <Stack.Screen name="settings/account" />
          <Stack.Screen name="settings/notifications" />
          <Stack.Screen name="settings/timezone" />
          <Stack.Screen name="settings/blocked" />
          <Stack.Screen name="settings/help" />

          {/* Chat lives outside (tabs) so no tab bar sits under the composer */}
          <Stack.Screen name="chat/[id]" />

          {/* Shared: the live session is full-screen on a dark surface */}
          <Stack.Screen name="classroom/[id]" options={{ animation: "fade", gestureEnabled: false }} />
          <Stack.Screen name="report/[id]" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="report/chat/[thread]" options={{ animation: "slide_from_bottom" }} />

          {/* Teacher side */}
          <Stack.Screen name="apply" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="(teacher)" />
          <Stack.Screen name="student/[id]" />
          <Stack.Screen name="teacher-content/index" />
          <Stack.Screen name="teacher-content/[id]" />
          <Stack.Screen name="me/edit" />
          <Stack.Screen name="group/new" options={{ animation: "slide_from_bottom" }} />
          <Stack.Screen name="teacher-library" />
        </Stack>
  );
}
