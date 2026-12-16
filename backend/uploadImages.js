// backend/uploadImages.js
require('dotenv').config();
const cloudinary = require('cloudinary').v2;
const fs = require('fs');
const path = require('path');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const PUBLIC_ROOT = path.resolve(__dirname, '..', 'frontend', 'public');
const LOCAL_IMAGE_DIR = path.join(PUBLIC_ROOT, 'image');

// Chuẩn hóa các ký tự Cloudinary cấm trong public_id (&, %, +, =, #, <, >, ?)
const sanitizeCloudPublicId = (str = '') =>
  String(str)
    .replaceAll('&', '_amp_')
    .replaceAll('%', '_pct_')
    .replaceAll('+', '_plus_')
    .replaceAll('=', '_eq_')
    .replaceAll('#', '_hash_')
    .replaceAll('?', '_qmark_')
    .replaceAll('<', '_lt_')
    .replaceAll('>', '_gt_');

function getAllFiles(dirPath, arrayOfFiles = []) {
  const files = fs.readdirSync(dirPath);
  for (const file of files) {
    const fullPath = path.join(dirPath, file);
    if (fs.statSync(fullPath).isDirectory()) {
      getAllFiles(fullPath, arrayOfFiles);
    } else if (/\.(webp|png|jpg|jpeg)$/i.test(file)) {
      arrayOfFiles.push(fullPath);
    }
  }
  return arrayOfFiles;
}

async function uploadAll() {
  const allFiles = getAllFiles(LOCAL_IMAGE_DIR);
  // Chỉ lọc các file có chứa ký tự đặc biệt (&, %, +, =...) để upload bổ sung nhanh
  // Đổi thành `const targetFiles = allFiles;` nếu muốn quét lại toàn bộ
  const targetFiles = allFiles.filter((fp) => /[&%+=#?<>]/.test(path.relative(PUBLIC_ROOT, fp)));

  console.log(`Tìm thấy ${targetFiles.length} file cần upload bổ sung.`);

  for (let i = 0; i < targetFiles.length; i++) {
    const filePath = targetFiles[i];
    const relativePath = path.relative(PUBLIC_ROOT, filePath).replace(/\\/g, '/');
    const parsed = path.parse(relativePath);

    const safeDir = sanitizeCloudPublicId(parsed.dir);
    const safeName = sanitizeCloudPublicId(parsed.name);
    const fullPublicId = `${safeDir}/${safeName}`;

    try {
      await cloudinary.uploader.upload(filePath, {
        public_id: fullPublicId,
        asset_folder: safeDir,
        overwrite: true,
        resource_type: 'image',
      });
      console.log(`[${i + 1}/${targetFiles.length}] OK: ${fullPublicId}`);
    } catch (err) {
      console.error(`[${i + 1}/${targetFiles.length}] LỖI (${fullPublicId}):`, err.message);
    }
  }
  console.log('Hoàn tất upload bổ sung lên Cloudinary!');
}

uploadAll();