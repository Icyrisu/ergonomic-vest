#include <Arduino.h>
#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <math.h>
#include <WiFi.h>
#include <PubSubClient.h>

const char *wifiSsid     = "JagoOtomasi";
const char *wifiPassword = "jago2101";

const char *mqttServer   = "broker.hivemq.com";
const int   mqttPort     = 1883;
const char *mqttUser     = "";
const char *mqttPassword = "";

const char *topicSensor1 = "UMJ/EV/S1";
const char *topicSensor2 = "UMJ/EV/S4";
const char *topicCommand = "UMJ/EV/CMD";
const char *topicResp    = "UMJ/EV/RESP";

#define TARE_BUTTON_PIN  0

inline float getTargetPitchForTopic(const char *topic)
{
    if (strstr(topic, "S2") != NULL || strstr(topic, "S3") != NULL)
    {
        return 0.0f;
    }
    return -90.0f;
}

float targetPitch1 = -90.0f;
float targetPitch2 = -90.0f;

const int PAYLOAD_DECIMAL_PLACES = 2;

const unsigned long sendInterval = 100;

Adafruit_MPU6050 mpu1;
Adafruit_MPU6050 mpu2;

WiFiClient espClient;
PubSubClient mqttClient(espClient);

struct SensorData
{
    float pitch1;
    float pitch2;
};

SensorData sharedSensorData = {-90.0f, -90.0f};
SemaphoreHandle_t dataMutex = NULL;

TaskHandle_t taskSensorHandle  = NULL;
TaskHandle_t taskNetworkHandle = NULL;

volatile bool requestTare    = false;
volatile bool tareAckPending = false;

float gyOffset1 = 0.0f;
float pitchOffset1 = 0.0f;

float gyOffset2 = 0.0f;
float pitchOffset2 = 0.0f;

class KalmanFilter
{
public:

    float Q_angle   = 0.001f;
    float Q_bias    = 0.0003f;
    float R_measure = 0.03f;

    float angle = 0.0f;
    float bias  = 0.0f;
    float rate  = 0.0f;

    float P[2][2] = {{0.0f, 0.0f}, {0.0f, 0.0f}};

    void setAngle(float newAngle)
    {
        angle = newAngle;
        bias  = 0.0f;
    }

    float getAngle(float newAngle, float newRate, float dt)
    {

        rate = newRate - bias;
        angle += dt * rate;

        P[0][0] += dt * (dt * P[1][1] - P[0][1] - P[1][0] + Q_angle);
        P[0][1] -= dt * P[1][1];
        P[1][0] -= dt * P[1][1];
        P[1][1] += Q_bias * dt;

        float S = P[0][0] + R_measure;
        float K[2];
        K[0] = P[0][0] / S;
        K[1] = P[1][0] / S;

        float y = newAngle - angle;
        angle += K[0] * y;
        bias  += K[1] * y;

        float P00_temp = P[0][0];
        float P01_temp = P[0][1];

        P[0][0] -= K[0] * P00_temp;
        P[0][1] -= K[0] * P01_temp;
        P[1][0] -= K[1] * P00_temp;
        P[1][1] -= K[1] * P01_temp;

        return angle;
    }
};

KalmanFilter kalPitch1;
KalmanFilter kalPitch2;

float readMPUPitch(
    Adafruit_MPU6050 &mpu,
    KalmanFilter &kalPitch,
    float gyOffset,
    float pitchOffset,
    float dt)
{
    sensors_event_t a, g, temp;
    mpu.getEvent(&a, &g, &temp);

    float accPitch = atan2(
                         -a.acceleration.x,
                         sqrt(a.acceleration.y * a.acceleration.y + a.acceleration.z * a.acceleration.z)) *
                     180.0f / PI;

    accPitch -= pitchOffset;

    float gyroPitch = (g.gyro.y - gyOffset) * 180.0f / PI;

    if (fabs(gyroPitch) < 0.25f)
    {
        gyroPitch = 0.0f;
    }

    return kalPitch.getAngle(accPitch, gyroPitch, dt);
}

