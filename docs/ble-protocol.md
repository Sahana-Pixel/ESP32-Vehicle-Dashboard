# BLE GATT protocol (v1)

Canonical contract: `packages/ble-protocol/src/index.ts` (this doc mirrors it;
the docs website `/ble` page renders the same UUIDs from code).
BLE is for small JSON/event payloads only — **never audio** (Bluetooth Classic
A2DP from the Pi handles playback).

## Services & characteristics

| Service | Service UUID | Characteristic | UUID | Properties | Payload |
|---|---|---|---|---|---|
| Vehicle Information | `0000a001-0000-1000-8000-00805f9b34fb` | VehicleState | `…a101…` | READ, NOTIFY | JSON VehicleState ≈1 Hz |
| | | DeviceStatus | `…a102…` | READ | `ok` / `sensor-fault` |
| Navigation | `0000a002-…` | NavigationState | `…a201…` | NOTIFY | JSON NavigationState |
| | | Command | `…a202…` | WRITE | JSON ClusterCommand |
| Infotainment | `0000a003-…` | Infotainment | `…a301…` | READ, WRITE | JSON state / media command |
| AI Assistant | `0000a004-…` | Assistant | `…a401…` | READ, WRITE | status / `{text}` events |

Advertised name: **SmartCluster**. Peripheral: ESP32. Centrals: phone app, Pi.

## Payloads

VehicleState packet (`encodeVehicleState` / `decodeVehicleState`):

```json
{"v":1,"speedKmh":42,"fuelPercent":68,"batteryPercent":82,"batteryVoltage":13.8,
 "odometerKm":12480.6,"gear":"D","ignitionOn":true,"bleConnected":true,
 "warnings":[],"dataSource":"simulated","updatedAt":1733400000000}
```

Rules:

- `v` is the protocol version; decoders **drop** unknown-version or malformed
  packets (return null) instead of crashing.
- `fuelPercent`/`batteryPercent`/`batteryVoltage` may be `null` = unavailable.
  Receivers must show that state; inventing a substitute value is a bug.
- `dataSource` ∈ `simulated|esp32|raspberry-pi|mobile|unavailable` and is
  surfaced in the UI and to the assistant.
- Commands: `{type:"infotainment",command,volume?}`,
  `{type:"navigation",instruction,distanceM?,etaMinutes?,destination?}`,
  `{type:"assistant-wake"}` (encoded with `v:1`).

## Lifecycle, errors, coexistence

1. Peripheral advertises → central connects → subscribes (CCCD) to A101/A201.
2. Disconnect ⇒ cluster flags `ble-disconnected`, keeps last values visibly
   stale-flagged; central reconnects with backoff (bonding once paired).
3. Packets are tiny JSON; no fragmentation protocol needed at our sizes —
   keep payloads < ~400 bytes (ATT MTU negotiation assumed ≥ 512 where the
   stack allows; the Pi/phone stacks negotiate this automatically).
4. **BLE + A2DP:** the Pi radio time-shares BLE and Classic audio. Test under
   real playback; documented fallback is a second USB BT dongle for A2DP.
   Never stream audio over BLE characteristics.
5. Mock transport (`MockBleTransport`) implements the same interface for
   browser simulation/tests, including `simulateDrop()` fault injection.

## Versioning

Bump `PROTOCOL_VERSION` and old decoders reject new packets cleanly — ship
peripheral + centrals together for any breaking change, update this doc + the
`/ble` docs page (which reads UUIDs from code) in the same commit.
