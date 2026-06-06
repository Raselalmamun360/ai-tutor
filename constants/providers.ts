export type AIProvider =
  | "gemini"
  | "groq"
  | "openrouter"
  | "openai"
  | "deepseek"
  | "mistral";

export type APIFormat = "gemini" | "openai-compatible";

export interface ProviderInfo {
  id: AIProvider;
  name: string;
  description: string;
  /** How to obtain an API key */
  keyUrl: string;
  keyHint: string;
  /** true = completely free or has a permanent free tier */
  free: boolean;
  freeLabel: string;
  format: APIFormat;
  /** Base URL for OpenAI-compatible providers */
  baseUrl?: string;
  /** Default model to use */
  defaultModel: string;
  /** Additional recommended models the user might try */
  models: { id: string; label: string }[];
}

export const PROVIDERS: ProviderInfo[] = [
  {
    id: "gemini",
    name: "Google Gemini",
    description: "Google-এর AI, বিনামূল্যে এবং দ্রুত। শিক্ষার জন্য সেরা পছন্দ।",
    keyUrl: "https://aistudio.google.com/app/apikey",
    keyHint: "aistudio.google.com এ যান → Get API Key",
    free: true,
    freeLabel: "বিনামূল্যে",
    format: "gemini",
    defaultModel: "gemini-2.0-flash",
    models: [
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash (দ্রুত)" },
      { id: "gemini-1.5-pro", label: "Gemini 1.5 Pro (উন্নত)" },
    ],
  },
  {
    id: "groq",
    name: "Groq",
    description: "অত্যন্ত দ্রুত এবং সম্পূর্ণ বিনামূল্যে। Llama 3 মডেল চালায়।",
    keyUrl: "https://console.groq.com/keys",
    keyHint: "console.groq.com → API Keys → Create Key",
    free: true,
    freeLabel: "সম্পূর্ণ বিনামূল্যে",
    format: "openai-compatible",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.1-8b-instant",
    models: [
      { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant (দ্রুত, প্রস্তাবিত)" },
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B (উন্নত)" },
      { id: "gemma2-9b-it", label: "Gemma 2 9B" },
      { id: "llama3-70b-8192", label: "Llama 3 70B" },
    ],
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    description: "একটি কী দিয়ে অনেক AI মডেল ব্যবহার করুন। বিনামূল্যে মডেল পাওয়া যায়।",
    keyUrl: "https://openrouter.ai/keys",
    keyHint: "openrouter.ai → Keys → Create Key",
    free: true,
    freeLabel: "বিনামূল্যে মডেল আছে",
    format: "openai-compatible",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "meta-llama/llama-3.1-8b-instruct:free",
    models: [
      { id: "meta-llama/llama-3.1-8b-instruct:free", label: "Llama 3.1 8B (বিনামূল্যে)" },
      { id: "mistralai/mistral-7b-instruct:free", label: "Mistral 7B (বিনামূল্যে)" },
      { id: "google/gemma-2-9b-it:free", label: "Gemma 2 9B (বিনামূল্যে)" },
      { id: "anthropic/claude-3.5-sonnet", label: "Claude 3.5 Sonnet (পেইড)" },
    ],
  },
  {
    id: "mistral",
    name: "Mistral AI",
    description: "ইউরোপীয় AI, বিনামূল্যে টায়ার সহ। গণিত ও বিজ্ঞানে ভালো।",
    keyUrl: "https://console.mistral.ai/api-keys",
    keyHint: "console.mistral.ai → API Keys",
    free: true,
    freeLabel: "বিনামূল্যে টায়ার",
    format: "openai-compatible",
    baseUrl: "https://api.mistral.ai/v1",
    defaultModel: "mistral-small-latest",
    models: [
      { id: "mistral-small-latest", label: "Mistral Small (বিনামূল্যে)" },
      { id: "mistral-medium-latest", label: "Mistral Medium" },
      { id: "mistral-large-latest", label: "Mistral Large" },
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    description: "অত্যন্ত সাশ্রয়ী মূল্য, উচ্চ মানের AI। গণিতে বিশেষ দক্ষ।",
    keyUrl: "https://platform.deepseek.com/api_keys",
    keyHint: "platform.deepseek.com → API Keys",
    free: false,
    freeLabel: "খুব সস্তা",
    format: "openai-compatible",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    models: [
      { id: "deepseek-chat", label: "DeepSeek Chat" },
      { id: "deepseek-reasoner", label: "DeepSeek Reasoner (গণিত)" },
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    description: "ChatGPT-এর API। সবচেয়ে জনপ্রিয় কিন্তু পেইড।",
    keyUrl: "https://platform.openai.com/api-keys",
    keyHint: "platform.openai.com → API Keys",
    free: false,
    freeLabel: "পেইড",
    format: "openai-compatible",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o Mini (সাশ্রয়ী)" },
      { id: "gpt-4o", label: "GPT-4o (সেরা)" },
      { id: "gpt-3.5-turbo", label: "GPT-3.5 Turbo (পুরনো)" },
    ],
  },
];

export const getProvider = (id: AIProvider): ProviderInfo =>
  PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0];
