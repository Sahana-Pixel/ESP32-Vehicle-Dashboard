"""Bluetooth for the car display (BlueZ over D-Bus, Python 3.7).

  To the phone app: a "Car Display" service. The phone writes the 6-digit code,
  then reads the display's state and writes commands. It also writes what the phone's
  own apps are doing, and is told when an action (next song, reply) is waiting for it.
  From the phone itself: its media sound, like a Bluetooth speaker. PulseAudio plays it;
  this file only lets one phone pair, for two minutes after someone taps the button here.
"""
import json
import subprocess
import threading

import dbus
import dbus.mainloop.glib
import dbus.service
from gi.repository import GLib

BLUEZ = "org.bluez"
PROPS = "org.freedesktop.DBus.Properties"
OBJECTS = "org.freedesktop.DBus.ObjectManager"
SERVICE = "c1a50001-5c1d-4e6b-9d0a-6e6f76610001"
CODE_CHAR = "c1a50002-5c1d-4e6b-9d0a-6e6f76610001"
STATE_CHAR = "c1a50003-5c1d-4e6b-9d0a-6e6f76610001"
COMMAND_CHAR = "c1a50004-5c1d-4e6b-9d0a-6e6f76610001"
ACTION_CHAR = "c1a50005-5c1d-4e6b-9d0a-6e6f76610001"
SOUND_FROM = "0000110a-0000-1000-8000-00805f9b34fb"  # a device that can send us its sound
SOUND_SERVICES = ("0000110a", "0000110b", "0000110c", "0000110d", "0000110e")  # sound and its play buttons
PAIR_SECONDS = 120
MAX_VALUE = 512  # the most one Bluetooth characteristic can hold


class NotAllowed(dbus.DBusException):
    _dbus_error_name = "org.bluez.Error.NotAuthorized"


class BadValue(dbus.DBusException):
    _dbus_error_name = "org.bluez.Error.InvalidValueLength"


def pack(state):
    """The state as JSON within MAX_VALUE bytes, shortening the least useful text first."""
    state = dict(state)

    def data():
        return json.dumps(state, ensure_ascii=False, separators=(",", ":")).encode("utf-8")

    for key in ("instruction", "artist", "track", "destination", "text", "query", "place"):
        while len(data()) > MAX_VALUE and state.get(key):
            state[key] = state[key][:-8]
    return data()


class Node(dbus.service.Object):
    """A D-Bus object that only publishes properties."""

    def __init__(self, bus, path, interface, props):
        self.path, self.interface, self.props = path, interface, props
        super().__init__(bus, path)

    @dbus.service.method(PROPS, in_signature="s", out_signature="a{sv}")
    def GetAll(self, interface):
        return self.props if interface == self.interface else {}


class Characteristic(Node):
    def __init__(self, bus, path, service, uuid, flags, read=None, write=None):
        super().__init__(bus, path, "org.bluez.GattCharacteristic1", {
            "Service": dbus.ObjectPath(service), "UUID": uuid, "Flags": dbus.Array(flags, signature="s"),
        })
        self.read, self.write, self.held = read, write, {}

    @dbus.service.method("org.bluez.GattCharacteristic1", in_signature="a{sv}", out_signature="ay")
    def ReadValue(self, options):
        device, offset = str(options.get("device", "")), int(options.get("offset", 0))
        # Long values arrive in several reads, which must all come from the same snapshot.
        if offset == 0 or device not in self.held:
            self.held[device] = self.read(device)
        return dbus.ByteArray(self.held[device][offset:])

    @dbus.service.method("org.bluez.GattCharacteristic1", in_signature="aya{sv}")
    def WriteValue(self, value, options):
        if int(options.get("offset", 0)):
            raise BadValue("send the whole value at once")
        self.write(str(options.get("device", "")), bytes(bytearray(value)))