void calibrateSensors()
{
    Serial.println("\n[CALIB] Starting initial stationary gyro and level calibration...");
    const int samples = 500;
    float gySum1 = 0, pitchSum1 = 0;
    float gySum2 = 0, pitchSum2 = 0;

    for (int i = 0; i < samples; i++)
    {
        sensors_event_t a1, g1, t1, a2, g2, t2;
        mpu1.getEvent(&a1, &g1, &t1);
        mpu2.getEvent(&a2, &g2, &t2);

        gySum1 += g1.gyro.y;
        gySum2 += g2.gyro.y;

        float p1 = atan2(-a1.acceleration.x, sqrt(a1.acceleration.y * a1.acceleration.y + a1.acceleration.z * a1.acceleration.z)) * 180.0f / PI;
        float p2 = atan2(-a2.acceleration.x, sqrt(a2.acceleration.y * a2.acceleration.y + a2.acceleration.z * a2.acceleration.z)) * 180.0f / PI;

        pitchSum1 += p1;
        pitchSum2 += p2;

        delay(3);
    }

    gyOffset1 = gySum1 / samples;
    gyOffset2 = gySum2 / samples;

    pitchOffset1 = (pitchSum1 / samples) - targetPitch1;
    pitchOffset2 = (pitchSum2 / samples) - targetPitch2;

    kalPitch1.setAngle(targetPitch1);
    kalPitch2.setAngle(targetPitch2);

    Serial.printf("[CALIB] MPU1 (%s) GyroY Offset: %.4f rad/s, Pitch Offset: %.2f deg -> Baseline: %.1f deg\n",
                  topicSensor1, gyOffset1, pitchOffset1, targetPitch1);
    Serial.printf("[CALIB] MPU2 (%s) GyroY Offset: %.4f rad/s, Pitch Offset: %.2f deg -> Baseline: %.1f deg\n",
                  topicSensor2, gyOffset2, pitchOffset2, targetPitch2);
}

void executeTare()
{
    Serial.println("\n[TARE] Tare routine triggered! Calibrating neutral posture...");
    const int tareSamples = 60;
    float sumP1 = 0.0f;
    float sumP2 = 0.0f;

    for (int i = 0; i < tareSamples; i++)
    {
        sensors_event_t a1, g1, t1, a2, g2, t2;
        mpu1.getEvent(&a1, &g1, &t1);
        mpu2.getEvent(&a2, &g2, &t2);

        float p1 = atan2(-a1.acceleration.x, sqrt(a1.acceleration.y * a1.acceleration.y + a1.acceleration.z * a1.acceleration.z)) * 180.0f / PI;
        float p2 = atan2(-a2.acceleration.x, sqrt(a2.acceleration.y * a2.acceleration.y + a2.acceleration.z * a2.acceleration.z)) * 180.0f / PI;

        sumP1 += p1;
        sumP2 += p2;

        vTaskDelay(pdMS_TO_TICKS(10));
    }

    pitchOffset1 = (sumP1 / (float)tareSamples) - targetPitch1;
    pitchOffset2 = (sumP2 / (float)tareSamples) - targetPitch2;

    kalPitch1.setAngle(targetPitch1);
    kalPitch2.setAngle(targetPitch2);

    if (xSemaphoreTake(dataMutex, pdMS_TO_TICKS(10)) == pdTRUE)
    {
        sharedSensorData.pitch1 = targetPitch1;
        sharedSensorData.pitch2 = targetPitch2;
        xSemaphoreGive(dataMutex);
    }

    requestTare = false;
    tareAckPending = true;
    Serial.printf("[TARE] New Offsets -> MPU1: %.2f deg (Target: %.1f), MPU2: %.2f deg (Target: %.1f). Done!\n",
                  pitchOffset1, targetPitch1, pitchOffset2, targetPitch2);
}

String createJsonPayload(float pitch, int decimals = PAYLOAD_DECIMAL_PLACES)
{
    char buffer[64];
    snprintf(buffer, sizeof(buffer), "{\"pitch\":\"%.*f\"}", decimals, pitch);
    return String(buffer);
}

