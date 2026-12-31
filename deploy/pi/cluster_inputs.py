"""Fuel and battery readings from the Arduino Uno on USB (embedded/arduino-uno/car_inputs).

The Uno sends "CAR <fuel> <battery>", each 0 to 1023, or -1 when nothing is wired to that input.
Works on Python 3.7, standard library only. A missing reading is None, never a guess.
"""
import glob
import os
import re
import select
import termios
import threading
import time
import tty

LINE = re.compile(rb"CAR (-1|\d{1,4}) (-1|\d{1,4})\r?$")
STALE = 2.0  # seconds without a line before a reading counts as gone

FUEL_EMPTY, FUEL_FULL = 10, 1013  # knobs rarely reach the very ends
# 5 V at the Uno stands for 16 V in the car. A real 12 V battery needs the same step down:
# 22k from the battery to A1 and 10k from A1 to GND. Never wire a battery straight to the Uno.
BATTERY_FULL_SCALE = 16.0


def fuel_percent(raw):
    return min(100.0, max(0.0, (raw - FUEL_EMPTY) * 100.0 / (FUEL_FULL - FUEL_EMPTY)))


def battery_volts(raw):
    return raw * BATTERY_FULL_SCALE / 1023


def settle(old, new, step):
    """Rounds to a step, but keeps the old value while the reading only trembles around its edge."""
    if old is not None and abs(new - old) < step * 0.75:
        return old
    return round(round(new / step) * step, 1)


class Inputs:
    def __init__(self):
        self.lock = threading.Lock()
        self.at = None
        self.fuel = self.battery = None

    def start(self):
        threading.Thread(target=self._run, daemon=True).start()

    def view(self):
        with self.lock:
            if self.at is None or time.monotonic() - self.at > STALE:
                return {"board": False, "fuel": None, "battery": None}
            return {"board": True, "fuel": self.fuel, "battery": self.battery}

    def take(self, line):
        """One line from the board. False if it is not ours."""
        found = LINE.match(line)
        values = [int(v) for v in found.groups()] if found else [9999]
        if max(values) > 1023:
            return False
        fuel, battery = values
        with self.lock:
            self.fuel = None if fuel < 0 else int(settle(self.fuel, fuel_percent(fuel), 1))
            self.battery = None if battery < 0 else settle(self.battery, battery_volts(battery), 0.1)
            self.at = time.monotonic()
        return True

    def _run(self):
        while True:
            for port in sorted(glob.glob("/dev/ttyACM*") + glob.glob("/dev/ttyUSB*")):
                try:
                    self._listen(port)
                except (OSError, termios.error) as e:
                    print("inputs: %s:" % port, e, flush=True)
            time.sleep(3)

    def _listen(self, port):
        """Reads one port until it goes quiet. Opening it restarts the Uno, which takes about 2 seconds."""
        fd = os.open(port, os.O_RDWR | os.O_NOCTTY | os.O_NONBLOCK)
        try:
            tty.setraw(fd)
            mode = termios.tcgetattr(fd)
            mode[2] |= termios.CLOCAL | termios.CREAD
            mode[4] = mode[5] = termios.B115200
            termios.tcsetattr(fd, termios.TCSANOW, mode)
            held, heard = b"", time.monotonic()
            while time.monotonic() - heard < 6:
                if not select.select([fd], [], [], 1)[0]:
                    continue
                data = os.read(fd, 256)
                if not data:
                    return  # unplugged
                *lines, held = (held + data).split(b"\n")
                held = held[-64:]
                for line in lines:
                    if self.take(line):
                        heard = time.monotonic()
        finally:
            os.close(fd)