class Bell(Characteristic):
    """Only says "something is waiting". The phone then reads it, which needs the code."""

    # BlueZ requires these two, but for a paired phone it calls StopNotify when the link drops and
    # not StartNotify when it comes back. So they are not trusted: BlueZ itself knows who listens.
    @dbus.service.method("org.bluez.GattCharacteristic1")
    def StartNotify(self):
        pass

    @dbus.service.method("org.bluez.GattCharacteristic1")
    def StopNotify(self):
        pass

    @dbus.service.signal(PROPS, signature="sa{sv}as")
    def PropertiesChanged(self, interface, changed, gone):
        pass

    def ring(self):
        self.PropertiesChanged(self.interface, {"Value": dbus.ByteArray(b"1")}, [])
        return False


class Application(dbus.service.Object):
    def __init__(self, bus, nodes):
        self.nodes = nodes
        super().__init__(bus, "/cluster")

    @dbus.service.method(OBJECTS, out_signature="a{oa{sa{sv}}}")
    def GetManagedObjects(self):
        return {dbus.ObjectPath(n.path): {n.interface: n.props} for n in self.nodes}


class Advertisement(Node):
    @dbus.service.method("org.bluez.LEAdvertisement1")
    def Release(self):
        pass


class Rejected(dbus.DBusException):
    _dbus_error_name = "org.bluez.Error.Rejected"


class Agent(dbus.service.Object):
    """Answers BlueZ when a phone asks to pair. Registered only while pairing is open."""

    device = None  # the one phone let in this time

    def _only(self, device):
        if self.device not in (None, str(device)):
            raise Rejected("another phone is already pairing")
        self.device = str(device)

    @dbus.service.method("org.bluez.Agent1", in_signature="o")
    def RequestAuthorization(self, device):
        self._only(device)

    @dbus.service.method("org.bluez.Agent1", in_signature="ou")
    def RequestConfirmation(self, device, _number):
        self._only(device)

    @dbus.service.method("org.bluez.Agent1", in_signature="os")
    def AuthorizeService(self, device, uuid):
        self._only(device)
        if not str(uuid).lower().startswith(SOUND_SERVICES):
            raise Rejected("only sound is allowed")

    @dbus.service.method("org.bluez.Agent1")
    def Cancel(self):
        self.device = None

    @dbus.service.method("org.bluez.Agent1")
    def Release(self):
        pass


