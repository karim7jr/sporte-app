package com.example.fitness.nutrition.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.fitness.nutrition.data.DailyLogDao
import com.example.fitness.nutrition.data.MealEntry
import com.example.fitness.nutrition.data.ProfileDao
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.time.LocalDate
import javax.inject.Inject

@HiltViewModel
class TodayViewModel @Inject constructor(
    private val profileDao: ProfileDao,
    private val logDao: DailyLogDao
) : ViewModel() {

    private val currentDay = MutableStateFlow(LocalDate.now().toEpochDay())

    @OptIn(ExperimentalCoroutinesApi::class)
    val state: StateFlow<TodayState> = currentDay.flatMapLatest { day ->
        combine(
            profileDao.observe(),
            logDao.caloriesFor(day),
            logDao.mealsFor(day)
        ) { profile, consumed, meals ->
            TodayState(
                targetKcal = profile?.targetKcal ?: 0,
                consumedKcal = consumed,
                meals = meals
            )
        }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), TodayState())

    fun refreshDate() {
        val today = LocalDate.now().toEpochDay()
        if (currentDay.value != today) {
            currentDay.value = today
        }
    }

    fun addMeal(name: String, kcal: Int) {
        val cleanName = name.trim()
        if (cleanName.isEmpty() || kcal <= 0) return

        val today = LocalDate.now().toEpochDay()
        currentDay.value = today

        viewModelScope.launch {
            logDao.insertMeal(
                MealEntry(
                    name = cleanName,
                    kcal = kcal,
                    dateEpochDay = today,
                    loggedAt = System.currentTimeMillis()
                )
            )
        }
    }

    fun deleteMeal(mealId: Long) {
        viewModelScope.launch {
            logDao.deleteMealById(mealId)
        }
    }
}

data class TodayState(
    val targetKcal: Int = 0,
    val consumedKcal: Int = 0,
    val meals: List<MealEntry> = emptyList()
)