void mqttCallback(char *topic, byte *payload, unsigned int length)
{
    char message[128];
    unsigned int len = (length < sizeof(message) - 1) ? length : (sizeof(message) - 1);
    memcpy(message, payload, len);
    message[len] = '\0';

    Serial.printf("[MQTT RX] Topic: %s | Payload: %s\n", topic, message);

    if (strstr(message, "tare") != NULL)
    {
        Serial.println("[MQTT RX] Tare command received! Requesting sensor zeroing...");
        requestTare = true;
    }
}

void taskSensorCode(void *parameter)
{
    Serial.printf("[Core %d] TaskSensor running at 100 Hz (Priority 2)\n", xPortGetCoreID());

    TickType_t xLastWakeTime = xTaskGetTickCount();
    const TickType_t xFrequency = pdMS_TO_TICKS(10);
    const float dt = 0.010f;

    for (;;)
    {

        static int lastBtnState = HIGH;
        int btnState = digitalRead(TARE_BUTTON_PIN);
        if (btnState == LOW && lastBtnState == HIGH)
        {
            Serial.println("[BUTTON] Physical Tare BOOT button pressed!");
            requestTare = true;
        }
        lastBtnState = btnState;

        if (requestTare)
        {
            executeTare();
        }

        float p1 = readMPUPitch(mpu1, kalPitch1, gyOffset1, pitchOffset1, dt);
        float p2 = readMPUPitch(mpu2, kalPitch2, gyOffset2, pitchOffset2, dt);

        if (xSemaphoreTake(dataMutex, pdMS_TO_TICKS(5)) == pdTRUE)
        {
            sharedSensorData.pitch1 = p1;
            sharedSensorData.pitch2 = p2;
            xSemaphoreGive(dataMutex);
        }

        vTaskDelayUntil(&xLastWakeTime, xFrequency);
    }
}

void taskNetworkCode(void *parameter)
{
    Serial.printf("[Core %d] TaskNetwork running (Priority 1)\n", xPortGetCoreID());

    Serial.printf("[WiFi] Connecting to %s...\n", wifiSsid);
    WiFi.mode(WIFI_STA);
    WiFi.begin(wifiSsid, wifiPassword);

    int timeoutCount = 0;
    while (WiFi.status() != WL_CONNECTED && timeoutCount < 30)
    {
        vTaskDelay(pdMS_TO_TICKS(500));
        Serial.print(".");
        timeoutCount++;
    }

    if (WiFi.status() == WL_CONNECTED)
    {
        Serial.printf("\n[WiFi] Connected! IP: %s\n", WiFi.localIP().toString().c_str());
    }

    mqttClient.setServer(mqttServer, mqttPort);
    mqttClient.setCallback(mqttCallback);

    unsigned long lastSend = 0;
    unsigned long lastMqttRetry = 0;

    for (;;)
    {

        if (WiFi.status() != WL_CONNECTED)
        {
            static unsigned long lastWifiRetry = 0;
            if (millis() - lastWifiRetry > 10000)
            {
                lastWifiRetry = millis();
                Serial.println("[WiFi] Reconnecting...");
                WiFi.reconnect();
            }
        }
        else
        {

            if (!mqttClient.connected())
            {
                if (millis() - lastMqttRetry > 5000)
                {
                    lastMqttRetry = millis();
                    String clientId = "ESP32_Vest_" + WiFi.macAddress();
                    clientId.replace(":", "");

                    Serial.printf("[MQTT] Connecting as %s...\n", clientId.c_str());
                    if (mqttClient.connect(clientId.c_str(), mqttUser, mqttPassword))
                    {
                        Serial.println("[MQTT] Connected to Broker!");
                        mqttClient.subscribe(topicCommand);
                        Serial.printf("[MQTT] Subscribed to %s\n", topicCommand);
                    }
                    else
                    {
                        Serial.printf("[MQTT] Connect failed, state: %d\n", mqttClient.state());
                    }
                }
            }
            else
            {
                mqttClient.loop();

                if (tareAckPending)
                {
                    char respBuf[128];
                    snprintf(respBuf, sizeof(respBuf),
                             "{\"status\":\"tare_ok\",\"offset1\":%.2f,\"offset2\":%.2f,\"target1\":%.1f,\"target2\":%.1f}",
                             pitchOffset1, pitchOffset2, targetPitch1, targetPitch2);
                    mqttClient.publish(topicResp, respBuf);
                    Serial.printf("[MQTT TX] Published tare acknowledgment to %s: %s\n", topicResp, respBuf);
                    tareAckPending = false;
                }

                if (millis() - lastSend >= sendInterval)
                {
                    lastSend = millis();

                    SensorData currentData;
                    if (xSemaphoreTake(dataMutex, pdMS_TO_TICKS(10)) == pdTRUE)
                    {
                        currentData = sharedSensorData;
                        xSemaphoreGive(dataMutex);
                    }

                    String payload1 = createJsonPayload(currentData.pitch1);
                    String payload2 = createJsonPayload(currentData.pitch2);

                    mqttClient.publish(topicSensor1, payload1.c_str());
                    mqttClient.publish(topicSensor2, payload2.c_str());

                    Serial.printf("[TELEM] %s: %.2f deg | %s: %.2f deg\n",
                                  topicSensor1, currentData.pitch1, topicSensor2, currentData.pitch2);
                }
            }
        }

        vTaskDelay(pdMS_TO_TICKS(10));
    }
}

