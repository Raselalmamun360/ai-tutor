import { describe, it, expect, beforeEach, vi } from "vitest";
import { aiService } from "../lib/ai-service";
import type { AIProvider } from "../constants/providers";
import * as SecureStore from "expo-secure-store";

// Mock SecureStore
vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
}));

describe("AI Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should initialize with no API key by default", async () => {
    vi.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
    await aiService.initialize();
    expect(aiService.isConfigured()).toBe(false);
  });

  it("should set API key, provider and model", async () => {
    vi.mocked(SecureStore.setItemAsync).mockResolvedValue(undefined);
    await aiService.setApiKey("test-key-123", "gemini", "gemini-2.0-flash");
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith("api_key", "test-key-123");
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith("api_provider", "gemini");
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith("api_model", "gemini-2.0-flash");
  });

  it("should use provider default model when no model specified", async () => {
    vi.mocked(SecureStore.setItemAsync).mockResolvedValue(undefined);
    await aiService.setApiKey("test-key-123", "groq");
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      "api_model",
      "llama-3.3-70b-versatile"
    );
  });

  it("should return error when API key is not configured", async () => {
    vi.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
    await aiService.initialize();

    const response = await aiService.chat("একটি প্রশ্ন");
    expect(response.error).toBeDefined();
    expect(response.text).toBe("");
  });

  it("should indicate when service is configured", async () => {
    vi.mocked(SecureStore.getItemAsync).mockImplementation((key) => {
      if (key === "api_key") return Promise.resolve("test-key");
      return Promise.resolve(null);
    });

    await aiService.initialize();
    expect(aiService.isConfigured()).toBe(true);
  });

  it("should handle network errors gracefully", async () => {
    vi.mocked(SecureStore.getItemAsync).mockImplementation((key) => {
      if (key === "api_key") return Promise.resolve("invalid-key");
      if (key === "api_provider") return Promise.resolve("gemini");
      return Promise.resolve(null);
    });

    await aiService.initialize();

    global.fetch = vi.fn().mockRejectedValue(new Error("Network error"));

    const response = await aiService.chat("একটি প্রশ্ন");
    expect(response.error).toBeDefined();
    expect(response.error).toContain("উপলব্ধ");
  });

  it("should support all 6 AI providers", async () => {
    const providers: AIProvider[] = [
      "gemini",
      "groq",
      "openrouter",
      "mistral",
      "deepseek",
      "openai",
    ];

    for (const provider of providers) {
      vi.mocked(SecureStore.setItemAsync).mockResolvedValue(undefined);
      await aiService.setApiKey("test-key", provider);
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith("api_provider", provider);
    }
  });

  it("should pass conversation history to chat", async () => {
    vi.mocked(SecureStore.getItemAsync).mockImplementation((key) => {
      if (key === "api_key") return Promise.resolve("test-key");
      if (key === "api_provider") return Promise.resolve("groq");
      return Promise.resolve(null);
    });

    await aiService.initialize();

    const mockResponse = {
      ok: true,
      json: vi.fn().mockResolvedValue({
        choices: [{ message: { content: "গণিতের উত্তর হলো ৪২।" } }],
      }),
    };
    global.fetch = vi.fn().mockResolvedValue(mockResponse);

    const history = [
      { role: "user" as const, text: "গণিত সম্পর্কে জিজ্ঞাসা করছি" },
      { role: "model" as const, text: "অবশ্যই, কী জানতে চান?" },
    ];

    const response = await aiService.chat("২ + ২ = কত?", "Mathematics", history);
    expect(response.text).toBe("গণিতের উত্তর হলো ৪২।");

    const body = JSON.parse(
      (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body
    );
    // Should include system + 2 history messages + 1 user message = 4 total
    expect(body.messages.length).toBe(4);
    expect(body.messages[0].role).toBe("system");
    expect(body.messages[1].content).toBe("গণিত সম্পর্কে জিজ্ঞাসা করছি");
    expect(body.messages[3].content).toBe("২ + ২ = কত?");
  });

  it("should inject subject into system prompt", async () => {
    vi.mocked(SecureStore.getItemAsync).mockImplementation((key) => {
      if (key === "api_key") return Promise.resolve("test-key");
      if (key === "api_provider") return Promise.resolve("openai");
      return Promise.resolve(null);
    });

    await aiService.initialize();

    const mockResponse = {
      ok: true,
      json: vi.fn().mockResolvedValue({
        choices: [{ message: { content: "পদার্থবিজ্ঞানের উত্তর।" } }],
      }),
    };
    global.fetch = vi.fn().mockResolvedValue(mockResponse);

    await aiService.chat("নিউটনের সূত্র কী?", "Physics");

    const body = JSON.parse(
      (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body
    );
    expect(body.messages[0].content).toContain("Physics");
  });

  it("should handle API HTTP error response", async () => {
    vi.mocked(SecureStore.getItemAsync).mockImplementation((key) => {
      if (key === "api_key") return Promise.resolve("bad-key");
      if (key === "api_provider") return Promise.resolve("gemini");
      return Promise.resolve(null);
    });

    await aiService.initialize();

    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: vi.fn().mockResolvedValue({
        error: { message: "API key not valid" },
      }),
    });

    const response = await aiService.chat("প্রশ্ন");
    expect(response.error).toBeDefined();
    expect(response.text).toBe("");
  });
});

