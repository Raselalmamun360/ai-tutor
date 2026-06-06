import { ScrollView, Text, View, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { useColors } from "@/hooks/use-colors";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as Haptics from "expo-haptics";

export default function HomeScreen() {
  const colors = useColors();
  const router = useRouter();

  const handleNavigate = (tab: "chat" | "books" | "settings") => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push(`/(tabs)/${tab}` as any);
  };

  return (
    <ScreenContainer className="flex-1 bg-background">
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View className="gap-6 p-4">
          {/* Header Section */}
          <View className="gap-2 mt-4">
            <Text className="text-3xl font-bold text-foreground">
              আপনার পড়াশোনার জন্য প্রস্তুত?
            </Text>
            <Text className="text-base text-muted">
              AI টিউটরের সাথে আপনার শিক্ষা যাত্রা শুরু করুন
            </Text>
          </View>

          {/* Quick Action Cards */}
          <View className="gap-3">
            {/* Ask Question Card */}
            <Pressable
              onPress={() => handleNavigate("chat")}
              style={({ pressed }) => [
                {
                  opacity: pressed ? 0.8 : 1,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}
              className="bg-primary rounded-2xl p-4 flex-row items-center gap-4"
            >
              <View className="bg-white/20 rounded-full p-3">
                <MaterialIcons name="chat" size={28} color="white" />
              </View>
              <View className="flex-1">
                <Text className="text-lg font-bold text-white">নতুন প্রশ্ন জিজ্ঞাসা করুন</Text>
                <Text className="text-sm text-white/80">AI টিউটরের সাথে কথা বলুন</Text>
              </View>
              <MaterialIcons name="chevron-right" size={24} color="white" />
            </Pressable>

            {/* View Books Card */}
            <Pressable
              onPress={() => handleNavigate("books")}
              style={({ pressed }) => [
                {
                  opacity: pressed ? 0.8 : 1,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}
              className="bg-green-600 rounded-2xl p-4 flex-row items-center gap-4"
            >
              <View className="bg-white/20 rounded-full p-3">
                <MaterialIcons name="library-books" size={28} color="white" />
              </View>
              <View className="flex-1">
                <Text className="text-lg font-bold text-white">আপনার বই দেখুন</Text>
                <Text className="text-sm text-white/80">NCTB পাঠ্যক্রম ব্রাউজ করুন</Text>
              </View>
              <MaterialIcons name="chevron-right" size={24} color="white" />
            </Pressable>
          </View>

          {/* Study Tips Section */}
          <View className="bg-surface border border-border rounded-2xl p-4 gap-3">
            <View className="flex-row items-center gap-2">
              <MaterialIcons name="lightbulb" size={20} color={colors.warning} />
              <Text className="text-lg font-semibold text-foreground">অধ্যয়নের টিপস</Text>
            </View>
            <Text className="text-sm text-muted leading-relaxed">
              প্রতিদিন নিয়মিত পড়ুন, ছোট ছোট বিরতি নিন এবং আপনার প্রশ্নগুলি লিখে রাখুন। AI টিউটর সর্বদা সাহায্য করতে প্রস্তুত।
            </Text>
          </View>

          {/* Features Overview */}
          <View className="gap-3">
            <Text className="text-lg font-semibold text-foreground">বৈশিষ্ট্যগুলি</Text>

            {/* Feature Items */}
            <View className="flex-row gap-3">
              <View className="flex-1 bg-surface border border-border rounded-xl p-3 items-center gap-2">
                <MaterialIcons name="psychology" size={24} color={colors.primary} />
                <Text className="text-xs font-semibold text-foreground text-center">
                  AI সহায়তা
                </Text>
              </View>
              <View className="flex-1 bg-surface border border-border rounded-xl p-3 items-center gap-2">
                <MaterialIcons name="schedule" size={24} color={colors.primary} />
                <Text className="text-xs font-semibold text-foreground text-center">
                  ফোকাস মোড
                </Text>
              </View>
              <View className="flex-1 bg-surface border border-border rounded-xl p-3 items-center gap-2">
                <MaterialIcons name="library-books" size={24} color={colors.primary} />
                <Text className="text-xs font-semibold text-foreground text-center">
                  সব বই
                </Text>
              </View>
            </View>
          </View>

          {/* Getting Started Section */}
          <View className="bg-surface border border-border rounded-2xl p-4 gap-3">
            <View className="flex-row items-center gap-2">
              <MaterialIcons name="info" size={20} color={colors.primary} />
              <Text className="text-lg font-semibold text-foreground">শুরু করতে</Text>
            </View>
            <View className="gap-2">
              <View className="flex-row gap-2">
                <View className="bg-primary rounded-full w-6 h-6 items-center justify-center">
                  <Text className="text-white text-xs font-bold">1</Text>
                </View>
                <Text className="flex-1 text-sm text-muted leading-relaxed">
                  সেটিংসে যান এবং আপনার API কী যোগ করুন
                </Text>
              </View>
              <View className="flex-row gap-2">
                <View className="bg-primary rounded-full w-6 h-6 items-center justify-center">
                  <Text className="text-white text-xs font-bold">2</Text>
                </View>
                <Text className="flex-1 text-sm text-muted leading-relaxed">
                  চ্যাটে যান এবং আপনার প্রশ্ন জিজ্ঞাসা করুন
                </Text>
              </View>
              <View className="flex-row gap-2">
                <View className="bg-primary rounded-full w-6 h-6 items-center justify-center">
                  <Text className="text-white text-xs font-bold">3</Text>
                </View>
                <Text className="flex-1 text-sm text-muted leading-relaxed">
                  বিস্তারিত উত্তর পান এবং শিখুন
                </Text>
              </View>
            </View>
          </View>

          {/* Settings CTA */}
          <Pressable
            onPress={() => handleNavigate("settings")}
            style={({ pressed }) => [
              {
                opacity: pressed ? 0.8 : 1,
              },
            ]}
            className="bg-surface border border-border rounded-xl p-4 flex-row items-center justify-between"
          >
            <View className="flex-row items-center gap-3">
              <MaterialIcons name="settings" size={20} color={colors.primary} />
              <Text className="text-base font-semibold text-foreground">
                API কী সেটআপ করুন
              </Text>
            </View>
            <MaterialIcons name="chevron-right" size={20} color={colors.muted} />
          </Pressable>

          {/* Footer */}
          <View className="items-center gap-2 py-4">
            <Text className="text-xs text-muted text-center">
              শিক্ষা সবার জন্য বিনামূল্যে হওয়া উচিত
            </Text>
            <Text className="text-xs text-muted">AI Tutor v1.0.0</Text>
          </View>
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}
