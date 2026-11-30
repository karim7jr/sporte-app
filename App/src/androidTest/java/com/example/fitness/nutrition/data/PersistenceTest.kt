package com.example.fitness.nutrition.data

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.example.fitness.data.AppDatabase
import com.example.fitness.nutrition.domain.ActivityLevel
import com.example.fitness.nutrition.domain.Gender
import com.example.fitness.nutrition.domain.Goal
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class PersistenceTest {

    @Test
    fun profileAndMealsSurviveReopen() = runBlocking {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val dbName = "test_persistence.db"
        context.deleteDatabase(dbName)

        try {
            val db = Room.databaseBuilder(context, AppDatabase::class.java, dbName).build()
            try {
                db.profileDao().upsert(sampleProfile())
                db.dailyLogDao().insertMeal(sampleMeal())
            } finally {
                db.close()
            }

            val reopened = Room.databaseBuilder(context, AppDatabase::class.java, dbName).build()
            try {
                assertNotNull(reopened.profileDao().getOnce())
                assertEquals(1, reopened.dailyLogDao().countMeals())
            } finally {
                reopened.close()
            }
        } finally {
            context.deleteDatabase(dbName)
        }
    }

    private fun sampleProfile() = ProfileEntity(
        id = 1,
        gender = Gender.MALE,
        age = 28,
        weightKg = 75.0,
        heightCm = 178.0,
        activity = ActivityLevel.MODERATE,
        goal = Goal.MAINTAIN,
        bmr = 1718,
        tdee = 2663,
        targetKcal = 2663,
        proteinG = 135,
        fatG = 81,
        carbsG = 348
    )

    private fun sampleMeal() = MealEntry(
        name = "Chicken Breast",
        kcal = 450,
        dateEpochDay = 20000L,
        loggedAt = 1_700_000_000_000L
    )
}
