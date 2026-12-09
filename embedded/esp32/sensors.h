#pragma once
#include <stdint.h>

struct SensorReadings {
  float fuelPercent;    // 0..100 (from calibration mapping)
  float batteryVoltage; // volts at the sensor terminals (post-divider, pre-calibration units may differ)
  float speedKmh;       // 0..200 placeholder mapping until a real speed input exists
  bool sensorFault;     // true when readings are invalid/unavailable
};

// Reads ADC pins (or mock generators), applies exponential filtering and the
// calibration mapping from config.h. Safe to call every SENSOR_PERIOD_MS.
SensorReadings readSensors();

void sensorsInit();
