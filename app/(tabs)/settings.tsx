import { ScrollView, Text, View, TextInput, Pressable, Alert, Linking } from "react-native";
import { useState, useEffect } from "react";
import { ScreenContainer } from "@/components/screen-container";
import { useColors } from "@/hooks/use-colors";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as SecureStore from "expo-secure-store";
import { PROVIDERS, type AIProvider, type ProviderInfo } from "@/constants/providers";
import { aiService } from "@/lib/ai-service";

export default function SettingsScreen() {
  const colors = useColors();
  const [apiKey, setApiKey] = useState("");
  const [selectedProvider, setSelectedProvider] = useState<AIProvider>("gemini");
  const [selectedModel, setSelectedModel] = useState<string>("gemini-2.0-flash");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  const provider = PROVIDERS.find((p) => p.id === selectedProvider) ?? PROVIDERS[0];

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const savedKey = await SecureStore.getItemAsync("api_key");
      const savedProvider = await SecureStore.getItemAsync("api_provider");
      const savedModel = await SecureStore.getItemAsync("api_model");
      if (savedKey) setApiKey(savedKey);
      if (savedProvider) {
        const p = savedProvider as AIProvider;
        setSelectedProvider(p);
        const info = PROVIDERS.find((x) => x.id === p);
        setSelectedModel(savedModel ?? info?.defaultModel ?? "");
      }
    } catch {
      // ignore
    }
  };

  const handleSelectProvider = (id: AIProvider) => {
    const info = PROVIDERS.find((p) => p.id === id)!;
    setSelectedProvider(id);
    setSelectedModel(info.defaultModel);
  };

  const saveSettings = async () => {
    if (!apiKey.trim()) {
      Alert.alert("ত্রুটি", "অনুগ্রহ করে একটি API কী প্রবেশ করুন");
      return;
    }
    setIsLoading(true);
    try {
      await aiService.setApiKey(apiKey.trim(), selectedProvider, selectedModel);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3000);
    } catch {
      Alert.alert("ত্রুটি", "API কী সংরক্ষণ করতে ব্যর্থ হয়েছে");
    } finally {
      setIsLoading(false);
    }
  };

  const clearSettings = () => {
    Alert.alert("নিশ্চিত করুন", "আপনার API কী মুছে ফেলতে চান?", [
      { text: "বাতিল" },
      {
        text: "মুছুন",
        style: "destructive",
        onPress: async () => {
          try {
            await SecureStore.deleteItemAsync("api_key");
            await SecureStore.deleteItemAsync("api_provider");
            await SecureStore.deleteItemAsync("api_model");
            setApiKey("");
          } catch {
            // ignore
          }
        },
      },
    ]);
  };

  return (
    <ScreenContainer style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        {/* Header */}
        <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: 16, paddingVertical: 12 }}>
          <Text style={{ fontSize: 18, fontWeight: "600", color: colors.foreground }}>সেটিংস</Text>
          <Text style={{ fontSize: 14, color: colors.muted }}>AI প্রদানকারী ও API কী কনফিগার করুন</Text>
        </View>

        <View style={{ padding: 16, gap: 16 }}>

          {/* Step 1: Provider */}
          <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: "white", fontSize: 12, fontWeight: "bold" }}>১</Text>
              </View>
              <Text style={{ fontSize: 16, fontWeight: "600", color: colors.foreground }}>AI প্রদানকারী নির্বাচন করুন</Text>
            </View>

            {PROVIDERS.map((p: ProviderInfo) => {
              const active = selectedProvider === p.id;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => handleSelectProvider(p.id)}
                  android_ripple={{ color: "rgba(0,0,0,0.06)" }}
                  style={{
                    borderWidth: 2,
                    borderColor: active ? colors.primary : colors.border,
                    borderRadius: 10,
                    padding: 12,
                    marginBottom: 8,
                    backgroundColor: active ? (colors.primary + "10") : colors.background,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                      <View style={{
                        width: 16, height: 16, borderRadius: 8,
                        borderWidth: 2, borderColor: active ? colors.primary : colors.border,
                        alignItems: "center", justifyContent: "center",
                      }}>
                        {active && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} />}
                      </View>
                      <Text style={{ fontSize: 14, fontWeight: "bold", color: active ? colors.primary : colors.foreground }}>{p.name}</Text>
                    </View>
                    <View style={{ backgroundColor: p.free ? "#dcfce7" : "#fed7aa", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99 }}>
                      <Text style={{ fontSize: 11, fontWeight: "600", color: p.free ? "#15803d" : "#c2410c" }}>{p.freeLabel}</Text>
                    </View>
                  </View>
                  <Text style={{ fontSize: 12, color: colors.muted, marginLeft: 24 }}>{p.description}</Text>
                </Pressable>
              );
            })}
          </View>

          {/* Step 2: Model */}
          <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: "white", fontSize: 12, fontWeight: "bold" }}>২</Text>
              </View>
              <Text style={{ fontSize: 16, fontWeight: "600", color: colors.foreground }}>মডেল নির্বাচন করুন</Text>
            </View>

            {provider.models.map((m) => {
              const active = selectedModel === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setSelectedModel(m.id)}
                  android_ripple={{ color: "rgba(0,0,0,0.06)" }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 12,
                    borderRadius: 8,
                    marginBottom: 8,
                    borderWidth: 1,
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? (colors.primary + "10") : colors.background,
                  }}
                >
                  <View style={{
                    width: 20, height: 20, borderRadius: 10,
                    borderWidth: 2, borderColor: active ? colors.primary : colors.border,
                    alignItems: "center", justifyContent: "center",
                  }}>
                    {active && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />}
                  </View>
                  <Text style={{ fontSize: 14, fontWeight: active ? "600" : "400", color: active ? colors.primary : colors.foreground, flex: 1 }}>
                    {m.label}
                  </Text>
                  {active && <MaterialIcons name="check-circle" size={18} color={colors.primary} />}
                </Pressable>
              );
            })}
          </View>

          {/* Step 3: API Key */}
          <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: "white", fontSize: 12, fontWeight: "bold" }}>৩</Text>
              </View>
              <Text style={{ fontSize: 16, fontWeight: "600", color: colors.foreground }}>API কী দিন</Text>
            </View>

            <Pressable
              onPress={() => Linking.openURL(provider.keyUrl)}
              android_ripple={{ color: "rgba(0,0,0,0.06)" }}
              style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#eff6ff", borderWidth: 1, borderColor: "#bfdbfe", borderRadius: 8, padding: 12, marginBottom: 12 }}
            >
              <MaterialIcons name="open-in-new" size={14} color="#1d4ed8" />
              <Text style={{ fontSize: 12, color: "#1e40af", flex: 1 }}>
                <Text style={{ fontWeight: "bold" }}>বিনামূল্যে কী পেতে: </Text>
                {provider.keyHint}
              </Text>
            </Pressable>

            <TextInput
              value={apiKey}
              onChangeText={setApiKey}
              placeholder="API কী এখানে পেস্ট করুন..."
              placeholderTextColor={colors.muted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              style={{
                backgroundColor: colors.background,
                borderWidth: 1, borderColor: colors.border,
                borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10,
                color: colors.foreground, fontSize: 14, marginBottom: 12,
              }}
              editable={!isLoading}
            />

            <Pressable
              onPress={saveSettings}
              disabled={isLoading || !apiKey.trim()}
              android_ripple={{ color: "rgba(255,255,255,0.2)" }}
              style={{
                backgroundColor: isLoading || !apiKey.trim() ? colors.border : colors.primary,
                borderRadius: 8, paddingVertical: 12,
                flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 8,
              }}
            >
              <MaterialIcons name={isSaved ? "check-circle" : "save"} size={18} color="white" />
              <Text style={{ color: "white", fontWeight: "600", fontSize: 15 }}>
                {isLoading ? "সংরক্ষণ করছে..." : isSaved ? "সংরক্ষিত হয়েছে!" : "সংরক্ষণ করুন"}
              </Text>
            </Pressable>

            {apiKey ? (
              <Pressable
                onPress={clearSettings}
                android_ripple={{ color: "rgba(0,0,0,0.06)" }}
                style={{ borderWidth: 1, borderColor: colors.error, borderRadius: 8, paddingVertical: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}
              >
                <MaterialIcons name="delete-outline" size={16} color={colors.error} />
                <Text style={{ color: colors.error, fontWeight: "600", fontSize: 14 }}>API কী মুছুন</Text>
              </Pressable>
            ) : null}
          </View>

          {/* About */}
          <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <MaterialIcons name="info-outline" size={18} color={colors.primary} />
              <Text style={{ fontSize: 16, fontWeight: "600", color: colors.foreground }}>সম্পর্কে</Text>
            </View>
            <Text style={{ fontSize: 14, color: colors.muted, marginBottom: 4 }}>
              <Text style={{ fontWeight: "600" }}>AI Tutor BD</Text> — বাংলাদেশী শিক্ষার্থীদের জন্য বিনামূল্যে AI সহায়ক।
            </Text>
            <Text style={{ fontSize: 12, color: colors.muted }}>সংস্করণ: 1.1.0</Text>
          </View>

        </View>
      </ScrollView>
    </ScreenContainer>
  );
}


