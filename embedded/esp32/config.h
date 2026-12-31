#pragma once
#include <stdint.h>

// ---------------------------------------------------------------------------
// Smart Cluster ESP32 configuration.
// Sensor pins/calibration are CONFIGURABLE because the final analog hardware
// is not yet specified. Values marked UNCALIBRATED must be replaced with
// measured references before trusting fuel%/voltage output.
// ---------------------------------------------------------------------------

// False: a channel reports null until its calibration below is measured and
// marked true. True sends made-up values for demos, labelled "simulated".
static const bool USE_MOCK_SENSORS = false;

// Analog input pins (ADC1 — usable with WiFi/BLE). Legacy sketch used these.
static const int PIN_FUEL = 34;
static const int PIN_BATTERY = 35;
static const int PIN_SPEED = 32;

// ESP32 ADC: 12-bit (0..4095). With 11 dB attenuation the usable input
// window is roughly 0..3.1 V — see README before wiring real sensors.
static const int ADC_MAX_COUNTS = 4095;

// Exponential smoothing factor for sensor filtering (0..1, higher = snappier).
static const float SENSOR_FILTER_ALPHA = 0.15f;

struct Calibration {
  int rawMin;       // ADC counts at valueMin
  int rawMax;       // ADC counts at valueMax
  float valueMin;   // engineering value at rawMin
  float valueMax;   // engineering value at rawMax
  bool calibrated;  // MUST be true only after measuring a real sensor
};

// TODO(bench): fill from measured sensor data. Identity mappings below are
// placeholders so the firmware compiles/runs in mock + simulator testing.
static const Calibration FUEL_CALIBRATION = {0, 4095, 0.0f, 100.0f, false};      // UNCALIBRATED
static const Calibration BATTERY_CALIBRATION = {0, 4095, 0.0f, 16.0f, false};    // UNCALIBRATED

static const uint32_t SERIAL_BAUD = 115200;
static const uint32_t SENSOR_PERIOD_MS = 100;   // ADC sampling
static const uint32_t BLE_NOTIFY_PERIOD_MS = 1000; // VehicleState notify cadence

static const char *DEVICE_NAME = "SmartCluster";
