// backend/middleware/adminOnly.js
const isAdminEnabled = () => process.env.ENABLE_ADMIN_API === 'true';

const adminOnly = (req, res, next) => {
  if (!isAdminEnabled()) {
    return res.status(403).json({
      error: 'Chức năng thêm/sửa/xóa đã bị tắt trên môi trường public.'
    });
  }
  next();
};

module.exports = { adminOnly, isAdminEnabled };