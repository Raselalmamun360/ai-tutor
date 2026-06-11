package com.app.ai.tutor.bd.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.app.ai.tutor.bd.data.SubjectInfo
import com.app.ai.tutor.bd.data.api.ChatMessage
import com.app.ai.tutor.bd.data.getClassLabel
import com.app.ai.tutor.bd.ui.ChatViewModel
import com.app.ai.tutor.bd.ui.TtsManager

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatScreen(
    viewModel: ChatViewModel,
    classNum: Int,
    subjectId: String,
    subjectInfo: SubjectInfo?,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val ttsManager = remember { TtsManager(context) }

    DisposableEffect(Unit) {
        onDispose {
            ttsManager.shutdown()
        }
    }

    // Load history for this class+subject on first composition
    LaunchedEffect(classNum, subjectId) {
        viewModel.initSession(classNum, subjectId, subjectInfo)
    }

    var inputText by remember { mutableStateOf("") }
    val listState = rememberLazyListState()
    val messages = viewModel.messages
    var showExitDialog by remember { mutableStateOf(false) }
    var showClearDialog by remember { mutableStateOf(false) }

    // Auto-scroll to latest message
    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) listState.animateScrollToItem(messages.size - 1)
    }

    // Intercept back press when focus mode is on
    BackHandler(enabled = viewModel.isFocusMode) {
        showExitDialog = true
    }

    // ── Focus-mode exit dialog ──────────────────────────────────────────────────
    if (showExitDialog) {
        AlertDialog(
            onDismissRequest = { showExitDialog = false },
            icon = { Icon(Icons.Default.Shield, null, tint = Color(0xFFD32F2F)) },
            title = { Text("মনোযোগ মোড চালু আছে!", fontWeight = FontWeight.Bold) },
            text = { Text("আপনি এখন ${subjectInfo?.banglaName ?: "বিষয়"} পড়ছেন। সত্যিই পড়া বন্ধ করতে চান?") },
            confirmButton = {
                TextButton(onClick = { showExitDialog = false; viewModel.toggleFocusMode(); onBack() },
                    colors = ButtonDefaults.textButtonColors(contentColor = Color(0xFFD32F2F))
                ) { Text("হ্যাঁ, ফিরে যান") }
            },
            dismissButton = {
                Button(onClick = { showExitDialog = false }) { Text("না, পড়তে থাকি") }
            }
        )
    }

    // ── Clear history dialog ────────────────────────────────────────────────────
    if (showClearDialog) {
        AlertDialog(
            onDismissRequest = { showClearDialog = false },
            title = { Text("কথোপকথন মুছবেন?") },
            text = { Text("এই বিষয়ের সব কথোপকথনের ইতিহাস মুছে যাবে।") },
            confirmButton = {
                TextButton(onClick = { showClearDialog = false; viewModel.clearHistory() },
                    colors = ButtonDefaults.textButtonColors(contentColor = Color.Red)
                ) { Text("মুছুন") }
            },
            dismissButton = {
                TextButton(onClick = { showClearDialog = false }) { Text("বাতিল") }
            }
        )
    }

    val focusColor = if (viewModel.isFocusMode) Color(0xFFD32F2F) else MaterialTheme.colorScheme.primary

    Scaffold(
        topBar = {
            Column {
                TopAppBar(
                    title = {
                        Column {
                            Text(
                                subjectInfo?.banglaName ?: subjectId,
                                fontSize = 17.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (viewModel.isFocusMode) Color.White else MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                getClassLabel(classNum),
                                fontSize = 12.sp,
                                color = if (viewModel.isFocusMode) Color.White.copy(alpha = 0.8f) else Color.Gray
                            )
                        }
                    },
                    navigationIcon = {
                        IconButton(onClick = { if (viewModel.isFocusMode) showExitDialog = true else onBack() }) {
                            Icon(
                                Icons.AutoMirrored.Filled.ArrowBack,
                                contentDescription = "পেছনে",
                                tint = if (viewModel.isFocusMode) Color.White else LocalContentColor.current
                            )
                        }
                    },
                    actions = {
                        // Focus mode toggle
                        IconButton(onClick = { viewModel.toggleFocusMode() }) {
                            Icon(
                                if (viewModel.isFocusMode) Icons.Default.Shield else Icons.Default.ShieldMoon,
                                contentDescription = "মনোযোগ মোড",
                                tint = if (viewModel.isFocusMode) Color.White else MaterialTheme.colorScheme.primary
                            )
                        }
                        // Clear history
                        IconButton(onClick = { showClearDialog = true }) {
                            Icon(
                                Icons.Default.DeleteSweep,
                                contentDescription = "ইতিহাস মুছুন",
                                tint = if (viewModel.isFocusMode) Color.White else LocalContentColor.current
                            )
                        }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = if (viewModel.isFocusMode) focusColor else MaterialTheme.colorScheme.surface
                    )
                )

                // Focus mode banner
                if (viewModel.isFocusMode) {
                    Surface(color = Color(0xFFB71C1C)) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 16.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center
                        ) {
                            Icon(Icons.Default.Lock, null, tint = Color.White, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                "মনোযোগ মোড চালু — শুধু ${subjectInfo?.banglaName ?: "এই বিষয়"} পড়ুন",
                                color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Medium
                            )
                        }
                    }
                }
            }
        },
        bottomBar = {
            Surface(tonalElevation = 8.dp, shadowElevation = 8.dp) {
                Row(
                    modifier = Modifier
                        .navigationBarsPadding()
                        .imePadding()
                        .padding(12.dp)
                        .fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = inputText,
                        onValueChange = { inputText = it },
                        modifier = Modifier.weight(1f),
                        placeholder = { Text("${subjectInfo?.banglaName ?: "বিষয়"} সম্পর্কে জিজ্ঞাসা করুন...") },
                        shape = RoundedCornerShape(24.dp),
                        maxLines = 4,
                        colors = OutlinedTextFieldDefaults.colors(
                            unfocusedBorderColor = Color.LightGray,
                            focusedBorderColor = focusColor
                        )
                    )
                    Spacer(Modifier.width(8.dp))
                    FilledIconButton(
                        onClick = {
                            if (inputText.isNotBlank()) {
                                viewModel.sendMessage(inputText)
                                inputText = ""
                            }
                        },
                        enabled = !viewModel.isLoading,
                        modifier = Modifier.size(48.dp),
                        colors = IconButtonDefaults.filledIconButtonColors(containerColor = focusColor)
                    ) {
                        if (viewModel.isLoading) {
                            CircularProgressIndicator(Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
                        } else {
                            Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "পাঠান")
                        }
                    }
                }
            }
        }
    ) { padding ->
        LazyColumn(
            state = listState,
            modifier = Modifier
                .padding(padding)
                .fillMaxSize()
                .background(Color(0xFFF8F9FA)),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (messages.isEmpty()) {
                item { WelcomeCard(classNum, subjectInfo) }
            }
            items(messages) { message -> 
                ChatBubble(message, onSpeak = { ttsManager.speak(it) }) 
            }
        }
    }
}