class Bluetooth:
    """link needs: state() -> dict or None, command(dict) -> bool, check(code) -> "ok" | "wrong" | "locked"."""

    def __init__(self, link):
        self.link = link
        self.allowed = set()
        self.adapter = None
        self.sound = {"state": "none", "name": ""}
        self.sound_path = self.pair_timer = None

    def start(self):
        threading.Thread(target=self._run, daemon=True).start()

    def status(self):
        return {"bluetooth": self.adapter is not None, "phone": bool(self.allowed), "sound": self.sound}

    def pair_sound(self, on):
        GLib.idle_add(self._open_pairing if on else self._close_pairing)

    def forget_sound(self):
        GLib.idle_add(self._forget)

    def switch_sound(self, to_car):
        """Moves the paired phone's sound to this Pi's speaker, or back to the phone. status() shows when it is done."""
        GLib.idle_add(self._switch, to_car)

    # --- phone sound ----------------------------------------------------------
    def _switch(self, to_car):
        def failed(e):
            print("sound: not switched:", e, flush=True)
        if self.sound_path:
            try:
                device = self._iface(self.sound_path, "org.bluez.Device1")
                # Only the sound is joined or left, so the phone app's own link stays up.
                (device.ConnectProfile if to_car else device.DisconnectProfile)(
                    SOUND_FROM, reply_handler=self._tick, error_handler=failed)
            except dbus.DBusException as e:
                failed(e)
        return False

    def _open_pairing(self):
        if self.adapter is None or self.pair_timer is not None:
            return False
        try:
            self.agent.device = None
            manager = self._iface("/org/bluez", "org.bluez.AgentManager1")
            manager.RegisterAgent(self.agent_path, "NoInputNoOutput")
            self.pair_timer = GLib.timeout_add_seconds(PAIR_SECONDS, self._close_pairing)
            manager.RequestDefaultAgent(self.agent_path)
            self._set(self.adapter, "Adapter1", "Alias", "Car Display")
            self._set(self.adapter, "Adapter1", "DiscoverableTimeout", dbus.UInt32(PAIR_SECONDS))
            self._set(self.adapter, "Adapter1", "Discoverable", True)
            self.sound = {"state": "pairing", "name": ""}
        except dbus.DBusException as e:
            print("sound: pairing not opened:", e, flush=True)
            self._close_pairing()
        return False

    def _close_pairing(self):
        if self.pair_timer is not None:
            GLib.source_remove(self.pair_timer)
            self.pair_timer = None
        for undo in (lambda: self._set(self.adapter, "Adapter1", "Discoverable", False),
                     lambda: self._iface("/org/bluez", "org.bluez.AgentManager1").UnregisterAgent(self.agent_path)):
            try:
                undo()
            except (dbus.DBusException, ValueError, TypeError):
                pass  # already closed, or Bluetooth is off
        self._tick()
        return False

    def _forget(self):
        try:
            if self.adapter and self.sound_path:
                self._iface(self.adapter, "org.bluez.Adapter1").RemoveDevice(dbus.ObjectPath(self.sound_path))
        except dbus.DBusException as e:
            print("sound: not forgotten:", e, flush=True)
        self._tick()
        return False

    def _see_sound(self, objects):
        phones = {str(p): i["org.bluez.Device1"] for p, i in objects.items()
                  if "org.bluez.Device1" in i and i["org.bluez.Device1"].get("Paired")
                  and SOUND_FROM in i["org.bluez.Device1"].get("UUIDs", [])}
        playing = {str(i["org.bluez.MediaTransport1"]["Device"]) for i in objects.values() if "org.bluez.MediaTransport1" in i}
        self.sound_path = next((p for p in phones if p in playing), next(iter(phones), None))
        if self.pair_timer is not None:
            self.sound = {"state": "pairing", "name": ""}
        elif self.sound_path:
            self.sound = {"state": "on" if self.sound_path in playing else "paired",
                          "name": str(phones[self.sound_path].get("Alias", "Phone"))[:40]}
        else:
            self.sound = {"state": "none", "name": ""}
        # The sound link can outlive the app's own link, and BlueZ then still says "connected".
        if self.allowed and playing and not self._app_linked():
            self.allowed.clear()
            self.link.phone.clear()

    def _app_linked(self):
        try:
            return " LE " in subprocess.check_output(["hcitool", "con"], timeout=2).decode("ascii", "replace")
        except (OSError, subprocess.SubprocessError):
            return True

    def _paired(self, path):
        """The phone just paired: let it reconnect by itself from now on, and shut the door."""
        if self.pair_timer is None or self.agent.device != path:
            return
        try:
            self._set(path, "Device1", "Trusted", True)
        except dbus.DBusException as e:
            print("sound: not trusted:", e, flush=True)
        self._close_pairing()

    # --- phone side -----------------------------------------------------------
    def _read_state(self, device):
        if device not in self.allowed:
            return b'{"locked":true}'
        state = self.link.state()
        return pack(state) if state is not None else b'{"closed":true}'

    def _read_action(self, device):
        if device not in self.allowed:
            return b'{"locked":true}'
        return pack(self.link.phone.take())

    def _write_code(self, device, value):
        result = self.link.check(value.decode("ascii", "replace").strip())
        if result != "ok":
            self.allowed.discard(device)
            raise NotAllowed(result)
        self.allowed.add(device)

    def _write_command(self, device, value):
        if device not in self.allowed:
            raise NotAllowed("send the code first")
        try:
            body = json.loads(value.decode("utf-8"))
        except ValueError:
            raise BadValue("not JSON")
        if not isinstance(body, dict) or not self.link.command(body):
            raise BadValue("unknown command")

    # --- setup ----------------------------------------------------------------
    def _run(self):
        dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
        self.bus = dbus.SystemBus()
        service = Node(self.bus, "/cluster/service", "org.bluez.GattService1", {"UUID": SERVICE, "Primary": True})
        make = lambda n, uuid, flags, **kw: Characteristic(self.bus, "/cluster/service/c%d" % n, service.path, uuid, flags, **kw)
        bell = Bell(self.bus, "/cluster/service/c3", service.path, ACTION_CHAR, ["read", "notify"], read=self._read_action)
        self.link.phone.wake = lambda: GLib.idle_add(bell.ring)
        self.app = Application(self.bus, [
            service,
            make(0, CODE_CHAR, ["write"], write=self._write_code),
            make(1, STATE_CHAR, ["read"], read=self._read_state),
            make(2, COMMAND_CHAR, ["write"], write=self._write_command),
            bell,
        ])
        self.advert = Advertisement(self.bus, "/cluster/advert", "org.bluez.LEAdvertisement1", {
            "Type": "peripheral", "ServiceUUIDs": dbus.Array([SERVICE], signature="s"), "LocalName": "Car Display",
        })
        self.agent_path = dbus.ObjectPath("/cluster/agent")
        self.agent = Agent(self.bus, self.agent_path)
        self.bus.add_signal_receiver(self._changed, "PropertiesChanged", PROPS, BLUEZ, path_keyword="path")
        self.bus.add_signal_receiver(self._bluez_moved, "NameOwnerChanged", "org.freedesktop.DBus", "org.freedesktop.DBus", arg0=BLUEZ)
        self._tick()
        GLib.timeout_add(1000, self._tick)
        GLib.MainLoop().run()

    def _bluez_moved(self, _name, _old, new):
        """The Bluetooth service stopped or restarted, and forgot us. The next tick publishes again."""
        print("bluetooth:", "started again" if new else "stopped", flush=True)
        self.adapter = None
        self.allowed.clear()
        self.link.phone.clear()

    def _changed(self, interface, changed, _gone, path=None):
        if interface == "org.bluez.Device1" and changed.get("Paired"):
            self._paired(str(path))
        if interface == "org.bluez.Device1" and "Connected" in changed and not changed["Connected"]:
            if str(path) in self.allowed:
                self.allowed.discard(str(path))
                if not self.allowed:
                    self.link.phone.clear()
            for node in self.app.nodes:
                getattr(node, "held", {}).pop(str(path), None)

    def _iface(self, path, name):
        return dbus.Interface(self.bus.get_object(BLUEZ, path, introspect=False), name)

    def _set(self, path, interface, name, value):
        self._iface(path, PROPS).Set("org.bluez." + interface, name, value, signature="ssv")

    def _tick(self):
        try:
            objects = self._iface("/", OBJECTS).GetManagedObjects()
            adapter = next((p for p, i in objects.items() if "org.bluez.GattManager1" in i and i["org.bluez.Adapter1"]["Powered"]), None)
            if adapter != self.adapter:
                self.allowed.clear()
                self.adapter = adapter
                if adapter:
                    self._publish(adapter)
            self._see_sound(objects)
        except dbus.DBusException as e:
            self.adapter = None
            self.sound = {"state": "none", "name": ""}
            print("bluetooth:", e, flush=True)
        return True

    def _call_often(self, adapter):
        """Linux announces only every 1.28 s, so phones are slow to find us. Best effort, until the next boot."""
        where = "/sys/kernel/debug/bluetooth/%s/adv_" % str(adapter).rsplit("/", 1)[-1]
        try:  # in steps of 0.625 ms: 100 to 150 ms
            subprocess.call(["sudo", "-n", "sh", "-c", 'echo 160 > "$1min_interval"; echo 240 > "$1max_interval"', "sh", where],
                            timeout=3, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except (OSError, subprocess.SubprocessError):
            pass

    def _publish(self, adapter):
        self._call_often(adapter)
        def report(what):
            return (lambda: print("bluetooth:", what, "ready", flush=True),
                    lambda e: print("bluetooth:", what, "failed:", e, flush=True))
        for what, name, method, node in (("service", "GattManager1", "RegisterApplication", self.app),
                                         ("advert", "LEAdvertisingManager1", "RegisterAdvertisement", self.advert)):
            ok, failed = report(what)
            path = "/cluster" if node is self.app else node.path
            getattr(self._iface(adapter, "org.bluez." + name), method)(
                dbus.ObjectPath(path), dbus.Dictionary({}, signature="sv"), reply_handler=ok, error_handler=failed)
