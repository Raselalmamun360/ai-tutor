package com.app.ai.tutor.bd.data

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector

data class SubjectInfo(
    val id: String,
    val banglaName: String,
    val englishName: String,
    val icon: ImageVector,
    val color: Color
)

data class ClassLevel(
    val number: Int,
    val banglaOrdinal: String,  // e.g. "ষষ্ঠ"
    val label: String            // e.g. "শ্রেণী ৬"
)

val CLASS_LEVELS = listOf(
    ClassLevel(6,  "ষষ্ঠ",    "শ্রেণী ৬"),
    ClassLevel(7,  "সপ্তম",  "শ্রেণী ৭"),
    ClassLevel(8,  "অষ্টম",   "শ্রেণী ৮"),
    ClassLevel(9,  "নবম",     "শ্রেণী ৯"),
    ClassLevel(10, "দশম",     "শ্রেণী ১০"),
    ClassLevel(11, "একাদশ", "শ্রেণী ১১"),
    ClassLevel(12, "দ্বাদশ", "শ্রেণী ১২"),
)

// ── Common subjects (all classes) ──────────────────────────────────────────────
private val S_BANGLA      = SubjectInfo("bangla",      "বাংলা",                       "Bangla",           Icons.Default.MenuBook,      Color(0xFFFFE0B2))
private val S_ENGLISH     = SubjectInfo("english",     "ইংরেজি",                     "English",          Icons.Default.Language,       Color(0xFFFFF3E0))
private val S_MATH        = SubjectInfo("math",        "গণিত",                        "Mathematics",      Icons.Default.Calculate,      Color(0xFFE3F2FD))
private val S_ICT         = SubjectInfo("ict",         "তথ্য ও যোগাযোগ প্রযুক্তি", "ICT",              Icons.Default.Computer,       Color(0xFFE8EAF6))
private val S_RELIGION    = SubjectInfo("religion",    "ধর্ম ও নৈতিক শিক্ষা",    "Religion",         Icons.Default.AutoAwesome,    Color(0xFFF3E5F5))

// ── Class 6-8 subjects ─────────────────────────────────────────────────────────
private val S_SCIENCE     = SubjectInfo("science",     "বিজ্ঞান",                     "Science",          Icons.Default.Science,        Color(0xFFE8F5E9))
private val S_BD_STUDIES  = SubjectInfo("bd_studies",  "বাংলাদেশ ও বিশ্বপরিচয়",  "Bangladesh Studies",Icons.Default.Public,         Color(0xFFE0F7FA))
private val S_AGRICULTURE = SubjectInfo("agriculture", "কৃষি শিক্ষা",              "Agriculture",      Icons.Default.Eco,            Color(0xFFF1F8E9))
private val S_HOME_SCI    = SubjectInfo("home_sci",    "গার্হস্থ্য বিজ্ঞান",       "Home Science",     Icons.Default.Home,           Color(0xFFFFCCBC))

// ── Class 9-12 Science subjects ────────────────────────────────────────────────
private val S_PHYSICS     = SubjectInfo("physics",     "পদার্থবিজ্ঞান",             "Physics",          Icons.Default.Bolt,           Color(0xFFE8F5E9))
private val S_CHEMISTRY   = SubjectInfo("chemistry",   "রসায়ন",                     "Chemistry",        Icons.Default.Science,        Color(0xFFFCE4EC))
private val S_BIOLOGY     = SubjectInfo("biology",     "জীববিজ্ঞান",               "Biology",          Icons.Default.Biotech,        Color(0xFFE0F2F1))
private val S_HIGHER_MATH = SubjectInfo("higher_math", "উচ্চতর গণিত",           "Higher Math",      Icons.Default.Functions,      Color(0xFFEDE7F6))

// ── Class 9-12 Humanities/Commerce subjects ────────────────────────────────────
private val S_HISTORY     = SubjectInfo("history",     "ইতিহাস ও বিশ্বসভ্যতা",  "History",          Icons.Default.HistoryEdu,     Color(0xFFF3E5F5))
private val S_GEOGRAPHY   = SubjectInfo("geography",   "ভূগোল ও পরিবেশ",         "Geography",        Icons.Default.Map,            Color(0xFFE0F7FA))
private val S_ECONOMICS   = SubjectInfo("economics",   "অর্থনীতি",                  "Economics",        Icons.Default.TrendingUp,     Color(0xFFFFF9C4))
private val S_ACCOUNTING  = SubjectInfo("accounting",  "হিসাববিজ্ঞান",           "Accounting",       Icons.Default.AccountBalance, Color(0xFFFFE0B2))
private val S_BUSINESS    = SubjectInfo("business",    "ব্যবসায় উদ্যোগ",         "Business Studies", Icons.Default.Business,       Color(0xFFE8F5E9))

// ── Class 11-12 only ───────────────────────────────────────────────────────────
private val S_FINANCE     = SubjectInfo("finance",     "ফিন্যান্স ও ব্যাংকিং",  "Finance & Banking", Icons.Default.Payments,      Color(0xFFFFF3E0))
private val S_CIVICS      = SubjectInfo("civics",      "পৌরনীতি ও সুশাসন",      "Civics",           Icons.Default.Policy,         Color(0xFFE3F2FD))
private val S_LOGIC       = SubjectInfo("logic",       "যুক্তিবিদ্যা",             "Logic",            Icons.Default.Psychology,     Color(0xFFEDE7F6))
private val S_SOCIOLOGY   = SubjectInfo("sociology",   "সমাজবিজ্ঞান",           "Sociology",        Icons.Default.Groups,         Color(0xFFFCE4EC))

fun getSubjectsForClass(classNumber: Int): List<SubjectInfo> {
    val common = listOf(S_BANGLA, S_ENGLISH, S_MATH, S_ICT, S_RELIGION)
    return when (classNumber) {
        6, 7, 8 -> common + listOf(S_SCIENCE, S_BD_STUDIES, S_AGRICULTURE, S_HOME_SCI)
        9, 10   -> common + listOf(
            S_PHYSICS, S_CHEMISTRY, S_BIOLOGY, S_HIGHER_MATH,
            S_HISTORY, S_GEOGRAPHY, S_ECONOMICS, S_ACCOUNTING, S_BUSINESS
        )
        11, 12  -> common + listOf(
            S_PHYSICS, S_CHEMISTRY, S_BIOLOGY, S_HIGHER_MATH,
            S_HISTORY, S_GEOGRAPHY, S_ECONOMICS, S_ACCOUNTING,
            S_FINANCE, S_BUSINESS, S_CIVICS, S_LOGIC, S_SOCIOLOGY
        )
        else    -> common
    }
}

fun getSubjectInfo(classNumber: Int, subjectId: String): SubjectInfo? =
    getSubjectsForClass(classNumber).find { it.id == subjectId }

fun getClassLabel(classNumber: Int): String =
    CLASS_LEVELS.find { it.number == classNumber }?.label ?: "শ্রেণী $classNumber"
