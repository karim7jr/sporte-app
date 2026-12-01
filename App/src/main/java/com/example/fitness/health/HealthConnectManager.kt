package com.example.fitness.health

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import org.json.JSONObject
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

data class DailyHealthSummary(
    val dateEpochDay: Long,
    val steps: Long,
    val activeCalories: Long,
    val sleepHours: Double?,
    val latestWeightKg: Double?
) {
    fun toWebBridgeJson(): String {
        return JSONObject().apply {
            put("dateEpochDay", dateEpochDay)
            put("steps", steps)
            put("activeCalories", activeCalories)
            if (sleepHours != null) put("sleepHours", sleepHours)
            if (latestWeightKg != null) put("weightKg", latestWeightKg)
        }.toString()
    }
}

sealed interface HealthConnectAvailability {
    data object Available : HealthConnectAvailability
    data object UpdateRequired : HealthConnectAvailability
    data object Unavailable : HealthConnectAvailability
}

class HealthConnectManager(private val context: Context) {

    val requiredPermissions: Set<String> = setOf(
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
        HealthPermission.getReadPermission(SleepSessionRecord::class),
        HealthPermission.getReadPermission(WeightRecord::class)
    )

    fun checkAvailability(): HealthConnectAvailability {
        return when (HealthConnectClient.getSdkStatus(context, PROVIDER_PACKAGE_NAME)) {
            HealthConnectClient.SDK_AVAILABLE -> HealthConnectAvailability.Available
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED ->
                HealthConnectAvailability.UpdateRequired
            else -> HealthConnectAvailability.Unavailable
        }
    }

    fun buildInstallOrUpdateIntent(): Intent {
        val uriString =
            "market://details?id=$PROVIDER_PACKAGE_NAME&url=healthconnect%3A%2F%2Fonboarding"
        return Intent(Intent.ACTION_VIEW).apply {
            setPackage("com.android.vending")
            data = Uri.parse(uriString)
            putExtra("overlay", true)
            putExtra("callerId", context.packageName)
        }
    }

    suspend fun hasAllPermissions(): Boolean {
        val client = getClientOrNull() ?: return false
        val granted = client.permissionController.getGrantedPermissions()
        return granted.containsAll(requiredPermissions)
    }

    suspend fun readTodaySummary(zoneId: ZoneId = ZoneId.systemDefault()): DailyHealthSummary? {
        val client = getClientOrNull() ?: return null
        val today = LocalDate.now(zoneId)
        val startOfDay = today.atStartOfDay(zoneId).toInstant()
        val now = Instant.now()

        val aggregate = client.aggregate(
            AggregateRequest(
                metrics = setOf(
                    StepsRecord.COUNT_TOTAL,
                    ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL
                ),
                timeRangeFilter = TimeRangeFilter.between(startOfDay, now)
            )
        )

        val steps = aggregate[StepsRecord.COUNT_TOTAL] ?: 0L
        val activeCalories =
            aggregate[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories?.toLong()
                ?: 0L

        val sleepStartWindow = today.minusDays(1).atTime(18, 0).atZone(zoneId).toInstant()
        val sleepResponse = client.readRecords(
            ReadRecordsRequest(
                recordType = SleepSessionRecord::class,
                timeRangeFilter = TimeRangeFilter.between(sleepStartWindow, now)
            )
        )
        val sleepMinutes = sleepResponse.records.sumOf { record ->
            Duration.between(record.startTime, record.endTime).toMinutes().coerceAtLeast(0L)
        }
        val sleepHours = if (sleepMinutes > 0L) {
            Math.round((sleepMinutes / 60.0) * 10.0) / 10.0
        } else {
            null
        }

        val weightWindowStart = today.minusDays(30).atStartOfDay(zoneId).toInstant()
        val weightResponse = client.readRecords(
            ReadRecordsRequest(
                recordType = WeightRecord::class,
                timeRangeFilter = TimeRangeFilter.between(weightWindowStart, now)
            )
        )
        val latestWeightKg = weightResponse.records
            .maxByOrNull { it.time }
            ?.weight
            ?.inKilograms

        return DailyHealthSummary(
            dateEpochDay = today.toEpochDay(),
            steps = steps,
            activeCalories = activeCalories,
            sleepHours = sleepHours,
            latestWeightKg = latestWeightKg
        )
    }

    private fun getClientOrNull(): HealthConnectClient? {
        if (checkAvailability() != HealthConnectAvailability.Available) return null
        return HealthConnectClient.getOrCreate(context)
    }

    companion object {
        const val PROVIDER_PACKAGE_NAME = "com.google.android.apps.healthdata"
    }
}
