#include "ble_gatt.h"
#include "config.h"
#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <string.h>

// UUIDs from packages/ble-protocol/src/index.ts — keep in sync!
static const char *UUID_VEHICLE_SERVICE = "0000a001-0000-1000-8000-00805f9b34fb";
static const char *UUID_VEHICLE_STATE = "0000a101-0000-1000-8000-00805f9b34fb";
static const char *UUID_DEVICE_STATUS = "0000a102-0000-1000-8000-00805f9b34fb";
static const char *UUID_NAV_SERVICE = "0000a002-0000-1000-8000-00805f9b34fb";
static const char *UUID_NAV_STATE = "0000a201-0000-1000-8000-00805f9b34fb";
static const char *UUID_COMMAND = "0000a202-0000-1000-8000-00805f9b34fb";
static const char *UUID_INFO_SERVICE = "0000a003-0000-1000-8000-00805f9b34fb";
static const char *UUID_INFOTAINMENT = "0000a301-0000-1000-8000-00805f9b34fb";
static const char *UUID_ASSIST_SERVICE = "0000a004-0000-1000-8000-00805f9b34fb";
static const char *UUID_ASSISTANT = "0000a401-0000-1000-8000-00805f9b34fb";

static BLEServer *server = nullptr;
static BLECharacteristic *vehicleChar = nullptr;
static BLECharacteristic *statusChar = nullptr;
static bool connectedFlag = false;

class ServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer *) override { connectedFlag = true; Serial.println("[ble] central connected"); }
  void onDisconnect(BLEServer *) override { connectedFlag = false; Serial.println("[ble] central disconnected — advertising again"); }
};

static BLECharacteristic *makeChar(BLEService *svc, const char *uuid, uint32_t props) {
  BLECharacteristic *c = svc->createCharacteristic(uuid, props);
  c->addDescriptor(new BLE2902());
  return c;
}

void bleGattInit() {
  BLEDevice::init(DEVICE_NAME);
  server = BLEDevice::createServer();
  server->setCallbacks(new ServerCallbacks());

  BLEService *vehicleSvc = server->createService(UUID_VEHICLE_SERVICE);
  vehicleChar = makeChar(vehicleSvc, UUID_VEHICLE_STATE, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  statusChar = makeChar(vehicleSvc, UUID_DEVICE_STATUS, BLECharacteristic::PROPERTY_READ);
  statusChar->setValue("ok");
  vehicleSvc->start();

  BLEService *navSvc = server->createService(UUID_NAV_SERVICE);
  makeChar(navSvc, UUID_NAV_STATE, BLECharacteristic::PROPERTY_NOTIFY);
  makeChar(navSvc, UUID_COMMAND, BLECharacteristic::PROPERTY_WRITE);
  navSvc->start();

  BLEService *infoSvc = server->createService(UUID_INFO_SERVICE);
  makeChar(infoSvc, UUID_INFOTAINMENT, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_WRITE);
  infoSvc->start();

  BLEService *assistSvc = server->createService(UUID_ASSIST_SERVICE);
  makeChar(assistSvc, UUID_ASSISTANT, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_WRITE);
  assistSvc->start();

  BLEAdvertising *adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(UUID_VEHICLE_SERVICE);
  adv->setScanResponse(true);
  BLEDevice::startAdvertising();
  Serial.println("[ble] advertising as SmartCluster");
}

bool bleConnected() { return connectedFlag; }

void bleGattUpdate(const SensorReadings &r, uint32_t odometerTenthsKm) {
  if (!connectedFlag || vehicleChar == nullptr) return;
  char buf[384];
  // Small JSON packet, protocol v1 — matches decodeVehicleState() in
  // packages/ble-protocol. nulls are emitted for an invalid sensor channel.
  snprintf(buf, sizeof(buf),
    "{\"v\":1,\"speedKmh\":%.0f,\"fuelPercent\":%s,\"batteryPercent\":null,\"batteryVoltage\":%s,"
    "\"odometerKm\":%.1f,\"gear\":\"D\",\"ignitionOn\":true,\"bleConnected\":true,"
    "\"warnings\":[%s],\"dataSource\":\"%s\",\"updatedAt\":%lu}",
    (double)r.speedKmh,
    r.sensorFault ? "null" : "0", // fuel % needs calibration; see sensors.cpp note
    r.sensorFault ? "null" : "0",
    odometerTenthsKm / 10.0,
    r.sensorFault ? "\"sensor-fault\"" : "",
    USE_MOCK_SENSORS ? "simulated" : "esp32",
    (unsigned long)millis());
  // NOTE: fuelPercent/batteryVoltage are real-calibrated fields once
  // config.h calibrations are measured; until then mock mode supplies demo
  // values through the same packet shape with dataSource="simulated".
  if (USE_MOCK_SENSORS) {
    snprintf(buf, sizeof(buf),
      "{\"v\":1,\"speedKmh\":%.0f,\"fuelPercent\":%.0f,\"batteryPercent\":82,\"batteryVoltage\":%.1f,"
      "\"odometerKm\":%.1f,\"gear\":\"D\",\"ignitionOn\":true,\"bleConnected\":true,"
      "\"warnings\":[],\"dataSource\":\"simulated\",\"updatedAt\":%lu}",
      (double)r.speedKmh, (double)r.fuelPercent, (double)r.batteryVoltage,
      odometerTenthsKm / 10.0, (unsigned long)millis());
  }
  vehicleChar->setValue(buf);
  vehicleChar->notify();
  statusChar->setValue(r.sensorFault ? "sensor-fault" : "ok");
}
