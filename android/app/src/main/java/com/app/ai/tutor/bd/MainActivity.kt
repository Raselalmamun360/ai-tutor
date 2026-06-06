package com.app.ai.tutor.bd

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.app.ai.tutor.bd.data.getSubjectInfo
import com.app.ai.tutor.bd.data.local.SecureStorage
import com.app.ai.tutor.bd.ui.ChatViewModel
import com.app.ai.tutor.bd.ui.screens.ChatScreen
import com.app.ai.tutor.bd.ui.screens.DashboardScreen
import com.app.ai.tutor.bd.ui.screens.SettingsScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        setContent {
            MaterialTheme {
                Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                    val navController = rememberNavController()
                    val context = LocalContext.current
                    val secureStorage = remember { SecureStorage(context) }

                    NavHost(navController = navController, startDestination = "dashboard") {

                        composable("dashboard") {
                            DashboardScreen(
                                onNavigateToChat = { classNum, subjectId ->
                                    navController.navigate("chat/$classNum/$subjectId")
                                },
                                onNavigateToSettings = { navController.navigate("settings") }
                            )
                        }

                        composable(
                            route = "chat/{classNum}/{subjectId}",
                            arguments = listOf(
                                navArgument("classNum") { type = NavType.IntType },
                                navArgument("subjectId") { type = NavType.StringType }
                            )
                        ) { backStackEntry ->
                            val classNum = backStackEntry.arguments?.getInt("classNum") ?: 9
                            val subjectId = backStackEntry.arguments?.getString("subjectId") ?: "math"
                            val subjectInfo = getSubjectInfo(classNum, subjectId)

                            // Scope ViewModel to the NavBackStackEntry so it is destroyed on back-press
                            // and a fresh one (loading history from disk) is created on re-entry
                            val chatViewModel: ChatViewModel = viewModel(
                                viewModelStoreOwner = backStackEntry,
                                factory = object : androidx.lifecycle.ViewModelProvider.Factory {
                                    @Suppress("UNCHECKED_CAST")
                                    override fun <T : androidx.lifecycle.ViewModel> create(modelClass: Class<T>): T =
                                        ChatViewModel(secureStorage, context.applicationContext) as T
                                }
                            )

                            ChatScreen(
                                viewModel = chatViewModel,
                                classNum = classNum,
                                subjectId = subjectId,
                                subjectInfo = subjectInfo,
                                onBack = { navController.popBackStack() }
                            )
                        }

                        composable("settings") {
                            SettingsScreen()
                        }
                    }
                }
            }
        }
    }
}
