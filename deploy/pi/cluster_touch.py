"""Aligns the touch panel to the picture: press five circles, the result goes to ./touch."""
import array
import fcntl
import glob
import os
import struct
import sys
import time
import tkinter as tk

HERE = os.path.dirname(os.path.abspath(__file__))
EVENT = struct.Struct("llHHi")
EVIOCGRAB = 0x40044590
SPOTS = [(0.1, 0.12), (0.9, 0.12), (0.9, 0.88), (0.1, 0.88), (0.5, 0.5)]
WAIT = 600
GREEN, DARK, YELLOW, WHITE = "#0b6148", "#06392b", "#ffcf33", "#ffffff"


def find_panel():
    for path in glob.glob("/sys/class/input/event*/device/name"):
        with open(path) as f:
            if "ADS7846" in f.read():
                return "/dev/input/" + path.split("/")[4]
    sys.exit("Touch panel not found.")


def axis(fd, code):
    info = array.array("i", [0] * 6)
    fcntl.ioctl(fd, 0x80184540 + code, info)
    return info[1], info[2]


def solve(rows, values):
    """Least squares for value = a*x + b*y + c."""
    m = [[sum(r[i] * r[j] for r in rows) for j in range(3)] + [sum(r[i] * v for r, v in zip(rows, values))]
         for i in range(3)]
    for i in range(3):
        p = max(range(i, 3), key=lambda r: abs(m[r][i]))
        if abs(m[p][i]) < 1e-9:
            return None
        m[i], m[p] = m[p], m[i]
        m[i] = [v / m[i][i] for v in m[i]]
        for r in range(3):
            if r != i:
                m[r] = [a - m[r][i] * b for a, b in zip(m[r], m[i])]
    return [m[i][3] for i in range(3)]


def median(values):
    return sorted(values)[len(values) // 2]


class Align:
    def __init__(self):
        self.fd = os.open(find_panel(), os.O_RDONLY | os.O_NONBLOCK)
        fcntl.ioctl(self.fd, EVIOCGRAB, 1)
        self.range = [axis(self.fd, 0), axis(self.fd, 1)]
        self.now = [None, None]
        self.samples, self.points = [], []
        self.down, self.saved, self.busy = False, False, False
        self.end = time.time() + WAIT
        self.root = tk.Tk()
        self.w, self.h = self.root.winfo_screenwidth(), self.root.winfo_screenheight()
        self.root.overrideredirect(True)
        self.root.geometry("%dx%d+0+0" % (self.w, self.h))
        self.root.config(cursor="none")
        self.root.bind("<Escape>", lambda _: self.root.destroy())
        self.canvas = tk.Canvas(self.root, bg=GREEN, highlightthickness=0)
        self.canvas.pack(fill="both", expand=True)
        self.draw("Press and hold the yellow circle")
        self.root.after(20, self.poll)

    def draw(self, text, held=False):
        c = self.canvas
        c.delete("all")
        c.create_text(self.w / 2, self.h * 0.3, text=text, fill=WHITE, font=("DejaVu Sans", 20, "bold"))
        if len(self.points) < len(SPOTS):
            c.create_text(self.w / 2, self.h * 0.7, text="%d of %d" % (len(self.points) + 1, len(SPOTS)),
                          fill=WHITE, font=("DejaVu Sans", 16))
            x, y = SPOTS[len(self.points)][0] * self.w, SPOTS[len(self.points)][1] * self.h
            c.create_oval(x - 30, y - 30, x + 30, y + 30, fill=DARK, outline="")
            c.create_oval(x - 20, y - 20, x + 20, y + 20, fill=WHITE if held else YELLOW, outline="")
            c.create_oval(x - 4, y - 4, x + 4, y + 4, fill=DARK, outline="")
        self.root.lift()

    def poll(self):
        if time.time() > self.end:
            print("No presses for a while. Nothing was changed.")
            self.root.destroy()
            return
        try:
            data = os.read(self.fd, EVENT.size * 64)
        except BlockingIOError:
            data = b""
        for i in range(0, len(data), EVENT.size):
            _, _, kind, code, value = EVENT.unpack(data[i:i + EVENT.size])
            if kind == 3 and code in (0, 1):
                self.now[code] = value
            elif kind == 1 and code == 330:
                self.down = bool(value)
                if not self.down:
                    self.released()
            elif kind == 0 and self.down and None not in self.now and not self.busy:
                self.samples.append(tuple(self.now))
                if len(self.samples) == 12:
                    self.draw("Now let go", held=True)
        self.root.after(20, self.poll)

    def released(self):
        samples, self.samples = self.samples[3:-3], []
        if self.busy or len(self.points) == len(SPOTS):
            return
        if len(samples) < 6:
            self.draw("Hold it a little longer")
            return
        point = [median([s[i] for s in samples]) for i in (0, 1)]
        self.points.append(point)
        print("spot", len(self.points), "raw", point, "samples", len(samples))
        self.end = time.time() + WAIT
        self.busy = True
        self.root.after(500, self.ready)
        self.draw("Press and hold the yellow circle")
        if len(self.points) == len(SPOTS):
            self.finish()

    def ready(self):
        self.busy, self.samples = False, []

    def finish(self):
        rows = [[(p[i] - self.range[i][0]) / (self.range[i][1] - self.range[i][0] + 1) for i in (0, 1)] + [1]
                for p in self.points]
        fit = [solve(rows, [s[i] for s in SPOTS]) for i in (0, 1)]
        if None not in fit:
            off = [max(abs(sum(a * b for a, b in zip(r, fit[i])) - s[i]) * (self.w, self.h)[i]
                       for r, s in zip(rows, SPOTS)) for i in (0, 1)]
            print("largest miss: %.0f x %.0f pixels" % tuple(off))
            if max(off) <= 30:
                with open(os.path.join(HERE, "touch"), "w") as f:
                    f.write(" ".join("%.6f" % v for v in fit[0] + fit[1] + [0, 0, 1]) + "\n")
                print("saved")
                self.saved = True
                self.draw("Touch is ready")
                self.root.after(1500, self.root.destroy)
                return
        self.points = []
        self.draw("That didn't line up. Let's try again")


app = Align()
app.root.mainloop()
sys.exit(0 if app.saved else 1)
