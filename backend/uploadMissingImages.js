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
  if (!fs.existsSync(dirPath)) return arrayOfFiles;
  const files = fs.readdirSync(dirPath);
  for (const file of files) {
    const fullPath = path.join(dirPath, file);
    if (fs.statSync(fullPath).isDirectory()) {
      getAllFiles(fullPath, arrayOfFiles);
    } else if (/\.(webp|png|jpg|jpeg|gif|svg)$/i.test(file)) {
      arrayOfFiles.push(fullPath);
    }
  }
  return arrayOfFiles;
}

// Lấy toàn bộ public_id đã có trên Cloudinary (trong thư mục image/)
async function getExistingCloudinaryIds(prefix = 'image/') {
  const existing = new Set();
  let nextCursor = null;

  do {
    const res = await cloudinary.api.resources({
      type: 'upload',
      resource_type: 'image',
      prefix,
      max_results: 500,
      ...(nextCursor ? { next_cursor: nextCursor } : {}),
    });

    for (const item of res.resources || []) {
      existing.add(item.public_id);
    }
    nextCursor = res.next_cursor || null;
  } while (nextCursor);

  return existing;
}

async function uploadMissing() {
  console.log(`Đang quét ảnh cục bộ trong: ${LOCAL_IMAGE_DIR}`);
  const allFiles = getAllFiles(LOCAL_IMAGE_DIR);
  console.log(`Tìm thấy ${allFiles.length} ảnh cục bộ.`);

  console.log('Đang lấy danh sách ảnh hiện có trên Cloudinary...');
  const existingIds = await getExistingCloudinaryIds('image/');
  console.log(`Hiện có ${existingIds.size} ảnh trên Cloudinary.`);

  // Chỉ lọc các file chưa có trên Cloudinary
  const missingFiles = allFiles.filter((filePath) => {
    const relativePath = path.relative(PUBLIC_ROOT, filePath).replace(/\\/g, '/');
    const parsed = path.parse(relativePath);
    const safeDir = sanitizeCloudPublicId(parsed.dir);
    const safeName = sanitizeCloudPublicId(parsed.name);
    const fullPublicId = `${safeDir}/${safeName}`;
    return !existingIds.has(fullPublicId);
  });

  console.log(`Cần upload mới: ${missingFiles.length} ảnh.`);

  let uploaded = 0;
  let failed = 0;

  for (let i = 0; i < missingFiles.length; i++) {
    const filePath = missingFiles[i];
    const relativePath = path.relative(PUBLIC_ROOT, filePath).replace(/\\/g, '/');
    const parsed = path.parse(relativePath);

    const safeDir = sanitizeCloudPublicId(parsed.dir);
    const safeName = sanitizeCloudPublicId(parsed.name);
    const fullPublicId = `${safeDir}/${safeName}`;

    try {
      await cloudinary.uploader.upload(filePath, {
        public_id: fullPublicId,
        asset_folder: safeDir,
        overwrite: false,
        resource_type: 'image',
      });
      uploaded++;
      console.log(`[${i + 1}/${missingFiles.length}] UPLOADED: ${fullPublicId}`);
    } catch (err) {
      failed++;
      console.error(`[${i + 1}/${missingFiles.length}] LỖI (${fullPublicId}):`, err.message);
    }
  }

  console.log('--- HOÀN TẤT ---');
  console.log(`Đã upload mới: ${uploaded}`);
  console.log(`Đã bỏ qua (đã có): ${allFiles.length - missingFiles.length}`);
  console.log(`Lỗi: ${failed}`);
}

uploadMissing();