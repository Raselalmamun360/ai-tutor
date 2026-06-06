package com.app.ai.tutor.bd.data.local

import android.content.Context
import android.content.SharedPreferences
import android.util.Log
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

class SecureStorage(context: Context) {
    private var prefs: SharedPreferences? = null

    init {
        try {
            val masterKey = MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()

            prefs = EncryptedSharedPreferences.create(
                context,
                "secure_prefs",
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )
        } catch (e: Exception) {
            Log.e("SecureStorage", "Failed to init encrypted prefs, falling back", e)
            prefs = context.getSharedPreferences("ai_tutor_fallback_prefs", Context.MODE_PRIVATE)
        }
    }

    fun saveApiKey(provider: String, key: String) {
        prefs?.edit()?.putString("api_key_$provider", key)?.apply()
    }

    fun getApiKey(provider: String): String? {
        return prefs?.getString("api_key_$provider", null)
    }

    fun saveProvider(provider: String) {
        prefs?.edit()?.putString("active_provider", provider)?.apply()
    }

    fun getProvider(): String {
        return prefs?.getString("active_provider", "gemini") ?: "gemini"
    }

    fun clearApiKey(provider: String) {
        prefs?.edit()?.remove("api_key_$provider")?.apply()
    }

    fun saveModel(provider: String, model: String) {
        prefs?.edit()?.putString("model_$provider", model)?.apply()
    }

    fun getModel(provider: String, default: String): String {
        return prefs?.getString("model_$provider", default) ?: default
    }
}
