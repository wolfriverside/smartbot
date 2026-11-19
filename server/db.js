import pg from 'pg';
import 'dotenv/config';

const { Pool } = pg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

export const initDB = async () => {
  try {
    // 1. Create weather_logs table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS weather_logs (
        id SERIAL PRIMARY KEY,
        city VARCHAR(50) NOT NULL,
        temperature DECIMAL(5,2),
        humidity DECIMAL(5,2),
        description VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 2. Create chat_logs table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS chat_logs (
        id SERIAL PRIMARY KEY,
        role VARCHAR(20) NOT NULL,
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log("✅ 資料庫連線成功，表格初始化完成");
  } catch (err) {
    console.error("❌ 資料庫初始化失敗:", err);
  }
};

export default pool;