@Composable
private fun WelcomeCard(classNum: Int, subjectInfo: SubjectInfo?) {
    Card(
        modifier = Modifier.fillMaxWidth().padding(top = 24.dp),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = subjectInfo?.color ?: Color(0xFFE3F2FD)),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            subjectInfo?.let {
                Icon(it.icon, null, modifier = Modifier.size(40.dp), tint = MaterialTheme.colorScheme.primary)
                Spacer(Modifier.height(10.dp))
            }
            Text(
                "${getClassLabel(classNum)} – ${subjectInfo?.banglaName ?: "সাধারণ"}",
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.primary
            )
            Spacer(Modifier.height(6.dp))
            Text("যেকোনো প্রশ্ন করুন, আমি সাহায্য করতে এখানে আছি!", fontSize = 14.sp, color = Color.DarkGray)
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.History, null, modifier = Modifier.size(14.dp), tint = Color.Gray)
                Spacer(Modifier.width(4.dp))
                Text("আগের কথোপকথন স্বয়ংক্রিয়ভাবে সংরক্ষিত হয়", fontSize = 12.sp, color = Color.Gray)
            }
        }
    }
}

@Composable
fun ChatBubble(message: ChatMessage, onSpeak: (String) -> Unit) {
    val isUser = message.role == "user"
    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = if (isUser) Alignment.End else Alignment.Start
    ) {
        Surface(
            color = if (isUser) MaterialTheme.colorScheme.primary else Color.White,
            shape = RoundedCornerShape(
                topStart = 16.dp, topEnd = 16.dp,
                bottomStart = if (isUser) 16.dp else 4.dp,
                bottomEnd = if (isUser) 4.dp else 16.dp
            ),
            shadowElevation = 1.dp
        ) {
            Column {
                Text(
                    text = message.content,
                    modifier = Modifier
                        .widthIn(max = 300.dp)
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    color = if (isUser) Color.White else Color.Black,
                    fontSize = 15.sp,
                    lineHeight = 22.sp
                )
                
                if (!isUser) {
                    Row(
                        modifier = Modifier
                            .widthIn(max = 300.dp)
                            .padding(bottom = 8.dp, end = 8.dp),
                        horizontalArrangement = Arrangement.End
                    ) {
                        Button(
                            onClick = { onSpeak(message.content) },
                            modifier = Modifier.height(32.dp),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 0.dp),
                            shape = RoundedCornerShape(16.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.15f),
                                contentColor = MaterialTheme.colorScheme.primary
                            ),
                            elevation = ButtonDefaults.buttonElevation(defaultElevation = 0.dp)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(
                                    Icons.AutoMirrored.Filled.VolumeUp,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(Modifier.width(6.dp))
                                Text(
                                    "শুনুন",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
