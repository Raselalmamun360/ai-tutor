package com.app.ai.tutor.bd.ui.screens

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Save
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.app.ai.tutor.bd.data.local.SecureStorage

data class ModelOption(val id: String, val label: String)
data class ProviderData(
    val id: String, val label: String,
    val freeLabel: String, val isFree: Boolean,
    val instruction: String, val models: List<ModelOption>
)

val ALL_PROVIDERS = listOf(
    ProviderData("gemini", "Google Gemini", "বিনামূল্যে", true,
        "aistudio.google.com → Get API Key (সম্পূর্ণ বিনামূল্যে)",
        listOf(
            ModelOption("gemini-2.0-flash", "Gemini 2.0 Flash (দ্রুত, প্রস্তাবিত)"),
            ModelOption("gemini-1.5-pro", "Gemini 1.5 Pro (উন্নত)")
        )
    ),
    ProviderData("groq", "Groq", "সম্পূর্ণ বিনামূল্যে", true,
        "console.groq.com → API Keys → Create Key (বিনামূল্যে, অত্যন্ত দ্রুত)",
        listOf(
            ModelOption("llama-3.1-8b-instant", "Llama 3.1 8B Instant (দ্রুত)"),
            ModelOption("llama-3.3-70b-versatile", "Llama 3.3 70B (উন্নত)"),
            ModelOption("gemma2-9b-it", "Gemma 2 9B")
        )
    ),
    ProviderData("openrouter", "OpenRouter", "বিনামূল্যে মডেল আছে", true,
        "openrouter.ai → Keys → Create Key (বিনামূল্যে মডেল বেছে নিন)",
        listOf(
            ModelOption("meta-llama/llama-3.1-8b-instruct:free", "Llama 3.1 8B (বিনামূল্যে)"),
            ModelOption("mistralai/mistral-7b-instruct:free", "Mistral 7B (বিনামূল্যে)"),
            ModelOption("google/gemma-2-9b-it:free", "Gemma 2 9B (বিনামূল্যে)")
        )
    ),
    ProviderData("grok", "Grok (xAI)", "পেইড", false,
        "console.x.ai থেকে API কী সংগ্রহ করুন।",
        listOf(ModelOption("grok-beta", "Grok Beta"))
    ),
    ProviderData("openai", "OpenAI", "পেইড", false,
        "platform.openai.com/api-keys থেকে কী সংগ্রহ করুন।",
        listOf(
            ModelOption("gpt-4o-mini", "GPT-4o Mini (সাশ্রয়ী)"),
            ModelOption("gpt-4o", "GPT-4o (উন্নত)")
        )
    )
)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen() {
    val context = LocalContext.current
    val secureStorage = remember { SecureStorage(context) }

    var refreshTrigger by remember { mutableStateOf(0) }
    var apiProvider by remember { mutableStateOf(secureStorage.getProvider()) }
    val currentProvider = ALL_PROVIDERS.find { it.id == apiProvider } ?: ALL_PROVIDERS[0]

    var selectedModel by remember(apiProvider) {
        val default = currentProvider.models.firstOrNull()?.id ?: ""
        mutableStateOf(secureStorage.getModel(apiProvider, default))
    }

    val savedKey = remember(apiProvider, refreshTrigger) { secureStorage.getApiKey(apiProvider) }
    val isKeySaved = !savedKey.isNullOrBlank()
    var apiKeyInput by remember(apiProvider, refreshTrigger) { mutableStateOf("") }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("সেটিংস", fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
                        Text("AI প্রদানকারী ও API কী কনফিগার করুন", fontSize = 12.sp, color = Color.Gray)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface)
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize()
                .background(MaterialTheme.colorScheme.background)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {

            // ── Step 1: Provider ────────────────────────────────────────────
            StepCard(stepNumber = "১", title = "AI প্রদানকারী নির্বাচন করুন") {
                ALL_PROVIDERS.forEach { provider ->
                    val isSelected = apiProvider == provider.id
                    val hasKey = !secureStorage.getApiKey(provider.id).isNullOrBlank()
                    OutlinedButton(
                        onClick = {
                            apiProvider = provider.id
                            secureStorage.saveProvider(provider.id)
                            val providerData = ALL_PROVIDERS.find { it.id == provider.id }
                            val defaultModel = providerData?.models?.firstOrNull()?.id ?: ""
                            selectedModel = secureStorage.getModel(provider.id, defaultModel)
                        },
                        modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = if (isSelected) MaterialTheme.colorScheme.primary.copy(alpha = 0.08f) else Color.Transparent,
                            contentColor = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
                        ),
                        border = BorderStroke(
                            if (isSelected) 2.dp else 1.dp,
                            if (isSelected) MaterialTheme.colorScheme.primary else Color.LightGray
                        ),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp)
                    ) {
                        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Surface(
                                shape = CircleShape,
                                border = BorderStroke(2.dp, if (isSelected) MaterialTheme.colorScheme.primary else Color.Gray),
                                color = Color.Transparent,
                                modifier = Modifier.size(18.dp)
                            ) {
                                if (isSelected) {
                                    Box(modifier = Modifier.fillMaxSize().padding(4.dp).background(MaterialTheme.colorScheme.primary, CircleShape))
                                }
                            }
                            Spacer(Modifier.width(10.dp))
                            Text(provider.label, fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal, fontSize = 14.sp, modifier = Modifier.weight(1f))
                            Surface(
                                color = if (provider.isFree) Color(0xFFDCFCE7) else Color(0xFFFED7AA),
                                shape = RoundedCornerShape(99.dp)
                            ) {
                                Text(
                                    provider.freeLabel, fontSize = 10.sp, fontWeight = FontWeight.SemiBold,
                                    color = if (provider.isFree) Color(0xFF15803D) else Color(0xFFC2410C),
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                )
                            }
                            if (hasKey) {
                                Spacer(Modifier.width(6.dp))
                                Icon(Icons.Default.CheckCircle, null, tint = Color(0xFF2E7D32), modifier = Modifier.size(16.dp))
                            }
                        }
                    }
                }
            }

            // ── Step 2: Model ───────────────────────────────────────────────
            StepCard(stepNumber = "২", title = "মডেল নির্বাচন করুন") {
                currentProvider.models.forEach { model ->
                    val isSelected = selectedModel == model.id
                    OutlinedButton(
                        onClick = {
                            selectedModel = model.id
                            secureStorage.saveModel(apiProvider, model.id)
                        },
                        modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = if (isSelected) MaterialTheme.colorScheme.primary.copy(alpha = 0.08f) else Color.Transparent,
                            contentColor = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
                        ),
                        border = BorderStroke(
                            if (isSelected) 2.dp else 1.dp,
                            if (isSelected) MaterialTheme.colorScheme.primary else Color.LightGray
                        ),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp)
                    ) {
                        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Surface(
                                shape = CircleShape,
                                border = BorderStroke(2.dp, if (isSelected) MaterialTheme.colorScheme.primary else Color.Gray),
                                color = Color.Transparent,
                                modifier = Modifier.size(18.dp)
                            ) {
                                if (isSelected) {
                                    Box(modifier = Modifier.fillMaxSize().padding(4.dp).background(MaterialTheme.colorScheme.primary, CircleShape))
                                }
                            }
                            Spacer(Modifier.width(10.dp))
                            Text(model.label, fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Normal, fontSize = 13.sp)
                        }
                    }
                }
            }

            // ── Step 3: API Key ─────────────────────────────────────────────
            StepCard(stepNumber = "৩", title = "API কী দিন") {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(containerColor = Color(0xFFEFF6FF)),
                    border = BorderStroke(1.dp, Color(0xFFBFDBFE))
                ) {
                    Row(modifier = Modifier.padding(12.dp), verticalAlignment = Alignment.Top) {
                        Icon(Icons.Default.Info, null, tint = Color(0xFF1D4ED8), modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(8.dp))
                        Text(currentProvider.instruction, fontSize = 12.sp, color = Color(0xFF1E40AF))
                    }
                }
                Spacer(Modifier.height(12.dp))
                if (isKeySaved) {
                    Surface(color = Color(0xFFE8F5E9), shape = RoundedCornerShape(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Row(modifier = Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.CheckCircle, null, tint = Color(0xFF2E7D32))
                            Spacer(Modifier.width(12.dp))
                            Column {
                                Text("${currentProvider.label} কী সেটআপ করা আছে", fontWeight = FontWeight.Bold, color = Color(0xFF1B5E20))
                                Text("আপনার AI টিউটর এখন ব্যবহারের জন্য প্রস্তুত।", fontSize = 12.sp, color = Color(0xFF2E7D32))
                            }
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    OutlinedButton(
                        onClick = {
                            secureStorage.clearApiKey(apiProvider)
                            refreshTrigger++
                            Toast.makeText(context, "কী মুছে ফেলা হয়েছে", Toast.LENGTH_SHORT).show()
                        },
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.Red),
                        border = BorderStroke(1.dp, Color.Red),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Icon(Icons.Default.Delete, null)
                        Spacer(Modifier.width(8.dp))
                        Text("মুছে ফেলুন এবং নতুন কী দিন")
                    }
                } else {
                    OutlinedTextField(
                        value = apiKeyInput, onValueChange = { apiKeyInput = it },
                        modifier = Modifier.fillMaxWidth(),
                        visualTransformation = PasswordVisualTransformation(),
                        placeholder = { Text("এখানে পেস্ট করুন...") },
                        label = { Text("API কী") },
                        shape = RoundedCornerShape(8.dp), singleLine = true
                    )
                    Spacer(Modifier.height(12.dp))
                    Button(
                        onClick = {
                            if (apiKeyInput.trim().isBlank()) {
                                Toast.makeText(context, "অনুগ্রহ করে কী প্রদান করুন", Toast.LENGTH_SHORT).show()
                                return@Button
                            }
                            secureStorage.saveApiKey(apiProvider, apiKeyInput.trim())
                            secureStorage.saveProvider(apiProvider)
                            secureStorage.saveModel(apiProvider, selectedModel)
                            apiKeyInput = ""
                            refreshTrigger++
                            Toast.makeText(context, "সফলভাবে সংরক্ষিত হয়েছে!", Toast.LENGTH_SHORT).show()
                        },
                        modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(8.dp)
                    ) {
                        Icon(Icons.Default.Save, null)
                        Spacer(Modifier.width(8.dp))
                        Text("কী সেভ করুন")
                    }
                }
            }

            // ── Brand & Support ─────────────────────────────────────────────
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, Color(0xFFEEEEEE))
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Info, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(20.dp))
                        Spacer(Modifier.width(10.dp))
                        Text("অ্যাপ সম্পর্কিত", fontSize = 16.sp, fontWeight = FontWeight.Bold)
                    }
                    
                    Spacer(Modifier.height(16.dp))
                    
                    Text(
                        "AI Tutor - বাংলাদেশী শিক্ষার্থীদের জন্য একটি আধুনিক ডিজিটাল অধ্যয়ন কক্ষ। আমরা কৃত্রিম বুদ্ধিমত্তা ব্যবহার করে পড়াশোনাকে আরও সহজ এবং আনন্দদায়ক করার লক্ষ্যে কাজ করছি।",
                        fontSize = 13.sp,
                        lineHeight = 20.sp,
                        color = Color.DarkGray
                    )

                    Spacer(Modifier.height(20.dp))
                    
                    // Support Section
                    Surface(
                        color = Color(0xFFF1F5F9),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Text("সহযোগিতা ও সাহায্যের জন্য", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = Color.Gray)
                            Spacer(Modifier.height(8.dp))
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable {
                                        val url = "https://wa.me/8801318667777"
                                        val i = Intent(Intent.ACTION_VIEW)
                                        i.data = Uri.parse(url)
                                        context.startActivity(i)
                                    }
                            ) {
                                Surface(
                                    color = Color(0xFF25D366),
                                    shape = CircleShape,
                                    modifier = Modifier.size(36.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(Icons.Default.Phone, null, tint = Color.White, modifier = Modifier.size(18.dp))
                                    }
                                }
                                Spacer(Modifier.width(12.dp))
                                Column {
                                    Text("WhatsApp Support", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                    Text("01318667777", fontSize = 13.sp, color = Color.DarkGray)
                                }
                                Spacer(Modifier.weight(1f))
                                Text("চ্যাট করুন", fontSize = 11.sp, color = Color(0xFF25D366), fontWeight = FontWeight.Bold)
                            }
                        }
                    }

                    Spacer(Modifier.height(20.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.Bottom
                    ) {
                        Column(
                            modifier = Modifier.clickable {
                                val i = Intent(Intent.ACTION_VIEW, Uri.parse("https://porio.bd"))
                                context.startActivity(i)
                            }
                        ) {
                            Text("ডেভেলপমেন্ট পার্টনার", fontSize = 11.sp, color = Color.Gray)
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("Porio BD Team", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = MaterialTheme.colorScheme.primary)
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    "porio.bd", 
                                    fontSize = 13.sp, 
                                    color = MaterialTheme.colorScheme.primary,
                                    textDecoration = TextDecoration.Underline
                                )
                            }
                        }
                        Text("v1.0.0", fontSize = 11.sp, color = Color.LightGray, modifier = Modifier.padding(bottom = 2.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun StepCard(stepNumber: String, title: String, content: @Composable ColumnScope.() -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, Color.LightGray)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(bottom = 12.dp)) {
                Surface(shape = CircleShape, color = MaterialTheme.colorScheme.primary, modifier = Modifier.size(26.dp)) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(stepNumber, color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    }
                }
                Spacer(Modifier.width(10.dp))
                Text(title, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
            }
            content()
        }
    }
}
