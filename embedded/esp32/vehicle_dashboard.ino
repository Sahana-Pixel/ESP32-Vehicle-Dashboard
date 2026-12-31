// Smart Automotive Cluster — ESP32 sensor/BLE node (modular firmware).
//
// Reads analog vehicle sensors (config.h), filters them, and notifies a
// compact VehicleState JSON over BLE GATT 1x/s. The Raspberry Pi dashboard
// and Android app consume it through the shared protocol in
// packages/ble-protocol (docs/ble-protocol.md).
//
// The original standalone OLED sketch remains untouched at the repo root
// (vehicle_dashboard.ino) as the ESP32+OLED fallback demo.
//
// Build/flash: see embedded/esp32/README.md and docs/esp32-setup.md.
#include <Arduino.h>
#include "config.h"
#include "sensors.h"
#include "ble_gatt.h"

static uint32_t lastSensorMs = 0;
static uint32_t lastNotifyMs = 0;
static uint32_t odometerTenthsKm = 0; // distance since power-on (tenths of km)
static SensorReadings readings = {0, 0, 0, false};

void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(300);
  Serial.println();
  Serial.println("[cluster] ESP32 sensor node booting");
  Serial.print("[cluster] mock sensors: ");
  Serial.println(USE_MOCK_SENSORS ? "ON (demo values)" : "OFF (real ADC)");

  sensorsInit();
  bleGattInit();

  readings = readSensors();
  Serial.println("[cluster] ready — advertising SmartCluster over BLE");
}

void loop() {
  uint32_t now = millis();

  if (now - lastSensorMs >= SENSOR_PERIOD_MS) {
    lastSensorMs = now;
    readings = readSensors();
    // Demo only until a speed sensor exists: integrate odometer from speed (km/h * s -> tenths of km).
    if (USE_MOCK_SENSORS) odometerTenthsKm += (uint32_t)(readings.speedKmh * (SENSOR_PERIOD_MS / 1000.0f) * 100.0f / 3600.0f * 10.0f);
    Serial.printf("[sensors] fuel=%.1f%% batt=%.2fV speed=%.0f km/h fault=%d ble=%d\n",
                  readings.fuelPercent, readings.batteryVoltage, readings.speedKmh,
                  readings.sensorFault ? 1 : 0, bleConnected() ? 1 : 0);
  }

  if (now - lastNotifyMs >= BLE_NOTIFY_PERIOD_MS) {
    lastNotifyMs = now;
    bleGattUpdate(readings, odometerTenthsKm);
  }

  delay(10);
}
