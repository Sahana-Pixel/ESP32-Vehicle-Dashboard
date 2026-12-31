#include "sensors.h"
#include "config.h"
#include <Arduino.h>
#include <math.h>

static float filteredFuelRaw = 0;
static float filteredBattRaw = 0;
static float filteredSpeedRaw = 0;
static bool filtersPrimed = false;

static float applyCalibration(int raw, const Calibration &cal) {
  if (cal.rawMax == cal.rawMin) return cal.valueMin;
  float t = (float)(raw - cal.rawMin) / (float)(cal.rawMax - cal.rawMin);
  if (t < 0.0f) t = 0.0f;
  if (t > 1.0f) t = 1.0f;
  return cal.valueMin + t * (cal.valueMax - cal.valueMin);
}

static float smooth(float prev, int raw) {
  if (!filtersPrimed) return (float)raw;
  return prev + SENSOR_FILTER_ALPHA * ((float)raw - prev);
}

void sensorsInit() {
  analogReadResolution(12);
  analogSetPinAttenuation(PIN_FUEL, ADC_11db);
  analogSetPinAttenuation(PIN_BATTERY, ADC_11db);
  analogSetPinAttenuation(PIN_SPEED, ADC_11db);
  if (!USE_MOCK_SENSORS) {
    filteredFuelRaw = (float)analogRead(PIN_FUEL);
    filteredBattRaw = (float)analogRead(PIN_BATTERY);
    filteredSpeedRaw = (float)analogRead(PIN_SPEED);
    filtersPrimed = true;
  }
}

SensorReadings readSensors() {
  SensorReadings r;
  if (USE_MOCK_SENSORS) {
    // Slowly varying demo signals — clearly not measurements.
    uint32_t t = millis() / 1000;
    r.fuelPercent = 68.0f + 4.0f * sinf((float)t / 45.0f);
    r.batteryVoltage = 13.8f + 0.3f * sinf((float)t / 70.0f);
    r.speedKmh = 42.0f + 8.0f * sinf((float)t / 20.0f);
    r.sensorFault = false;
    return r;
  }

  int fuelRaw = analogRead(PIN_FUEL);
  int battRaw = analogRead(PIN_BATTERY);
  int speedRaw = analogRead(PIN_SPEED);
  filteredFuelRaw = smooth(filteredFuelRaw, fuelRaw);
  filteredBattRaw = smooth(filteredBattRaw, battRaw);
  filteredSpeedRaw = smooth(filteredSpeedRaw, speedRaw);
  filtersPrimed = true;

  r.fuelPercent = applyCalibration((int)(filteredFuelRaw + 0.5f), FUEL_CALIBRATION);
  r.batteryVoltage = applyCalibration((int)(filteredBattRaw + 0.5f), BATTERY_CALIBRATION);
  // No real speed sensor exists yet: 0..200 km/h identity mapping, same
  // UNCALIBRATED caveat as the other channels.
  r.speedKmh = filteredSpeedRaw / (float)ADC_MAX_COUNTS * 200.0f;
  // Rail-stuck ADC counts usually mean a disconnected/shorted input.
  // Only a calibrated channel can fail: the others have no sensor yet.
  r.sensorFault = (FUEL_CALIBRATION.calibrated && fuelRaw <= 2) || (BATTERY_CALIBRATION.calibrated && battRaw <= 2);
  return r;
}
