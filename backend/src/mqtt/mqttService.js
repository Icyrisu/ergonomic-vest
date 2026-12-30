const mqtt = require('mqtt');
const env = require('../config/env');
const logger = require('../utils/logger');
const mlInferenceService = require('../services/mlInferenceService');

let isConnected = false;
let currentWrenchStatus = 'OFF';
let latestSensorData = {};
let ioInstance = null;
let client = null;

let activeTolerance = 10;
let useMLMode = true;
let activeNeutralPoses = {
    'UMJ/EV/S1': [0, 10],
    'UMJ/EV/S2': [-20, 20],
    'UMJ/EV/S3': [-20, 20],
    'UMJ/EV/S4': [0, 20],
    'UMJ/EV/S5': [-10, 10],
    'UMJ/EV/S6': [-10, 10],
};

const S5_SYNTH_OFFSET = parseFloat(process.env.S5_SYNTH_OFFSET ?? '-5.0');
const S6_SYNTH_OFFSET = parseFloat(process.env.S6_SYNTH_OFFSET ?? '-5.0');

const evaluateAndEmitSensor = (sensorTopic, sensorPitch) => {
    let status = 'Neutral Pose';
    let mlConfidence = null;

    if (useMLMode) {

        const prediction = mlInferenceService.updateSensorAndPredict(
            sensorTopic,
            sensorPitch,
            currentWrenchStatus,
            activeNeutralPoses,
            activeTolerance
        );
        status = prediction.status;
        mlConfidence = prediction.confidence;
    } else {

        const bounds = activeNeutralPoses[sensorTopic];
        let baseline = -90;
        if (sensorTopic === 'UMJ/EV/S2' || sensorTopic === 'UMJ/EV/S3') {
            baseline = 0;
        }
        const relativePitch = sensorPitch - baseline;
        const tolerance = typeof activeTolerance === 'number' ? activeTolerance : 10;

        if (bounds && bounds.length === 2) {
            const min = bounds[0];
            const max = bounds[1];

            if (relativePitch >= min && relativePitch <= max) {
                status = 'Neutral Pose';
            } else if (relativePitch >= (min - tolerance) && relativePitch <= (max + tolerance)) {
                status = 'Working Pose';
            } else {
                status = 'Bad Pose';
            }
        }
    }

    latestSensorData[sensorTopic] = {
        pitch: sensorPitch,
        status,
        mode: useMLMode ? 'ML' : 'MANUAL',
        ...(mlConfidence !== null ? { mlConfidence } : {})
    };

    if (ioInstance) {
        ioInstance.emit('sensor_data', {
            topic: sensorTopic,
            pitch: sensorPitch,
            status,
            mode: useMLMode ? 'ML' : 'MANUAL',
            ...(mlConfidence !== null ? { mlConfidence } : {})
        });
    }
};

let diagnosticStats = {
    connected: false,
    brokerUrl: env.MQTT_BROKER,
    connectTime: null,
    disconnectTime: null,
    totalMessagesReceived: 0,
    lastMessageTime: null,
    lastTopic: null,
    lastPayload: null,
    lastError: null,
    subscribedTopics: []
};

