const sessionModel = require('../models/sessionModel');
const logger = require('../utils/logger');

let mqttService = null;
let activeSession = null;
let sampleInterval = null;
let flushInterval = null;
let recordBuffer = [];
let activeFlushPromise = null;

const SAMPLE_INTERVAL_MS = 100;
const FLUSH_INTERVAL_MS = 500;
const MAX_BUFFER_SIZE = 5000;

const setMqttService = (service) => {
    mqttService = service;
};

const escapeCsvField = (value) => {
    const str = value === null || value === undefined ? '' : String(value);
    if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
};

const formatTimestampMs = (dateInput) => {
    const d = new Date(dateInput);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    const ms = String(d.getMilliseconds()).padStart(3, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}.${ms}`;
};

const sampleData = () => {
    if (!activeSession || !mqttService) return;

    const wrenchStatus = mqttService.getWrenchStatus() === 'ON' ? 'ONLINE' : 'OFFLINE';
    const rawSensors = mqttService.getLatestSensorData() || {};
    const sensorsSnapshot = {};
    for (const key of Object.keys(rawSensors)) {
        sensorsSnapshot[key] = { ...rawSensors[key] };
    }

    recordBuffer.push({
        sessionName: activeSession,
        recordedAt: new Date(),
        wrenchStatus,
        sensorsData: sensorsSnapshot
    });

    if (recordBuffer.length > MAX_BUFFER_SIZE) {
        recordBuffer.splice(0, recordBuffer.length - MAX_BUFFER_SIZE);
    }
};

const flushRecordBuffer = async () => {
    if (activeFlushPromise) {
        await activeFlushPromise;
    }
    if (recordBuffer.length === 0) return;

    const batch = recordBuffer.splice(0, recordBuffer.length);
    activeFlushPromise = (async () => {
        try {
            await sessionModel.insertSessionDataBatch(batch);
        } catch (err) {
            logger.error('Failed to flush session data batch:', err.message);
            if (recordBuffer.length + batch.length <= MAX_BUFFER_SIZE) {
                recordBuffer = batch.concat(recordBuffer);
            }
        } finally {
            activeFlushPromise = null;
        }
    })();

    await activeFlushPromise;
};

const sessionService = {
    setMqttService,

    getActiveSession() {
        return activeSession;
    },

    async startSession(sessionName, workerName, activityPosition, neutralPoses) {
        if (activeSession) {
            throw new Error('A session is already active');
        }

        const exists = await sessionModel.checkSessionExists(sessionName);
        if (exists) {
            throw new Error('Session name already exists');
        }

        await sessionModel.createSession(
            sessionName,
            workerName,
            activityPosition,
            JSON.stringify(neutralPoses)
        );
        activeSession = sessionName;
        recordBuffer = [];

        if (mqttService) {
            mqttService.setActiveSessionNeutralPoses(neutralPoses);
        }

        sampleData();
        sampleInterval = setInterval(sampleData, SAMPLE_INTERVAL_MS);
        flushInterval = setInterval(() => {
            flushRecordBuffer();
        }, FLUSH_INTERVAL_MS);
        logger.info(`Session started at 10Hz: ${sessionName} (${workerName} | ${activityPosition})`);

        return sessionName;
    },

    async stopSession() {
        if (!activeSession) {
            throw new Error('No active session');
        }

        if (sampleInterval) {
            clearInterval(sampleInterval);
            sampleInterval = null;
        }
        if (flushInterval) {
            clearInterval(flushInterval);
            flushInterval = null;
        }

        await flushRecordBuffer();
        await sessionModel.endSession(activeSession);

        const endedSession = activeSession;
        activeSession = null;
        if (mqttService) {
            mqttService.setActiveSessionNeutralPoses({
                'UMJ/EV/S1': [0, 10],
                'UMJ/EV/S2': [-20, 20],
                'UMJ/EV/S3': [-20, 20],
                'UMJ/EV/S4': [0, 20],
                'UMJ/EV/S5': [-10, 10],
                'UMJ/EV/S6': [-10, 10],
                tolerance: 10,
                useML: true
            });
        }
        logger.info(`Session stopped: ${endedSession}`);

        return endedSession;
    },

    async getAllSessions() {
        return await sessionModel.getAllSessions();
    },

    async getSessionData(sessionName) {
        return await sessionModel.getSessionDataByName(sessionName);
    },

    async formatSessionCsv(sessionName) {
        const sessionMeta = await sessionModel.getSessionByName(sessionName);
        const rows = await sessionModel.getSessionDataByName(sessionName);
        const workerName = sessionMeta?.worker_name || '';
        const activityPosition = sessionMeta?.activity_position || '';

        let csv = 'Timestamp,Session Name,Worker Name,Activity Position,Wrench Status,S1 (Neck) Pitch,S2 (Right Arm) Pitch,S3 (Left Arm) Pitch,S4 (Upper Back) Pitch,S5 (Mid Back) Pitch,S6 (Pelvis) Pitch\n';

        rows.forEach(r => {
            const ts = formatTimestampMs(r.recorded_at);
            const wrench = r.wrench_status === 'ONLINE' ? 'ON' : 'OFF';
            const sensors = r.sensors || {};

            const s1 = sensors['UMJ/EV/S1']?.pitch ?? '';
            const s2 = sensors['UMJ/EV/S2']?.pitch ?? '';
            const s3 = sensors['UMJ/EV/S3']?.pitch ?? '';
            const s4 = sensors['UMJ/EV/S4']?.pitch ?? '';
            const s5 = sensors['UMJ/EV/S5']?.pitch ?? '';
            const s6 = sensors['UMJ/EV/S6']?.pitch ?? '';

            const fields = [
                ts,
                sessionName,
                workerName,
                activityPosition,
                wrench,
                s1,
                s2,
                s3,
                s4,
                s5,
                s6
            ].map(escapeCsvField);

            csv += `${fields.join(',')}\n`;
        });

        return csv;
    }
};

module.exports = sessionService;
