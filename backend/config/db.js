require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 4000, // Cổng mặc định TiDB Cloud Starter
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: {
    minVersion: 'TLSv1.2',
    rejectUnauthorized: true // TiDB Cloud bắt buộc xác thực TLS
  },
  waitForConnections: true,
  connectionLimit: 10,
  maxIdle: 5, // Giới hạn số kết nối nhàn rỗi giữ trong pool
  idleTimeout: 30000, // Tự đóng kết nối nhàn rỗi sau 30s trước khi TiDB ngắt
  queueLimit: 0,
  enableKeepAlive: true, // Gửi gói tin ping giữ kết nối sống liên tục
  keepAliveInitialDelay: 10000, // Gửi keep-alive mỗi 10 giây
  connectTimeout: 20000 // Chờ tối đa 20s khi TiDB Cloud vừa thức dậy
});

// Ngăn Node.js crash khi TiDB chủ động reset socket
pool.on('error', (err) => {
  console.error('⚠️ TiDB MySQL Pool Error:', err.code || err.message);
});

module.exports = pool;