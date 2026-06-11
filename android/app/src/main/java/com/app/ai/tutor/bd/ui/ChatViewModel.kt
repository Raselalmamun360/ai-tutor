package com.app.ai.tutor.bd.ui

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.app.ai.tutor.bd.data.SubjectInfo
import com.app.ai.tutor.bd.data.api.ChatMessage
import com.app.ai.tutor.bd.data.local.ChatRepository
import com.app.ai.tutor.bd.data.local.SecureStorage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class ChatViewModel(
    private val secureStorage: SecureStorage,
    context: Context
) : ViewModel() {

    val messages = mutableStateListOf<ChatMessage>()
    var isLoading by mutableStateOf(false)
    var isFocusMode by mutableStateOf(false)
        private set

    private val repo = ChatRepository(context)
    private var classNum: Int = 0
    private var subjectId: String = ""
    private var subjectInfo: SubjectInfo? = null
    private var sessionKey: String = ""

    companion object {
        private const val HISTORY_CONTEXT = 10 // last N messages sent to AI for context
    }

    // ── Session init ────────────────────────────────────────────────────────────

    fun initSession(classNum: Int, subjectId: String, info: SubjectInfo?) {
        val newKey = "${classNum}_$subjectId"
        if (newKey == sessionKey) return           // already loaded
        this.classNum = classNum
        this.subjectId = subjectId
        this.subjectInfo = info
        this.sessionKey = newKey
        messages.clear()
        messages.addAll(repo.load(classNum, subjectId))
    }

    fun toggleFocusMode() { isFocusMode = !isFocusMode }

    fun clearHistory() {
        messages.clear()
        repo.clear(classNum, subjectId)
    }

    // ── System prompt ───────────────────────────────────────────────────────────

    private fun buildSystemPrompt(): String {
        val subjectContext = subjectInfo?.let { si ->
            "You are tutoring a Class $classNum student on ${si.englishName} (${si.banglaName}). " +
            "Stay focused ONLY on ${si.englishName} topics following the NCTB Bangladesh Class $classNum curriculum. " +
            "If the student asks about unrelated subjects, kindly remind them to stay focused on ${si.banglaName}."
        } ?: "You are tutoring a student in Bangladesh following the NCTB curriculum."

        return """
            $subjectContext
            
            Salutation & Tone:
            - Start your first response in a session with a warm greeting like "আসসালামু আলাইকুম", "কেমন আছো?", or "প্রিয় শিক্ষার্থী,".
            - Address the student as "তুমি" (you) warmly, like a friendly teacher or mentor.
            - End with encouraging words like "আরও প্রশ্ন থাকলে বলতে পারো" or "মন দিয়ে পড়াশোনা করো".
            
            Explanation Style:
            - Explain clearly and step-by-step. Use simple English and Bengali (বাংলা) together where it helps understanding.
            - Use relatable Bangladeshi examples when possible.
            - For math/science problems: show full working, formula first, then solve.
            - Always encourage the student warmly.
        """.trimIndent()
    }

    // ── Send message ────────────────────────────────────────────────────────────

    private fun persist() {
        if (classNum != 0 && subjectId.isNotEmpty()) {
            repo.save(classNum, subjectId, messages.toList())
        }
    }

    fun sendMessage(text: String) {
        if (text.isBlank()) return
        messages.add(ChatMessage("user", text))
        persist() // save user message immediately

        val provider = secureStorage.getProvider()
        val apiKey = secureStorage.getApiKey(provider)?.trim()
        if (apiKey.isNullOrBlank()) {
            messages.add(ChatMessage("assistant", "⚠️ সেটিংসে গিয়ে $provider API কী সেট করুন।"))
            persist()
            return
        }

        viewModelScope.launch {
            isLoading = true
            try {
                // History = all messages except the one we just added (last N for context)
                val history = messages.dropLast(1).takeLast(HISTORY_CONTEXT)
                val systemPrompt = buildSystemPrompt()

                val response = when (provider) {
                    "gemini" -> callGemini(
                        text, apiKey,
                        secureStorage.getModel(provider, "gemini-2.0-flash"),
                        systemPrompt, history
                    )
                    "groq" -> callOpenAI(
                        text, apiKey,
                        "https://api.groq.com/openai/v1/chat/completions",
                        secureStorage.getModel(provider, "llama-3.1-8b-instant"),
                        systemPrompt, history,
                        mapOf("HTTP-Referer" to "https://ai-tutor-bd.app", "X-Title" to "AI Tutor BD")
                    )
                    "openrouter" -> callOpenAI(
                        text, apiKey,
                        "https://openrouter.ai/api/v1/chat/completions",
                        secureStorage.getModel(provider, "meta-llama/llama-3.1-8b-instruct:free"),
                        systemPrompt, history,
                        mapOf("HTTP-Referer" to "https://ai-tutor-bd.app", "X-Title" to "AI Tutor BD")
                    )
                    "grok" -> callOpenAI(
                        text, apiKey,
                        "https://api.x.ai/v1/chat/completions",
                        "grok-beta", systemPrompt, history
                    )
                    "openai" -> callOpenAI(
                        text, apiKey,
                        "https://api.openai.com/v1/chat/completions",
                        secureStorage.getModel(provider, "gpt-4o-mini"),
                        systemPrompt, history
                    )
                    else -> "অজানা প্রদানকারী।"
                }

                messages.add(ChatMessage("assistant", response))
                persist()
            } catch (e: Exception) {
                messages.add(ChatMessage("assistant", "❌ ত্রুটি: ${e.localizedMessage ?: "সংযোগ বিচ্ছিন্ন"}"))
                persist() // save error too so user messages are not lost
            } finally {
                isLoading = false
            }
        }
    }

    // ── Gemini API ──────────────────────────────────────────────────────────────

    private suspend fun callGemini(
        text: String, apiKey: String, model: String,
        systemPrompt: String, history: List<ChatMessage>
    ): String = withContext(Dispatchers.IO) {
        val conn = (URL("https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent?key=$apiKey")
            .openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            setRequestProperty("Content-Type", "application/json")
            connectTimeout = 30000; readTimeout = 30000; doOutput = true
        }

        val contents = JSONArray()
        history.forEach { msg ->
            val role = if (msg.role == "assistant") "model" else "user"
            contents.put(JSONObject().apply {
                put("role", role)
                put("parts", JSONArray().put(JSONObject().put("text", msg.content)))
            })
        }
        contents.put(JSONObject().apply {
            put("role", "user")
            put("parts", JSONArray().put(JSONObject().put("text", text)))
        })

        val body = JSONObject().apply {
            put("system_instruction", JSONObject().apply {
                put("parts", JSONArray().put(JSONObject().put("text", systemPrompt)))
            })
            put("contents", contents)
            put("generationConfig", JSONObject().apply { put("maxOutputTokens", 2048) })
        }

        try {
            conn.outputStream.use { it.write(body.toString().toByteArray()) }
            val code = conn.responseCode
            val responseText = (if (code == 200) conn.inputStream else conn.errorStream)
                ?.bufferedReader()?.use { it.readText() } ?: "No response"
            if (code != 200) {
                val msg = runCatching { JSONObject(responseText).optJSONObject("error")?.optString("message") ?: responseText }.getOrDefault(responseText)
                throw Exception("Gemini $code: $msg")
            }
            val json = JSONObject(responseText)
            val candidates = json.optJSONArray("candidates")
            if (candidates != null && candidates.length() > 0) {
                val c = candidates.getJSONObject(0)
                if (c.optString("finishReason") == "SAFETY") return@withContext "নিরাপত্তা কারণে উত্তর দেওয়া সম্ভব হয়নি।"
                c.optJSONObject("content")?.optJSONArray("parts")?.getJSONObject(0)?.getString("text")
                    ?: "AI থেকে উত্তর পাওয়া যায়নি।"
            } else "AI থেকে কোন উত্তর পাওয়া যায়নি।"
        } finally { conn.disconnect() }
    }

    // ── OpenAI-compatible API ───────────────────────────────────────────────────

    private suspend fun callOpenAI(
        text: String, apiKey: String, baseUrl: String, model: String,
        systemPrompt: String, history: List<ChatMessage>,
        extraHeaders: Map<String, String> = emptyMap()
    ): String = withContext(Dispatchers.IO) {
        val conn = (URL(baseUrl).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Authorization", "Bearer $apiKey")
            extraHeaders.forEach { (k, v) -> setRequestProperty(k, v) }
            connectTimeout = 30000; readTimeout = 30000; doOutput = true
        }

        val msgs = JSONArray()
        msgs.put(JSONObject().apply { put("role", "system"); put("content", systemPrompt) })
        history.forEach { msg ->
            msgs.put(JSONObject().apply { put("role", msg.role); put("content", msg.content) })
        }
        msgs.put(JSONObject().apply { put("role", "user"); put("content", text) })

        val body = JSONObject().apply {
            put("model", model)
            put("messages", msgs)
            put("max_tokens", 2048)
        }

        try {
            conn.outputStream.use { it.write(body.toString().toByteArray()) }
            val code = conn.responseCode
            val resp = (if (code == 200) conn.inputStream else conn.errorStream)
                ?.bufferedReader()?.use { it.readText() } ?: "No response"
            if (code != 200) {
                val msg = runCatching { JSONObject(resp).optJSONObject("error")?.optString("message") ?: resp }.getOrDefault(resp)
                throw Exception("$model $code: $msg")
            }
            JSONObject(resp).optJSONArray("choices")
                ?.getJSONObject(0)?.getJSONObject("message")?.getString("content")
                ?: "AI থেকে কোন উত্তর পাওয়া যায়নি।"
        } finally { conn.disconnect() }
    }
}
