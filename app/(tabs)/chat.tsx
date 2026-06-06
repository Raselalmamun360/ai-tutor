import { Text, TextInput, View, FlatList, Pressable, ActivityIndicator } from "react-native";
import { useState, useRef, useEffect, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { useColors } from "@/hooks/use-colors";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as Haptics from "expo-haptics";
import { aiService, type ChatMessage } from "@/lib/ai-service";

const STORAGE_KEY = "chat_history";
const MAX_STORED_MESSAGES = 60; // keep last 60 messages in storage
const HISTORY_CONTEXT_LIMIT = 10; // send last 10 turns to AI as context

interface Message {
  id: string;
  text: string;
  sender: "user" | "ai";
  timestamp: string; // ISO string for serialization
}

const INITIAL_MESSAGE: Message = {
  id: "welcome",
  text: "আমি আপনার AI টিউটর। আপনার পড়াশোনার যেকোনো প্রশ্ন জিজ্ঞাসা করুন।",
  sender: "ai",
  timestamp: new Date().toISOString(),
};

export default function ChatScreen() {
  const colors = useColors();
  const params = useLocalSearchParams<{ subject?: string; subjectEn?: string }>();
  const [activeSubject, setActiveSubject] = useState<{ name: string; en: string } | null>(null);
  const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE]);
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  // Load persisted messages and initialize AI on mount
  useEffect(() => {
    const init = async () => {
      await aiService.initialize();
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed: Message[] = JSON.parse(stored);
          if (parsed.length > 0) setMessages(parsed);
        }
      } catch {
        // silently use default welcome message
      }
    };
    init();
  }, []);

  // When navigated from books screen, set the active subject
  useEffect(() => {
    if (params.subject && params.subjectEn) {
      setActiveSubject({ name: params.subject, en: params.subjectEn });
    }
  }, [params.subject, params.subjectEn]);

  // Persist messages whenever they change (skip the initial default)
  const persistMessages = useCallback(async (msgs: Message[]) => {
    try {
      const toStore = msgs.slice(-MAX_STORED_MESSAGES);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
    } catch {
      // non-critical — ignore storage errors silently
    }
  }, []);

  // Build the conversation history for AI context (exclude welcome message)
  const buildHistory = (msgs: Message[]): ChatMessage[] => {
    const relevant = msgs
      .filter((m) => m.id !== "welcome")
      .slice(-HISTORY_CONTEXT_LIMIT * 2); // 10 user + 10 ai turns
    return relevant.map((m) => ({
      role: m.sender === "user" ? "user" : "model",
      text: m.text,
    }));
  };

  const handleSendMessage = async () => {
    if (!inputText.trim() || isLoading) return;

    if (!aiService.isConfigured()) {
      const notice: Message = {
        id: Date.now().toString(),
        text: "অনুগ্রহ করে প্রথমে সেটিংসে আপনার API কী যোগ করুন।",
        sender: "ai",
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => {
        const next = [...prev, notice];
        persistMessages(next);
        return next;
      });
      return;
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      text: inputText.trim(),
      sender: "user",
      timestamp: new Date().toISOString(),
    };

    let currentMessages: Message[] = [];
    setMessages((prev) => {
      currentMessages = [...prev, userMessage];
      persistMessages(currentMessages);
      return currentMessages;
    });
    setInputText("");
    setIsLoading(true);

    // Scroll to bottom after user message
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 50);

    try {
      const history = buildHistory(currentMessages);
      const response = await aiService.chat(userMessage.text, activeSubject?.en, history);

      const aiResponse: Message = {
        id: (Date.now() + 1).toString(),
        text: response.error || response.text,
        sender: "ai",
        timestamp: new Date().toISOString(),
      };

      setMessages((prev) => {
        const next = [...prev, aiResponse];
        persistMessages(next);
        return next;
      });

      if (response.error) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch {
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        text: "একটি ত্রুটি ঘটেছে। অনুগ্রহ করে পরে চেষ্টা করুন।",
        sender: "ai",
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => {
        const next = [...prev, errorMessage];
        persistMessages(next);
        return next;
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsLoading(false);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  const handleClearChat = async () => {
    const fresh = [INITIAL_MESSAGE];
    setMessages(fresh);
    await AsyncStorage.removeItem(STORAGE_KEY);
  };

  const renderMessage = ({ item }: { item: Message }) => {
    const isUser = item.sender === "user";
    return (
      <View
        className={`flex-row mb-3 ${isUser ? "justify-end" : "justify-start"}`}
      >
        <View
          className={`max-w-xs rounded-2xl px-4 py-3 ${
            isUser
              ? "bg-primary rounded-br-none"
              : "bg-surface border border-border rounded-bl-none"
          }`}
        >
          <Text
            className={`text-base leading-relaxed ${
              isUser ? "text-white" : "text-foreground"
            }`}
          >
            {item.text}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <ScreenContainer className="flex-1 bg-background">
      <View className="flex-1 flex-col">
        {/* Chat Header */}
        <View className="bg-surface border-b border-border px-4 py-3 flex-row items-center justify-between">
          <View className="flex-1">
            <Text className="text-lg font-semibold text-foreground">AI টিউটর</Text>
            {activeSubject ? (
              <View className="flex-row items-center gap-1 mt-0.5">
                <MaterialIcons name="book" size={13} color={colors.primary} />
                <Text className="text-xs text-primary font-medium">{activeSubject.name}</Text>
                <Pressable
                  onPress={() => setActiveSubject(null)}
                  hitSlop={8}
                >
                  <MaterialIcons name="close" size={13} color={colors.muted} />
                </Pressable>
              </View>
            ) : (
              <Text className="text-sm text-muted">আপনার পড়াশোনার সহায়ক</Text>
            )}
          </View>
          <Pressable
            onPress={handleClearChat}
            style={({ pressed }) => [{ opacity: pressed ? 0.6 : 1 }]}
            className="p-2"
          >
            <MaterialIcons name="delete-outline" size={22} color={colors.muted} />
          </Pressable>
        </View>

        {/* Messages List */}
        <FlatList
          ref={flatListRef}
          data={messages}
          renderItem={renderMessage}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, flexGrow: 1, justifyContent: "flex-end" }}
          scrollEnabled
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        />

        {/* Loading Indicator */}
        {isLoading && (
          <View className="flex-row items-center px-4 pb-2">
            <ActivityIndicator size="small" color={colors.primary} />
            <Text className="ml-2 text-sm text-muted">AI চিন্তা করছে...</Text>
          </View>
        )}

        {/* Input Area */}
        <View className="bg-surface border-t border-border px-4 py-3">
          <View className="flex-row items-center gap-2">
            <TextInput
              value={inputText}
              onChangeText={setInputText}
              placeholder="আপনার প্রশ্ন লিখুন..."
              placeholderTextColor={colors.muted}
              className="flex-1 bg-background border border-border rounded-full px-4 py-3 text-foreground"
              multiline
              maxLength={500}
              editable={!isLoading}
            />
            <Pressable
              onPress={handleSendMessage}
              disabled={!inputText.trim() || isLoading}
              style={({ pressed }) => [
                {
                  backgroundColor: !inputText.trim() || isLoading ? colors.border : colors.primary,
                  opacity: pressed ? 0.8 : 1,
                  transform: [{ scale: pressed ? 0.95 : 1 }],
                },
              ]}
              className="rounded-full p-3"
            >
              <MaterialIcons name="send" size={20} color="white" />
            </Pressable>
          </View>
        </View>
      </View>
    </ScreenContainer>
  );
}
