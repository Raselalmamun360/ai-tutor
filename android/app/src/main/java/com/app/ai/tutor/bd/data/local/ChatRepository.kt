package com.app.ai.tutor.bd.data.local

import android.content.Context
import com.app.ai.tutor.bd.data.api.ChatMessage
import org.json.JSONArray
import org.json.JSONObject

/**
 * Persists chat history per class+subject using SharedPreferences (JSON).
 * Stores up to MAX_STORED messages per subject key.
 */
class ChatRepository(context: Context) {

    private val prefs = context.getSharedPreferences("chat_history_v1", Context.MODE_PRIVATE)

    companion object {
        private const val MAX_STORED = 60
    }

    private fun key(classNum: Int, subjectId: String) = "c${classNum}_$subjectId"

    fun save(classNum: Int, subjectId: String, messages: List<ChatMessage>) {
        val arr = JSONArray()
        messages.takeLast(MAX_STORED).forEach { msg ->
            arr.put(JSONObject().apply {
                put("role", msg.role)
                put("content", msg.content)
                put("ts", msg.timestamp)
            })
        }
        prefs.edit().putString(key(classNum, subjectId), arr.toString()).apply()
    }

    fun load(classNum: Int, subjectId: String): List<ChatMessage> {
        val json = prefs.getString(key(classNum, subjectId), null) ?: return emptyList()
        return try {
            val arr = JSONArray(json)
            (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                ChatMessage(
                    role = o.getString("role"),
                    content = o.getString("content"),
                    timestamp = o.optLong("ts", System.currentTimeMillis())
                )
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun clear(classNum: Int, subjectId: String) {
        prefs.edit().remove(key(classNum, subjectId)).apply()
    }

    /** Returns true if any history exists for this key */
    fun hasHistory(classNum: Int, subjectId: String): Boolean =
        prefs.contains(key(classNum, subjectId))
}
