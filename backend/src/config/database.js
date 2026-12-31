const { Pool } = require('pg');
const env = require('./env');
const logger = require('../utils/logger');

const pool = new Pool({
    connectionString: env.DATABASE_URL
});

pool.on('error', (err) => {
    logger.error('Unexpected error on idle client', err);
    process.exit(-1);
});

const ensureSchema = async (client) => {
    await client.query(`
        ALTER TABLE sessions ADD COLUMN IF NOT EXISTS activity_position VARCHAR(120);
        ALTER TABLE sessions ALTER COLUMN worker_id DROP NOT NULL;
        CREATE INDEX IF NOT EXISTS idx_session_data_name_recorded_at
            ON session_data(session_name, recorded_at ASC);
    `);
    logger.info('PostgreSQL schema verified and migrated');
};

const connectDB = async () => {
    try {
        const client = await pool.connect();
        logger.info('Connected to PostgreSQL database');
        try {
            await ensureSchema(client);
        } finally {
            client.release();
        }
    } catch (err) {
        logger.error('Failed to connect to PostgreSQL database:', err.message);
        process.exit(1);
    }
};

module.exports = {
    pool,
    connectDB
};
