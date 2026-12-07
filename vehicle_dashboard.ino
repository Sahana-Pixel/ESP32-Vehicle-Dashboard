
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64

Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);

int fuelSensorPin = 34;
int batterySensorPin = 35;
int speedSensorPin = 32;

void setup() {
  Serial.begin(115200);

  Wire.begin(21, 22);

  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println("OLED not found!");
    while (true);
  }

  display.setTextColor(SSD1306_WHITE);
}

void loop() {

  // Read fuel sensor
  int fuelRaw = analogRead(fuelSensorPin);
  int fuelPercentage = map(fuelRaw, 0, 4095, 0, 100);

  // Check low fuel
  bool lowFuel = fuelPercentage <= 20;

  // Read battery sensor
  int batteryRaw = analogRead(batterySensorPin);
  float batteryVoltage = map(batteryRaw, 0, 4095, 0, 1600) / 100.0;

  // Read speed sensor
  int speedRaw = analogRead(speedSensorPin);
  int speed = map(speedRaw, 0, 4095, 0, 200);

  // Clear previous screen
  display.clearDisplay();

  // Dashboard heading
  display.setTextSize(1);
  display.setCursor(25, 0);
  display.println("VEHICLE DASHBOARD");

  display.drawLine(0, 12, 128, 12, SSD1306_WHITE);

  // Speedometer
  display.setTextSize(2);
  display.setCursor(35, 18);
  display.print(speed);

  display.setTextSize(1);
  display.setCursor(85, 25);
  display.print("km/h");

  // Fuel information
  display.setCursor(0, 43);
  display.print("Fuel: ");
  display.print(fuelPercentage);
  display.print("%");

  // Battery information
  display.setCursor(0, 54);
  display.print("Battery: ");
  display.print(batteryVoltage, 1);
  display.print("V");

  // Low fuel warning
  if (lowFuel) {
    display.setCursor(75, 43);
    display.print("LOW FUEL!");
  }

  // Update OLED
  display.display();

  delay(300);
}