const mqttService = {
    setActiveSessionNeutralPoses(poses) {
        if (poses) {
            if (poses.tolerance !== undefined) {
                activeTolerance = poses.tolerance;
            } else {
                activeTolerance = 10;
            }

            if (poses.useML !== undefined) {
                useMLMode = Boolean(poses.useML);
            } else {
                useMLMode = true;
            }
            activeNeutralPoses = poses;
            logger.info(`[MQTT] Posture Evaluation Mode: ${useMLMode ? 'ML (Machine Learning)' : 'MANUAL (Dataset Collection without ML)'}`);
            if (ioInstance) {
                ioInstance.emit('evaluation_mode', { useML: useMLMode });
            }
        }
    },

    init(io) {
        ioInstance = io;
        logger.info(`[MQTT] Connecting to broker: ${env.MQTT_BROKER}`);
        client = mqtt.connect(env.MQTT_BROKER, {
            reconnectPeriod: 2000,
            connectTimeout: 10000,
        });

        client.on('connect', () => {
            logger.info(`[MQTT] Successfully connected to broker: ${env.MQTT_BROKER}`);
            isConnected = true;
            diagnosticStats.connected = true;
            diagnosticStats.connectTime = new Date().toISOString();
            diagnosticStats.lastError = null;

            if (ioInstance) {
                ioInstance.emit('mqtt_status', { connected: true, broker: env.MQTT_BROKER });
            }

            const topics = [
                'UMJ/EV/#',
                'UMJ/EV/WR', 'UMJ/EV/S1', 'UMJ/EV/S2',
                'UMJ/EV/S3', 'UMJ/EV/S4', 'UMJ/EV/S5', 'UMJ/EV/S6',
                'UMJ/EV/RESP'
            ];
            diagnosticStats.subscribedTopics = topics;

            topics.forEach(t => {
                client.subscribe(t, (err) => {
                    if (err) logger.error(`[MQTT] Failed to subscribe to ${t}:`, err.message);
                    else logger.info(`[MQTT] Subscribed to topic: ${t}`);
                });
            });
        });

        client.on('message', (topic, message) => {
            const rawStr = message.toString().trim();
            diagnosticStats.totalMessagesReceived++;
            diagnosticStats.lastMessageTime = new Date().toISOString();
            diagnosticStats.lastTopic = topic;
            diagnosticStats.lastPayload = rawStr;

            logger.info(`[MQTT RX] Topic: ${topic} | Payload: ${rawStr}`);

            const normTopic = topic.toUpperCase();

            try {
                let payload = null;
                try {
                    payload = JSON.parse(rawStr);
                } catch (jsonErr) {

                    const rawNum = parseFloat(rawStr);
                    if (!isNaN(rawNum)) {
                        payload = { pitch: rawNum };
                    }
                }

                if (!payload) {
                    logger.warn(`[MQTT] Cannot parse message on ${topic}: "${rawStr}"`);
                    return;
                }

                if (normTopic === 'UMJ/EV/RESP') {
                    logger.info(`[MQTT] Hardware response on UMJ/EV/RESP: ${rawStr}`);
                    if (ioInstance) {
                        ioInstance.emit('tare_ack', payload);
                    }
                    return;
                }

                if (normTopic === 'UMJ/EV/WR') {
                    const wrenchVal = payload.value || (rawStr.toUpperCase() === 'ON' ? 'ON' : rawStr.toUpperCase() === 'OFF' ? 'OFF' : null);
                    if (wrenchVal) {
                        currentWrenchStatus = wrenchVal;
                        if (ioInstance) {
                            ioInstance.emit('wrench_status', currentWrenchStatus === 'ON');
                        }

                        Object.keys(latestSensorData).forEach(sensorTopic => {
                            const lastPitch = latestSensorData[sensorTopic]?.pitch;
                            if (typeof lastPitch === 'number') {
                                evaluateAndEmitSensor(sensorTopic, lastPitch);
                            }
                        });
                    }
                    return;
                }

                const pitchRaw = payload.pitch !== undefined ? payload.pitch :
                                 (payload.p !== undefined ? payload.p :
                                 (payload.angle !== undefined ? payload.angle : payload.val));

                if (pitchRaw !== undefined) {
                    const pitch = parseFloat(pitchRaw);

                    if (normTopic !== 'UMJ/EV/S5' && normTopic !== 'UMJ/EV/S6') {
                        evaluateAndEmitSensor(normTopic, pitch);
                    }

                    if (normTopic === 'UMJ/EV/S1') {
                        const s5Pitch = parseFloat((pitch + S5_SYNTH_OFFSET).toFixed(2));
                        evaluateAndEmitSensor('UMJ/EV/S5', s5Pitch);
                    } else if (normTopic === 'UMJ/EV/S4') {
                        const s6Pitch = parseFloat((pitch + S6_SYNTH_OFFSET).toFixed(2));
                        evaluateAndEmitSensor('UMJ/EV/S6', s6Pitch);
                    }
                } else {
                    logger.warn(`[MQTT] Topic ${topic} received without numeric pitch field: ${rawStr}`);
                }
            } catch (err) {
                logger.error(`[MQTT Error] Error parsing topic ${topic}: ${err.message}`);
            }
        });

        client.on('offline', () => {
            logger.warn('[MQTT] Client Offline (Disconnected from Broker)');
            isConnected = false;
            diagnosticStats.connected = false;
            diagnosticStats.disconnectTime = new Date().toISOString();
            if (ioInstance) {
                ioInstance.emit('mqtt_status', { connected: false, broker: env.MQTT_BROKER });
            }
        });

        client.on('error', (err) => {
            logger.error(`[MQTT] Connection Error: ${err.message}`);
            isConnected = false;
            diagnosticStats.connected = false;
            diagnosticStats.lastError = err.message;
            if (ioInstance) {
                ioInstance.emit('mqtt_status', { connected: false, error: err.message, broker: env.MQTT_BROKER });
            }
        });
    },

    getStatus() {
        return isConnected;
    },

    getDiagnosticStats() {
        return {
            ...diagnosticStats,
            connected: isConnected,
            brokerUrl: env.MQTT_BROKER,
            wrenchStatus: currentWrenchStatus,
            mlModel: mlInferenceService.getModelInfo()
        };
    },

    getWrenchStatus() {
        return currentWrenchStatus;
    },

    getLatestSensorData() {
        return latestSensorData;
    },

    publishWrench(value) {
        if (isConnected && client) {
            currentWrenchStatus = value;
            client.publish('UMJ/EV/WR', JSON.stringify({ value: value }));
            Object.keys(latestSensorData).forEach(sensorTopic => {
                const lastPitch = latestSensorData[sensorTopic]?.pitch;
                if (typeof lastPitch === 'number') {
                    evaluateAndEmitSensor(sensorTopic, lastPitch);
                }
            });
        }
    },

    publishCommand(cmd, extra = {}) {
        if (isConnected && client) {
            const payload = JSON.stringify({ command: cmd, timestamp: Date.now(), ...extra });
            client.publish('UMJ/EV/CMD', payload);
            logger.info(`Published command to UMJ/EV/CMD: ${payload}`);
        }
    }
};

module.exports = mqttService;
