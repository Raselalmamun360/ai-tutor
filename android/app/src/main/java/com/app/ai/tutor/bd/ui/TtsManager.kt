package com.app.ai.tutor.bd.ui

import android.content.Context
import android.speech.tts.TextToSpeech
import android.util.Log
import java.util.*

class TtsManager(context: Context) {
    private var tts: TextToSpeech? = null
    private var isReady = false

    init {
        tts = TextToSpeech(context) { status ->
            if (status == TextToSpeech.SUCCESS) {
                // Try to set Bengali (Bangladesh) first
                val result = tts?.setLanguage(Locale("bn", "BD"))
                if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
                    // Fallback to English if Bengali is not available
                    tts?.setLanguage(Locale.US)
                    Log.e("TTS", "Bengali not supported, falling back to English")
                }
                isReady = true
            } else {
                Log.e("TTS", "Initialization failed")
            }
        }
    }

    private fun cleanTextForTts(text: String): String {
        return text
            .replace(Regex("[*#_~]"), "") // Remove common Markdown symbols
            .replace(Regex("\\s+"), " ")   // Replace multiple spaces/newlines with single space
            .replace("- ", ", ")           // Replace bullet points with a comma pause
            .trim()
    }

    fun speak(text: String) {
        if (isReady) {
            val cleanedText = cleanTextForTts(text)
            tts?.speak(cleanedText, TextToSpeech.QUEUE_FLUSH, null, null)
        }
    }

    fun stop() {
        tts?.stop()
    }

    fun shutdown() {
        tts?.shutdown()
    }
}
