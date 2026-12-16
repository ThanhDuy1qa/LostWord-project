require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 20096, // Cổng Aiven MySQL
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: {
    rejectUnauthorized: false // Bắt buộc đối với Aiven MySQL
  },
  waitForConnections: true,
  connectionLimit: 10,
  maxIdle: 5, // Giới hạn số kết nối nhàn rỗi giữ trong pool
  idleTimeout: 30000, // Tự đóng kết nối nhàn rỗi sau 30s trước khi Aiven ngắt
  queueLimit: 0,
  enableKeepAlive: true, // Gửi gói tin ping giữ kết nối sống liên tục
  keepAliveInitialDelay: 10000, // Gửi keep-alive mỗi 10 giây
  connectTimeout: 20000 // Chờ tối đa 20s khi Aiven vừa thức dậy
});

// Ngăn Node.js crash (sập cổng 5000) khi Aiven chủ động reset socket
pool.on('error', (err) => {
  console.error('⚠️ Aiven MySQL Pool Error:', err.code || err.message);
});

module.exports = pool;