void setup()
{
    Serial.begin(115200);
    delay(500);
    Serial.println("\n=======================================================");
    Serial.println("  ERGONOMIC VEST - ESP32 DUAL-CORE ANTI-DRIFT FIRMWARE  ");
    Serial.println("=======================================================");

    targetPitch1 = getTargetPitchForTopic(topicSensor1);
    targetPitch2 = getTargetPitchForTopic(topicSensor2);

    Serial.printf("[CONFIG] Topic 1: %s -> Neutral Target: %.1f deg\n", topicSensor1, targetPitch1);
    Serial.printf("[CONFIG] Topic 2: %s -> Neutral Target: %.1f deg\n", topicSensor2, targetPitch2);

    sharedSensorData.pitch1 = targetPitch1;
    sharedSensorData.pitch2 = targetPitch2;

    pinMode(TARE_BUTTON_PIN, INPUT_PULLUP);

    Wire.begin(21, 22);
    Wire.setClock(400000);

    Serial.println("[I2C] Initializing MPU1 (0x68)...");
    if (!mpu1.begin(0x68, &Wire, 0))
    {
        Serial.println("[ERROR] Failed to find MPU1 at 0x68! Check wiring.");
    }
    else
    {
        Serial.println("[I2C] MPU1 Found!");
        mpu1.setAccelerometerRange(MPU6050_RANGE_4_G);
        mpu1.setGyroRange(MPU6050_RANGE_500_DEG);
        mpu1.setFilterBandwidth(MPU6050_BAND_21_HZ);
    }

    Serial.println("[I2C] Initializing MPU2 (0x69)...");
    if (!mpu2.begin(0x69, &Wire, 1))
    {
        Serial.println("[ERROR] Failed to find MPU2 at 0x69! Check AD0 pin to 3.3V.");
    }
    else
    {
        Serial.println("[I2C] MPU2 Found!");
        mpu2.setAccelerometerRange(MPU6050_RANGE_4_G);
        mpu2.setGyroRange(MPU6050_RANGE_500_DEG);
        mpu2.setFilterBandwidth(MPU6050_BAND_21_HZ);
    }

    dataMutex = xSemaphoreCreateMutex();
    if (dataMutex == NULL)
    {
        Serial.println("[FATAL] Could not create dataMutex!");
        while (1) { delay(100); }
    }

    calibrateSensors();

    xTaskCreatePinnedToCore(
        taskSensorCode,
        "TaskSensor",
        4096,
        NULL,
        2,
        &taskSensorHandle,
        1
    );

    xTaskCreatePinnedToCore(
        taskNetworkCode,
        "TaskNetwork",
        8192,
        NULL,
        1,
        &taskNetworkHandle,
        0
    );

    Serial.println("[SYSTEM] Dual-core tasks pinned and operating!");
}

void loop()
{

    vTaskDelay(pdMS_TO_TICKS(1000));
}
