const { pool } = require('../config/database');

const sessionModel = {
    async createSession(sessionName, workerName, activityPosition, neutralPose) {
        const query = 'INSERT INTO sessions (session_name, worker_name, activity_position, neutral_pose) VALUES ($1, $2, $3, $4)';
        await pool.query(query, [sessionName, workerName, activityPosition, neutralPose]);
    },

    async checkSessionExists(sessionName) {
        const query = 'SELECT session_name FROM sessions WHERE session_name = $1';
        const result = await pool.query(query, [sessionName]);
        return result.rows.length > 0;
    },

    async getSessionByName(sessionName) {
        const query = 'SELECT * FROM sessions WHERE session_name = $1';
        const result = await pool.query(query, [sessionName]);
        return result.rows[0] || null;
    },

    async endSession(sessionName) {
        const query = 'UPDATE sessions SET ended_at = CURRENT_TIMESTAMP WHERE session_name = $1';
        await pool.query(query, [sessionName]);
    },

    async getAllSessions() {
        const query = 'SELECT * FROM sessions ORDER BY created_at DESC';
        const result = await pool.query(query);
        return result.rows;
    },

    async insertSessionData(sessionName, wrenchStatus, sensorsData) {
        const query = 'INSERT INTO session_data (session_name, wrench_status, sensors) VALUES ($1, $2, $3)';
        await pool.query(query, [sessionName, wrenchStatus, sensorsData]);
    },

    async insertSessionDataBatch(rows) {
        if (!rows || rows.length === 0) return;
        const values = [];
        const placeholders = rows.map((row, idx) => {
            const base = idx * 4;
            values.push(row.sessionName, row.recordedAt, row.wrenchStatus, JSON.stringify(row.sensorsData));
            return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}::jsonb)`;
        });
        const query = `INSERT INTO session_data (session_name, recorded_at, wrench_status, sensors) VALUES ${placeholders.join(', ')}`;
        await pool.query(query, values);
    },

    async getSessionDataByName(sessionName) {
        const query = 'SELECT * FROM session_data WHERE session_name = $1 ORDER BY recorded_at ASC, id ASC';
        const result = await pool.query(query, [sessionName]);
        return result.rows;
    }
};

module.exports = sessionModel;
