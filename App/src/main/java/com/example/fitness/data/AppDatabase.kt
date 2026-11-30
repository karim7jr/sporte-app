package com.example.fitness.data

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.TypeConverter
import androidx.room.TypeConverters
import com.example.fitness.nutrition.data.DailyLogDao
import com.example.fitness.nutrition.data.MealEntry
import com.example.fitness.nutrition.data.ProfileDao
import com.example.fitness.nutrition.data.ProfileEntity
import com.example.fitness.nutrition.data.WeightEntry
import com.example.fitness.nutrition.domain.ActivityLevel
import com.example.fitness.nutrition.domain.Gender
import com.example.fitness.nutrition.domain.Goal
import com.example.fitness.workout.data.ExerciseSetDao
import com.example.fitness.workout.domain.ExerciseSetEntity
import com.example.fitness.workout.domain.WorkoutSessionEntity
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

class NutritionConverters {
    @TypeConverter
    fun fromGender(value: Gender): String = value.name

    @TypeConverter
    fun toGender(value: String): Gender = Gender.valueOf(value)

    @TypeConverter
    fun fromActivityLevel(value: ActivityLevel): String = value.name

    @TypeConverter
    fun toActivityLevel(value: String): ActivityLevel = ActivityLevel.valueOf(value)

    @TypeConverter
    fun fromGoal(value: Goal): String = value.name

    @TypeConverter
    fun toGoal(value: String): Goal = Goal.valueOf(value)
}

@Database(
    entities = [
        ProfileEntity::class,
        MealEntry::class,
        WeightEntry::class,
        WorkoutSessionEntity::class,
        ExerciseSetEntity::class
    ],
    version = 1,
    exportSchema = false
)
@TypeConverters(NutritionConverters::class)
abstract class AppDatabase : RoomDatabase() {
    abstract fun profileDao(): ProfileDao
    abstract fun dailyLogDao(): DailyLogDao
    abstract fun exerciseSetDao(): ExerciseSetDao
}

@Module
@InstallIn(SingletonComponent::class)
object DatabaseModule {

    @Provides
    @Singleton
    fun provideAppDatabase(@ApplicationContext context: Context): AppDatabase =
        Room.databaseBuilder(
            context,
            AppDatabase::class.java,
            "fitness_app.db"
        ).build()

    @Provides
    fun provideProfileDao(db: AppDatabase): ProfileDao = db.profileDao()

    @Provides
    fun provideDailyLogDao(db: AppDatabase): DailyLogDao = db.dailyLogDao()

    @Provides
    fun provideExerciseSetDao(db: AppDatabase): ExerciseSetDao = db.exerciseSetDao()
}
