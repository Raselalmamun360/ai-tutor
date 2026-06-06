import * as SecureStore from "expo-secure-store";
import { type AIProvider, getProvider } from "@/constants/providers";

export type { AIProvider };

export interface ChatMessage {
  role: "user" | "model";
  text: string;
}

interface AIResponse {
  text: string;
  error?: string;
}

const SYSTEM_PROMPT = `আপনি একজন অভিজ্ঞ বাংলাদেশী শিক্ষক যিনি শিক্ষার্থীদের NCTB পাঠ্যক্রম অনুযায়ী সাহায্য করেন।

নিয়মাবলী:
- সর্বদা বাংলায় উত্তর দিন
- ধাপে ধাপে (step-by-step) ব্যাখ্যা করুন যাতে শিক্ষার্থী সহজে বুঝতে পারে
- প্রয়োজনে উদাহরণ দিন
- জটিল বিষয় সহজ ভাষায় বোঝান
- শিক্ষার্থীকে উৎসাহিত করুন
- শুধুমাত্র শিক্ষা সম্পর্কিত প্রশ্নের উত্তর দিন`;

class AIService {
  private apiKey: string = "";
  private provider: AIProvider = "gemini";
  private model: string = "";

  async initialize() {
    try {
      const key = await SecureStore.getItemAsync("api_key");
      const providerStr = await SecureStore.getItemAsync("api_provider");
      const modelStr = await SecureStore.getItemAsync("api_model");

      if (key) this.apiKey = key;
      if (providerStr) this.provider = providerStr as AIProvider;
      if (modelStr) this.model = modelStr;
    } catch (error) {
      console.error("Error initializing AI service:", error);
    }
  }

  async setApiKey(key: string, provider: AIProvider, model?: string) {
    this.apiKey = key;
    this.provider = provider;
    this.model = model ?? getProvider(provider).defaultModel;

    try {
      await SecureStore.setItemAsync("api_key", key);
      await SecureStore.setItemAsync("api_provider", provider);
      await SecureStore.setItemAsync("api_model", this.model);
    } catch (error) {
      console.error("Error saving API key:", error);
      throw error;
    }
  }

  getActiveModel(): string {
    return this.model || getProvider(this.provider).defaultModel;
  }

  async chat(
    message: string,
    subject?: string,
    history: ChatMessage[] = []
  ): Promise<AIResponse> {
    if (!this.apiKey) {
      return {
        text: "",
        error: "API কী কনফিগার করা হয়নি। সেটিংসে যান এবং আপনার API কী যোগ করুন।",
      };
    }

    const systemPrompt =
      SYSTEM_PROMPT + (subject ? `\n\nবর্তমান বিষয়: ${subject}` : "");

    try {
      const providerInfo = getProvider(this.provider);
      if (providerInfo.format === "gemini") {
        return await this.callGeminiAPI(systemPrompt, message, history);
      } else {
        return await this.callOpenAICompatibleAPI(systemPrompt, message, history);
      }
    } catch (error) {
      console.error("Error calling AI API:", error);
      const msg = error instanceof Error ? error.message.toLowerCase() : "";
      // Network / DNS errors
      if (
        msg.includes("network") ||
        msg.includes("unable to resolve") ||
        msg.includes("no address") ||
        msg.includes("failed to fetch") ||
        msg.includes("network request failed") ||
        msg.includes("enotfound") ||
        msg.includes("timeout")
      ) {
        return {
          text: "",
          error:
            "ইন্টারনেট সংযোগ নেই বা AI সার্ভারে পৌঁছানো যাচ্ছে না।\n\nনিশ্চিত করুন:\n• ফোনের WiFi বা মোবাইল ডেটা চালু আছে\n• সেটিংসে অন্য AI প্রদানকারী ব্যবহার করে দেখুন (যেমন Groq)",
        };
      }
      // Model not found (400 with model-related message)
      if (
        msg.includes("model") ||
        msg.includes("not found") ||
        msg.includes("does not exist") ||
        msg.includes("unknown model")
      ) {
        return {
          text: "",
          error:
            "মডেলটি পাওয়া যায়নি। সেটিংসে গিয়ে অন্য একটি মডেল নির্বাচন করুন।",
        };
      }
      // Auth / key errors
      if (
        msg.includes("401") ||
        msg.includes("403") ||
        msg.includes("api key") ||
        msg.includes("invalid api") ||
        msg.includes("unauthorized") ||
        msg.includes("authentication")
      ) {
        return {
          text: "",
          error:
            "API কী সঠিক নয়। সেটিংসে গিয়ে API কী যাচাই করুন।",
        };
      }
      // Rate limit
      if (msg.includes("429") || msg.includes("quota") || msg.includes("rate limit")) {
        return {
          text: "",
          error:
            "API সীমা শেষ হয়ে গেছে। কিছুক্ষণ পরে আবার চেষ্টা করুন অথবা অন্য প্রদানকারী ব্যবহার করুন।",
        };
      }
      return {
        text: "",
        error: "AI সেবা অস্থায়ীভাবে উপলব্ধ নয়। পরে চেষ্টা করুন।",
      };
    }
  }

  private async callGeminiAPI(
    systemPrompt: string,
    message: string,
    history: ChatMessage[]
  ): Promise<AIResponse> {
    const model = this.getActiveModel();
    const contents = [
      ...history.map((h) => ({
        role: h.role,
        parts: [{ text: h.text }],
      })),
      { role: "user", parts: [{ text: message }] },
    ];

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${this.apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: {
            temperature: 0.7,
            topK: 40,
            topP: 0.95,
            maxOutputTokens: 2048,
          },
        }),
      }
    );

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error?.message || `HTTP ${response.status}`);
    }

    const data = await response.json();
    const text =
      data.candidates?.[0]?.content?.parts?.[0]?.text ||
      "কোন প্রতিক্রিয়া পাওয়া যায়নি";
    return { text };
  }

  private async callOpenAICompatibleAPI(
    systemPrompt: string,
    message: string,
    history: ChatMessage[]
  ): Promise<AIResponse> {
    const providerInfo = getProvider(this.provider);
    const model = this.getActiveModel();

    const historyMessages = history.map((h) => ({
      role: h.role === "model" ? "assistant" : "user",
      content: h.text,
    }));

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${this.apiKey}`,
    };

    // OpenRouter requires a site URL header (can be anything)
    if (this.provider === "openrouter") {
      headers["HTTP-Referer"] = "https://ai-tutor-bd.app";
      headers["X-Title"] = "AI Tutor BD";
    }

    const response = await fetch(`${providerInfo.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          ...historyMessages,
          { role: "user", content: message },
        ],
        temperature: 0.7,
        max_tokens: 2048,
      }),
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(
        err.error?.message || `HTTP ${response.status}`
      );
    }

    const data = await response.json();
    const text =
      data.choices?.[0]?.message?.content || "কোন প্রতিক্রিয়া পাওয়া যায়নি";
    return { text };
  }

  isConfigured(): boolean {
    return !!this.apiKey;
  }

  getProvider(): AIProvider {
    return this.provider;
  }
}

export const aiService = new AIService();

