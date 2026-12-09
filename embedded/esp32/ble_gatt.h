#pragma once
#include "sensors.h"
#include <stdint.h>

// BLE GATT server matching packages/ble-protocol (docs/ble-protocol.md).
// Starts advertising as DEVICE_NAME; vehicle state is notified as a small
// JSON packet (protocol v1) at BLE_NOTIFY_PERIOD_MS cadence.
void bleGattInit();
void bleGattUpdate(const SensorReadings &readings, uint32_t odometerTenthsKm);
bool bleConnected();
