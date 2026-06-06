import { ScrollView, Text, View, FlatList, Pressable } from "react-native";
import { useState, useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { ScreenContainer } from "@/components/screen-container";
import { useColors } from "@/hooks/use-colors";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { NCTB_BOOKS, type Book } from "@/constants/books";

const PROGRESS_KEY = "book_progress";

export default function BooksScreen() {
  const colors = useColors();
  const router = useRouter();
  const [books, setBooks] = useState<Book[]>(NCTB_BOOKS);
  const [selectedClass, setSelectedClass] = useState<number>(6);

  // Load persisted completion state on mount
  useEffect(() => {
    const loadProgress = async () => {
      try {
        const stored = await AsyncStorage.getItem(PROGRESS_KEY);
        if (stored) {
          const completedIds: string[] = JSON.parse(stored);
          setBooks((prev) =>
            prev.map((book) => ({
              ...book,
              completed: completedIds.includes(book.id),
            }))
          );
        }
      } catch {
        // silently ignore
      }
    };
    loadProgress();
  }, []);

  const toggleBookCompletion = async (id: string) => {
    setBooks((prev) => {
      const updated = prev.map((book) =>
        book.id === id ? { ...book, completed: !book.completed } : book
      );
      // persist the new set of completed IDs
      const completedIds = updated.filter((b) => b.completed).map((b) => b.id);
      AsyncStorage.setItem(PROGRESS_KEY, JSON.stringify(completedIds)).catch(() => {});
      return updated;
    });
  };

  const filteredBooks = books.filter((book) => book.class === selectedClass);

  const handleAskAI = (item: Book) => {
    router.push({
      pathname: "/(tabs)/chat",
      params: { subject: item.name, subjectEn: item.subject },
    } as any);
  };

  const renderBook = ({ item }: { item: Book }) => (
    <View className="bg-surface border border-border rounded-lg mb-3 overflow-hidden">
      {/* Completion row */}
      <Pressable
        onPress={() => toggleBookCompletion(item.id)}
        style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
        className="flex-row items-center px-4 py-3"
      >
        <View
          className={`w-6 h-6 rounded border-2 items-center justify-center mr-3 ${
            item.completed ? "bg-success border-success" : "border-border"
          }`}
        >
          {item.completed && (
            <MaterialIcons name="check" size={16} color="white" />
          )}
        </View>
        <View className="flex-1">
          <Text
            className={`text-base font-semibold ${
              item.completed ? "text-muted line-through" : "text-foreground"
            }`}
          >
            {item.name}
          </Text>
          <Text className="text-sm text-muted">{item.subject}</Text>
        </View>
      </Pressable>

      {/* Ask AI button */}
      <Pressable
        onPress={() => handleAskAI(item)}
        style={({ pressed }) => [{ opacity: pressed ? 0.75 : 1 }]}
        className="flex-row items-center gap-2 border-t border-border bg-background px-4 py-2"
      >
        <MaterialIcons name="psychology" size={16} color={colors.primary} />
        <Text className="text-sm font-medium text-primary">
          AI-কে জিজ্ঞাসা করুন
        </Text>
      </Pressable>
    </View>
  );

  return (
    <ScreenContainer className="flex-1 bg-background">
      <View className="flex-1 flex-col">
        {/* Header */}
        <View className="bg-surface border-b border-border px-4 py-3">
          <Text className="text-lg font-semibold text-foreground">NCTB বই</Text>
          <Text className="text-sm text-muted">আপনার পড়াশোনার বই নির্বাচন করুন</Text>
        </View>

        {/* Class Selector */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="bg-surface border-b border-border"
          contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12 }}
        >
          {[6, 7, 8, 9, 10, 11, 12].map((classNum) => (
            <Pressable
              key={classNum}
              onPress={() => setSelectedClass(classNum)}
              style={({ pressed }) => [
                {
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
              className={`px-4 py-2 rounded-full mr-2 border ${
                selectedClass === classNum
                  ? "bg-primary border-primary"
                  : "bg-background border-border"
              }`}
            >
              <Text
                className={`font-semibold ${
                  selectedClass === classNum
                    ? "text-white"
                    : "text-foreground"
                }`}
              >
                Class {classNum}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Books List */}
        <FlatList
          data={filteredBooks}
          renderItem={renderBook}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, flexGrow: 1 }}
          scrollEnabled
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center">
              <MaterialIcons name="library-books" size={48} color={colors.muted} />
              <Text className="mt-4 text-lg text-muted">কোন বই পাওয়া যায়নি</Text>
            </View>
          }
        />

        {/* Progress Summary */}
        <View className="bg-surface border-t border-border px-4 py-3">
          <Text className="text-sm text-muted">
            সম্পন্ন: {books.filter((b) => b.completed).length} / {books.length}
          </Text>
          <View className="w-full h-2 bg-border rounded-full mt-2 overflow-hidden">
            <View
              className="h-full bg-success"
              style={{
                width: `${(books.filter((b) => b.completed).length / books.length) * 100}%`,
              }}
            />
          </View>
        </View>
      </View>
    </ScreenContainer>
  );
}
