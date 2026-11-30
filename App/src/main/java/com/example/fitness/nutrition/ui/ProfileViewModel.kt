package com.example.fitness.nutrition.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.fitness.nutrition.data.ProfileDao
import com.example.fitness.nutrition.data.ProfileEntity
import com.example.fitness.nutrition.domain.ActivityLevel
import com.example.fitness.nutrition.domain.Gender
import com.example.fitness.nutrition.domain.Goal
import com.example.fitness.nutrition.domain.MacroCalculator
import com.example.fitness.nutrition.domain.NutritionCalculator
import com.example.fitness.nutrition.domain.ProfileError
import com.example.fitness.nutrition.domain.ProfileValidator
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject
import kotlin.math.roundToInt

@HiltViewModel
class ProfileViewModel @Inject constructor(
    private val profileDao: ProfileDao
) : ViewModel() {

    private val _errors = MutableStateFlow<Map<String, ProfileError>>(emptyMap())
    val errors: StateFlow<Map<String, ProfileError>> = _errors.asStateFlow()

    val profile: StateFlow<ProfileEntity?> = profileDao.observe()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)

    fun save(
        gender: Gender,
        age: Int,
        weightKg: Double,
        heightCm: Double,
        activity: ActivityLevel,
        goal: Goal
    ) {
        val errs = ProfileValidator.validate(age, weightKg, heightCm)
        _errors.value = errs
        if (errs.isNotEmpty()) return

        val bmr = NutritionCalculator.bmr(gender, weightKg, heightCm, age)
        val tdee = NutritionCalculator.tdee(bmr, activity)
        val target = NutritionCalculator.dailyTarget(tdee, goal)
        val macros = MacroCalculator.split(target, weightKg, goal)

        viewModelScope.launch {
            profileDao.upsert(
                ProfileEntity(
                    id = 1,
                    gender = gender,
                    age = age,
                    weightKg = weightKg,
                    heightCm = heightCm,
                    activity = activity,
                    goal = goal,
                    bmr = bmr.roundToInt(),
                    tdee = tdee.roundToInt(),
                    targetKcal = target.roundToInt(),
                    proteinG = macros.proteinG,
                    fatG = macros.fatG,
                    carbsG = macros.carbsG
                )
            )
        }
    }
}
