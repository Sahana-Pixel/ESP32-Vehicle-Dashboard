// Fuel and battery inputs for the car display. Board: Arduino Uno, joined to the Raspberry Pi by USB only.
//
//   Fuel knob (10k):    outer legs to 5V and GND, middle leg to A0
//   Battery knob (10k): outer legs to 5V and GND, middle leg to A1
//
// Sends "CAR <fuel> <battery>" five times a second: 0 to 1023, or -1 when nothing is wired to that input.
// The Pi turns these into percent and volts (deploy/pi/cluster_inputs.py).

const byte FUEL = 0;     // A0
const byte BATTERY = 1;  // A1

int readChannel(byte channel) {
  ADMUX = _BV(REFS0) | channel;  // measured against the 5V supply
  delayMicroseconds(5);
  ADCSRA |= _BV(ADSC);
  while (ADCSRA & _BV(ADSC)) {}
  return ADC;
}

// An unwired or badly joined input drifts and would look like a real value, so each reading is checked two ways:
//   - Reading straight after emptying the converter, then again once settled. A knob gives the same both times;
//     a weak contact cannot refill the converter fast enough and reads lower the first time.
//   - Switching on the chip's own weak pull-up. A knob barely moves; an unwired input jumps up.
int readInput(byte channel) {
  byte pin = A0 + channel;
  long firstSum = 0;
  long settledSum = 0;
  for (byte i = 0; i < 48; i++) {
    readChannel(15);  // the converter's own 0 V
    int first = readChannel(channel);
    readChannel(channel);
    readChannel(channel);
    int settled = readChannel(channel);
    if (i >= 16) {
      firstSum += first;
      settledSum += settled;
    }
  }
  int value = settledSum / 32;
  if (abs(settledSum - firstSum) / 32 > 5) return -1;

  pinMode(pin, INPUT_PULLUP);
  delayMicroseconds(200);
  int lifted = readChannel(channel);
  pinMode(pin, INPUT);
  return lifted - value > 200 ? -1 : value;
}

void setup() {
  Serial.begin(115200);
  analogRead(A0);  // lets Arduino switch the converter on
}

void loop() {
  int fuel = readInput(FUEL);
  int battery = readInput(BATTERY);
  Serial.print("CAR ");
  Serial.print(fuel);
  Serial.print(' ');
  Serial.println(battery);
  delay(200);
}
