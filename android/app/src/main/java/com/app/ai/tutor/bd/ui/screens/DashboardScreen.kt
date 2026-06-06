package com.app.ai.tutor.bd.ui.screens

import androidx.compose.animation.*
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.app.ai.tutor.bd.data.*

@OptIn(ExperimentalMaterial3Api::class, ExperimentalAnimationApi::class)
@Composable
fun DashboardScreen(
    onNavigateToChat: (classNum: Int, subjectId: String) -> Unit,
    onNavigateToSettings: () -> Unit
) {
    var selectedClass by remember { mutableStateOf<ClassLevel?>(null) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("ডিজিটাল অধ্যয়ন কক্ষ", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        selectedClass?.let {
                            Text(it.label, fontSize = 12.sp, color = Color.Gray)
                        } ?: Text("শ্রেণী নির্বাচন করুন", fontSize = 12.sp, color = Color.Gray)
                    }
                },
                navigationIcon = {
                    AnimatedVisibility(visible = selectedClass != null) {
                        IconButton(onClick = { selectedClass = null }) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "পেছনে")
                        }
                    }
                },
                actions = {
                    IconButton(onClick = onNavigateToSettings) {
                        Icon(Icons.Default.Settings, contentDescription = "সেটিংস")
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surface)
            )
        }
    ) { padding ->
        AnimatedContent(
            targetState = selectedClass,
            transitionSpec = {
                if (targetState != null) {
                    (slideInHorizontally { it } + fadeIn()) togetherWith
                        (slideOutHorizontally { -it } + fadeOut())
                } else {
                    (slideInHorizontally { -it } + fadeIn()) togetherWith
                        (slideOutHorizontally { it } + fadeOut())
                }
            },
            label = "screen_transition",
            modifier = Modifier.padding(padding)
        ) { cls ->
            if (cls == null) {
                ClassSelectionView(onClassSelected = { selectedClass = it })
            } else {
                SubjectSelectionView(
                    classLevel = cls,
                    onSubjectSelected = { subjectId -> onNavigateToChat(cls.number, subjectId) }
                )
            }
        }
    }
}

// ── Class 6-12 selection grid ─────────────────────────────────────────────────

private val CLASS_COLORS = listOf(
    Color(0xFFE3F2FD), Color(0xFFE8F5E9), Color(0xFFFFF3E0),
    Color(0xFFF3E5F5), Color(0xFFE0F7FA), Color(0xFFFCE4EC), Color(0xFFF1F8E9)
)

@Composable
private fun ClassSelectionView(onClassSelected: (ClassLevel) -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(16.dp)
    ) {
        Text("স্বাগতম!", fontSize = 24.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
        Text("আপনার শ্রেণী বেছে নিন", fontSize = 15.sp, color = Color.Gray,
            modifier = Modifier.padding(bottom = 20.dp))

        LazyVerticalGrid(
            columns = GridCells.Fixed(3),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.weight(1f)
        ) {
            items(CLASS_LEVELS.zip(CLASS_COLORS)) { (cls, color) ->
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(88.dp)
                        .clickable { onClassSelected(cls) },
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = color),
                    elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
                ) {
                    Column(
                        modifier = Modifier.fillMaxSize(),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(cls.banglaOrdinal, fontWeight = FontWeight.Bold, fontSize = 20.sp)
                        Spacer(Modifier.height(2.dp))
                        Text(cls.label, fontSize = 11.sp, color = Color.DarkGray, textAlign = TextAlign.Center)
                    }
                }
            }
        }

        Spacer(Modifier.height(14.dp))

        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = Color(0xFFF1F8E9)),
            shape = RoundedCornerShape(12.dp)
        ) {
            Row(modifier = Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.Lightbulb, null, tint = Color(0xFF33691E))
                Spacer(Modifier.width(10.dp))
                Text(
                    "শ্রেণী বেছে নিলে সেই শ্রেণীর সব বিষয় দেখাবে। " +
                    "প্রতিটি বিষয়ের কথোপকথন আলাদাভাবে সংরক্ষিত হয়।",
                    fontSize = 12.sp, color = Color(0xFF33691E)
                )
            }
        }
    }
}

// ── Subject grid for selected class ──────────────────────────────────────────

@Composable
private fun SubjectSelectionView(
    classLevel: ClassLevel,
    onSubjectSelected: (String) -> Unit
) {
    val subjects = getSubjectsForClass(classLevel.number)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .padding(16.dp)
    ) {
        Text(
            "${classLevel.label}–এর বিষয়সমূহ",
            fontSize = 20.sp, fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.primary
        )
        Text(
            "কোন বিষয়ে সাহায্য দরকার?",
            fontSize = 14.sp, color = Color.Gray,
            modifier = Modifier.padding(bottom = 16.dp)
        )

        LazyVerticalGrid(
            columns = GridCells.Fixed(2),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.weight(1f)
        ) {
            items(subjects) { subject ->
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(100.dp)
                        .clickable { onSubjectSelected(subject.id) },
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = subject.color),
                    elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
                ) {
                    Column(
                        modifier = Modifier.fillMaxSize().padding(8.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(
                            subject.icon, null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(28.dp)
                        )
                        Spacer(Modifier.height(6.dp))
                        Text(
                            subject.banglaName,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 12.sp,
                            textAlign = TextAlign.Center,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }
    }
}
