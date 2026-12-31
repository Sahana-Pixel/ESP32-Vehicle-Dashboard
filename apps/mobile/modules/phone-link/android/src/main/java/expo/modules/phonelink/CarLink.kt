package expo.modules.phonelink

import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.content.Context
import android.os.Build
import android.os.Handler
import org.json.JSONObject
import java.util.UUID

/**
 * The background Bluetooth link to the car display (deploy/pi/cluster_ble.py).
 * Everything runs on [handler]. Android allows one Bluetooth step at a time, so steps wait in line,
 * and only the newest version of each kind of information is kept.
 */
@SuppressLint("MissingPermission")
@Suppress("DEPRECATION")
class CarLink(
  private val context: Context,
  private val handler: Handler,
  private val onState: (String) -> Unit,
  private val onReady: () -> Unit,
  private val onAction: (JSONObject) -> Unit
) {
  private var gatt: BluetoothGatt? = null
  private var address = ""
  private var code = ""
  private var linked = false
  private var waits = 0
  private var unlocked = false
  private var busy = false
  private var readWaiting = false
  private var refusals = 0
  private val outbox = LinkedHashMap<String, ByteArray>()
  private val retry = Runnable { connect() }
  private val stuck = Runnable { drop() }
  private val adapter get() = (context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter

  /** Android doesn't say so when Bluetooth is switched off while waiting for the car. */
  private val watch = object : Runnable {
    override fun run() {
      if (gatt != null && adapter?.isEnabled != true) drop()
      // Android sometimes forgets a quiet wait, so an unanswered one is asked for again.
      else if (gatt != null && !linked && ++waits >= 4) { close(); connect() }
      handler.postDelayed(this, 30_000)
    }
  }

  fun start(address: String, code: String) {
    if (address == this.address && code == this.code && gatt != null) return
    stop()
    this.address = address
    this.code = code
    refusals = 0
    if (address.isEmpty() || code.isEmpty()) return onState("off")
    handler.postDelayed(watch, 30_000)
    connect()
  }

  fun stop() {
    handler.removeCallbacks(retry)
    handler.removeCallbacks(watch)
    close()
    address = ""
  }

  /** [key] names the kind of information, so a newer one replaces an older one still waiting. */
  fun send(key: String, packet: JSONObject) {
    if (!unlocked) return
    outbox.remove(key)
    outbox[key] = packet.put("type", "phone").toString().replace("\\/", "/").toByteArray(Charsets.UTF_8)
    next()
  }

  private fun connect() {
    handler.removeCallbacks(retry)
    if (address.isEmpty() || gatt != null) return
    onState("connecting")
    try {
      val radio = adapter
      if (radio == null || !radio.isEnabled) return later()
      // "true" waits quietly until the car is near, which costs almost no battery.
      gatt = radio.getRemoteDevice(address).connectGatt(context, true, callback, BluetoothDevice.TRANSPORT_LE)
      if (gatt == null) later()
    } catch (e: SecurityException) {
      // Nearby devices is not allowed yet. The app's own screens ask for it.
      later()
    } catch (e: IllegalArgumentException) {
      onState("off")
    }
  }

  private fun later() {
    handler.removeCallbacks(retry)
    handler.postDelayed(retry, 10_000)
  }

  private fun close() {
    handler.removeCallbacks(stuck)
    try {
      gatt?.disconnect()
      gatt?.close()
    } catch (e: SecurityException) {
      // Permission was taken away while connected.
    }
    gatt = null
    linked = false
    waits = 0
    unlocked = false
    busy = false
    readWaiting = false
    outbox.clear()
  }

  private fun drop() {
    close()
    onState("connecting")
    later()
  }

  private fun find(id: UUID) = gatt?.getService(SERVICE)?.getCharacteristic(id)

  private fun write(id: UUID, value: ByteArray): Boolean {
    val target = find(id) ?: return false
    val g = gatt ?: return false
    val type = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
    return if (Build.VERSION.SDK_INT >= 33) {
      g.writeCharacteristic(target, value, type) == 0
    } else {
      target.writeType = type
      target.value = value
      g.writeCharacteristic(target)
    }
  }

  /** Starts a step, and drops the link if Android refuses it or never answers. */
  private fun step(start: () -> Boolean) {
    busy = true
    handler.removeCallbacks(stuck)
    handler.postDelayed(stuck, 15_000)
    val started = try { start() } catch (e: SecurityException) { false }
    if (!started) drop()
  }

  private fun next() {
    if (busy || !unlocked) return
    if (readWaiting) {
      readWaiting = false
      return step { find(ACTION)?.let { gatt?.readCharacteristic(it) } == true }
    }
    val key = outbox.keys.firstOrNull() ?: return
    val value = outbox.remove(key) ?: return
    step { write(COMMAND, value) }
  }

  private fun done() {
    handler.removeCallbacks(stuck)
    busy = false
  }

  /**
   * A paired phone remembers the display's services and never asks again, even after they changed.
   * Android has no public way to clear that, so if this one is missing the old list is used.
   */
  private fun forgetServices(g: BluetoothGatt) {
    try {
      g.javaClass.getMethod("refresh").invoke(g)
    } catch (e: ReflectiveOperationException) {
      // Not on this phone.
    }
  }

  private fun unlock() = step { write(CODE, code.toByteArray(Charsets.UTF_8)) }

  private val callback = object : BluetoothGattCallback() {
    private fun on(g: BluetoothGatt, run: () -> Unit) {
      handler.post { if (g === gatt) run() else g.close() }
    }

    override fun onConnectionStateChange(g: BluetoothGatt, status: Int, state: Int) = on(g) {
      if (state == BluetoothProfile.STATE_CONNECTED && status == BluetoothGatt.GATT_SUCCESS) { linked = true; step { g.requestMtu(517) } }
      else if (state == BluetoothProfile.STATE_DISCONNECTED || status != BluetoothGatt.GATT_SUCCESS) drop()
    }

    override fun onMtuChanged(g: BluetoothGatt, mtu: Int, status: Int) = on(g) {
      step {
        forgetServices(g)
        handler.postDelayed({ if (g === gatt && !g.discoverServices()) drop() }, 600)
      }
    }

    override fun onServicesDiscovered(g: BluetoothGatt, status: Int) = on(g) {
      if (find(ACTION) == null) drop() else unlock()
    }

    override fun onCharacteristicWrite(g: BluetoothGatt, c: BluetoothGattCharacteristic, status: Int) = on(g) {
      done()
      if (c.uuid == CODE) {
        if (status == BluetoothGatt.GATT_SUCCESS) {
          // Ask to be told when the car wants something. Everything else follows from there.
          val bell = find(ACTION)
          val switch = bell?.getDescriptor(NOTIFY)
          if (bell == null || switch == null) return@on drop()
          step {
            g.setCharacteristicNotification(bell, true)
            if (Build.VERSION.SDK_INT >= 33) {
              g.writeDescriptor(switch, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE) == 0
            } else {
              switch.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
              g.writeDescriptor(switch)
            }
          }
        } else if (status != REFUSED) {
          // The display closed or restarted meanwhile. That says nothing about the code.
          drop()
        } else if (++refusals >= 2) {
          // Trying a wrong code again and again would lock the phone out.
          close()
          onState("wrong-code")
        } else {
          drop()
        }
      } else {
        next()
      }
    }

    override fun onDescriptorWrite(g: BluetoothGatt, d: BluetoothGattDescriptor, status: Int) = on(g) {
      done()
      if (status != BluetoothGatt.GATT_SUCCESS) return@on drop()
      refusals = 0
      unlocked = true
      onState("online")
      onReady()
      readWaiting = true
      next()
    }

    @Deprecated("Android 13 and newer call this through the new version")
    override fun onCharacteristicChanged(g: BluetoothGatt, c: BluetoothGattCharacteristic) = on(g) {
      readWaiting = true
      next()
    }

    @Deprecated("Android 13 and newer call this through the new version")
    override fun onCharacteristicRead(g: BluetoothGatt, c: BluetoothGattCharacteristic, status: Int) {
      val value = c.value?.toString(Charsets.UTF_8) ?: ""
      on(g) {
        done()
        val action = if (status == BluetoothGatt.GATT_SUCCESS) try { JSONObject(value) } catch (e: Exception) { null } else null
        when {
          action == null -> next()
          // The display restarted and forgot this phone.
          action.optBoolean("locked") -> { unlocked = false; unlock() }
          action.has("do") -> { onAction(action); readWaiting = true; next() }
          else -> next()
        }
      }
    }
  }

  private companion object {
    /** The display's answer to a wrong code: "insufficient authorization". */
    const val REFUSED = 8
    val SERVICE: UUID = UUID.fromString("c1a50001-5c1d-4e6b-9d0a-6e6f76610001")
    val CODE: UUID = UUID.fromString("c1a50002-5c1d-4e6b-9d0a-6e6f76610001")
    val COMMAND: UUID = UUID.fromString("c1a50004-5c1d-4e6b-9d0a-6e6f76610001")
    val ACTION: UUID = UUID.fromString("c1a50005-5c1d-4e6b-9d0a-6e6f76610001")
    val NOTIFY: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
  }
}