export default function SettingsScreen() {
  const colors = useColors();
  const [apiKey, setApiKey] = useState("");
  const [selectedProvider, setSelectedProvider] = useState<AIProvider>("gemini");
  const [selectedModel, setSelectedModel] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  const provider = PROVIDERS.find((p) => p.id === selectedProvider)!;

  useEffect(() => {
    loadSettings();
  }, []);

  // Reset model to provider default when provider changes
  useEffect(() => {
    setSelectedModel(provider.defaultModel);
    setShowModelPicker(false);
  }, [selectedProvider]);

  const loadSettings = async () => {
    try {
      const savedKey = await SecureStore.getItemAsync("api_key");
      const savedProvider = await SecureStore.getItemAsync("api_provider");
      const savedModel = await SecureStore.getItemAsync("api_model");
      if (savedKey) setApiKey(savedKey);
      if (savedProvider) {
        const p = savedProvider as AIProvider;
        setSelectedProvider(p);
        const info = PROVIDERS.find((x) => x.id === p);
        setSelectedModel(savedModel ?? info?.defaultModel ?? "");
      }
    } catch {
      // ignore
    }
  };

  const saveSettings = async () => {
    if (!apiKey.trim()) {
      Alert.alert("ত্রুটি", "অনুগ্রহ করে একটি API কী প্রবেশ করুন");
      return;
    }
    setIsLoading(true);
    try {
      await aiService.setApiKey(apiKey.trim(), selectedProvider, selectedModel);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3000);
    } catch {
      Alert.alert("ত্রুটি", "API কী সংরক্ষণ করতে ব্যর্থ হয়েছে");
    } finally {
      setIsLoading(false);
    }
  };

  const clearSettings = () => {
    Alert.alert("নিশ্চিত করুন", "আপনার API কী মুছে ফেলতে চান?", [
      { text: "বাতিল" },
      {
        text: "মুছুন",
        style: "destructive",
        onPress: async () => {
          try {
            await SecureStore.deleteItemAsync("api_key");
            await SecureStore.deleteItemAsync("api_provider");
            await SecureStore.deleteItemAsync("api_model");
            setApiKey("");
          } catch {
            // ignore
          }
        },
      },
    ]);
  };

  const renderProviderCard = (p: ProviderInfo) => {
    const active = selectedProvider === p.id;
    return (
      <Pressable
        key={p.id}
        onPress={() => setSelectedProvider(p.id)}
        style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1 }]}
        className={`rounded-xl border-2 p-3 mb-2 ${
          active ? "border-primary bg-primary/5" : "border-border bg-surface"
        }`}
      >
        <View className="flex-row items-center justify-between mb-1">
          <View className="flex-row items-center gap-2 flex-1">
            <View
              className={`w-4 h-4 rounded-full border-2 items-center justify-center ${
                active ? "border-primary" : "border-border"
              }`}
            >
              {active && (
                <View className="w-2 h-2 rounded-full bg-primary" />
              )}
            </View>
            <Text className={`text-sm font-bold ${active ? "text-primary" : "text-foreground"}`}>
              {p.name}
            </Text>
          </View>
          <View
            className={`px-2 py-0.5 rounded-full ${
              p.free ? "bg-green-100" : "bg-orange-100"
            }`}
          >
            <Text className={`text-xs font-semibold ${p.free ? "text-green-700" : "text-orange-700"}`}>
              {p.freeLabel}
            </Text>
          </View>
        </View>
        <Text className="text-xs text-muted ml-6">{p.description}</Text>
      </Pressable>
    );
  };

  return (
    <ScreenContainer className="flex-1 bg-background">
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        {/* Header */}
        <View className="bg-surface border-b border-border px-4 py-3">
          <Text className="text-lg font-semibold text-foreground">সেটিংস</Text>
          <Text className="text-sm text-muted">AI প্রদানকারী ও API কী কনফিগার করুন</Text>
        </View>

        <View className="p-4 gap-5">

          {/* Step 1: Provider Selection */}
          <View className="bg-surface border border-border rounded-xl p-4">
            <View className="flex-row items-center gap-2 mb-3">
              <View className="w-6 h-6 rounded-full bg-primary items-center justify-center">
                <Text className="text-white text-xs font-bold">১</Text>
              </View>
              <Text className="text-base font-semibold text-foreground">AI প্রদানকারী নির্বাচন করুন</Text>
            </View>
            {PROVIDERS.map(renderProviderCard)}
          </View>

          {/* Step 2: Model Selection — always shown */}
          <View className="bg-surface border border-border rounded-xl p-4">
            <View className="flex-row items-center gap-2 mb-3">
              <View className="w-6 h-6 rounded-full bg-primary items-center justify-center">
                <Text className="text-white text-xs font-bold">২</Text>
              </View>
              <Text className="text-base font-semibold text-foreground">মডেল নির্বাচন করুন</Text>
            </View>
            {provider.models.map((m) => {
              const active = selectedModel === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setSelectedModel(m.id)}
                  style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
                  className={`flex-row items-center gap-3 px-3 py-3 rounded-lg mb-2 border ${
                    active ? "border-primary" : "border-border"
                  }`}
                  android_ripple={{ color: "rgba(0,0,0,0.05)" }}
                >
                  <View
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 9,
                      borderWidth: 2,
                      borderColor: active ? colors.primary : colors.border,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {active && (
                      <View
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: 5,
                          backgroundColor: colors.primary,
                        }}
                      />
                    )}
                  </View>
                  <Text
                    style={{ color: active ? colors.primary : colors.foreground }}
                    className="text-sm font-medium flex-1"
                  >
                    {m.label}
                  </Text>
                  {active && (
                    <MaterialIcons name="check-circle" size={18} color={colors.primary} />
                  )}
                </Pressable>
              );
            })}
          </View>

          {/* Step 3: API Key */}
          <View className="bg-surface border border-border rounded-xl p-4">
            <View className="flex-row items-center gap-2 mb-3">
              <View className="w-6 h-6 rounded-full bg-primary items-center justify-center">
                <Text className="text-white text-xs font-bold">৩</Text>
              </View>
              <Text className="text-base font-semibold text-foreground">API কী দিন</Text>
            </View>

            {/* How to get key */}
            <Pressable
              onPress={() => Linking.openURL(provider.keyUrl)}
              style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
              className="flex-row items-center gap-2 bg-blue-50 border border-blue-200 rounded-lg p-3 mb-3"
            >
              <MaterialIcons name="open-in-new" size={14} color="#1d4ed8" />
              <Text className="text-xs text-blue-800 flex-1">
                <Text className="font-bold">বিনামূল্যে কী পেতে: </Text>
                {provider.keyHint}
              </Text>
            </Pressable>

            <TextInput
              value={apiKey}
              onChangeText={setApiKey}
              placeholder="API কী এখানে পেস্ট করুন..."
              placeholderTextColor={colors.muted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              className="bg-background border border-border rounded-lg px-3 py-2.5 text-foreground mb-3"
              editable={!isLoading}
            />

            {/* Save */}
            <Pressable
              onPress={saveSettings}
              disabled={isLoading || !apiKey.trim()}
              style={({ pressed }) => [
                {
                  backgroundColor:
                    isLoading || !apiKey.trim() ? colors.border : colors.primary,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
              className="py-3 rounded-lg flex-row items-center justify-center gap-2 mb-2"
            >
              <MaterialIcons name={isSaved ? "check-circle" : "save"} size={18} color="white" />
              <Text className="text-white font-semibold">
                {isLoading ? "সংরক্ষণ করছে..." : isSaved ? "সংরক্ষিত হয়েছে!" : "সংরক্ষণ করুন"}
              </Text>
            </Pressable>

            {apiKey ? (
              <Pressable
                onPress={clearSettings}
                style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
                className="py-2 rounded-lg flex-row items-center justify-center gap-2 border border-error"
              >
                <MaterialIcons name="delete-outline" size={16} color={colors.error} />
                <Text className="text-error text-sm font-semibold">API কী মুছুন</Text>
              </Pressable>
            ) : null}
          </View>

          {/* About */}
          <View className="bg-surface border border-border rounded-xl p-4">
            <View className="flex-row items-center gap-2 mb-2">
              <MaterialIcons name="info-outline" size={18} color={colors.primary} />
              <Text className="text-base font-semibold text-foreground">সম্পর্কে</Text>
            </View>
            <Text className="text-sm text-muted mb-1">
              <Text className="font-semibold">AI Tutor BD</Text> — বাংলাদেশী শিক্ষার্থীদের জন্য বিনামূল্যে AI সহায়ক।
            </Text>
            <Text className="text-xs text-muted">সংস্করণ: 1.1.0</Text>
          </View>

        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

