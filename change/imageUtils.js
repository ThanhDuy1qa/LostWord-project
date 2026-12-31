/**
 * Tiền tố URL Cloudinary cấu hình trong frontend/.env
 * VD: VITE_CLOUD_IMAGE_BASE=https://res.cloudinary.com/dcaqccq0j/image/upload
 */
const CLOUD_IMAGE_BASE = (import.meta.env.VITE_CLOUD_IMAGE_BASE || '').replace(/\/+$/, '');

/**
 * Chuyển đổi tất cả các ký tự đặc biệt nguy hiểm thành dạng chuỗi an toàn cho File System & URL
 */
export const sanitizePathString = (str) => {
  if (!str) return '';
  return String(str)
    .replaceAll('&', '_amp_')
    .replaceAll('%', '_pct_')
    .replaceAll('+', '_plus_')
    .replaceAll('=', '_eq_')
    .replaceAll('#', '_hash_')
    .replaceAll('?', '_qmark_')
    .replaceAll('!', '_excl_')
    .replaceAll(':', '_colon_')
    .replaceAll(';', '_semi_')
    .replaceAll('<', '_lt_')
    .replaceAll('>', '_gt_')
    .replaceAll('*', '_star_')
    .replaceAll('"', '_quote_')
    .replaceAll('|', '_pipe_')
    .replaceAll('/', '_slash_');
};

/**
 * Gắn prefix Cloudinary vào đường dẫn ảnh hiển thị nếu đã cấu hình VITE_CLOUD_IMAGE_BASE
 */
export const toCloudImageUrl = (localPath = '') => {
  if (!localPath) return '';
  const trimmed = String(localPath).trim().replace(/^\/?public/, '');
  if (/^https?:\/\//i.test(trimmed)) return trimmed;

  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  // Encode từng segment để các ký tự Unicode (như ☆) khớp chuẩn URL trên Cloudinary
  const encodedPath = normalizedPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');

  return CLOUD_IMAGE_BASE ? `${CLOUD_IMAGE_BASE}${encodedPath}` : encodedPath;
};

/**
 * Loại bỏ hậu tố "(Rebirth)" khỏi tên nhân vật để dùng chung ảnh với bản thường
 */
const stripRebirthSuffix = (name = '') => {
  return String(name).replace(/\s*\(Rebirth\)/gi, '').trim();
};

// =========================================================================
// 1. NHÓM HÀM XỬ LÝ LINK ẢNH NHÂN VẬT (FRIEND) - GỘP TỪ characterUtils.js
// =========================================================================

/**
 * Tạo đường dẫn ảnh chuẩn cho Friend khi nhập form / lưu DB (giữ path tương đối)
 */
export const buildFriendImageUrl = (name = '', universe = '') => {
  const baseName = stripRebirthSuffix(name);
  const cleanName = sanitizePathString(baseName.replace(/\s+/g, '_'));
  const cleanUniverse = sanitizePathString(String(universe).trim().replace(/\s+/g, '_'));

  if (!cleanName) return '';

  if (cleanUniverse) {
    return `/image/friend/${cleanUniverse}/${cleanName}.webp`;
  }
  return `/image/friend/${cleanName}.webp`;
};

/**
 * Chuẩn hóa URL ảnh Friend để hiển thị lên UI (tự động nối link Cloudinary)
 */
export const getFriendDisplayUrl = (imageUrl = '', universe = '', name = '') => {
  if (!imageUrl || imageUrl.trim() === '') {
    const fallbackPath = buildFriendImageUrl(name, universe) || '/image/default_friend.webp';
    return toCloudImageUrl(fallbackPath);
  }

  let url = imageUrl.trim();
  if (/^https?:\/\//i.test(url)) return url;
  if (!url.startsWith('/')) url = `/${url}`;

  // Xóa (Rebirth) hoặc _Rebirth nếu lỡ lưu trong chuỗi path
  url = url.replace(/_?\(Rebirth\)/gi, '');

  const parts = url.split('/');
  const cleanUniverse = sanitizePathString(String(universe || '').trim().replace(/\s+/g, '_'));

  if (parts[1] === 'image' && parts[2] === 'friend') {
    if (parts.length === 4) {
      const safeFile = sanitizePathString(parts[3]);
      url = cleanUniverse
        ? `/image/friend/${cleanUniverse}/${safeFile}`
        : `/image/friend/${safeFile}`;
    } else if (parts.length >= 5) {
      const safeFolder = sanitizePathString(parts[3]);
      const safeFile = sanitizePathString(parts[4]);
      url = `/image/friend/${safeFolder}/${safeFile}`;
    }
  } else if (parts.length === 2 && cleanUniverse) {
    // Trường hợp truyền vào chỉ là tên file (VD: "Reimu_Hakurei" hoặc "Reimu_Hakurei.webp")
    const safeFile = sanitizePathString(parts[1]);
    url = `/image/friend/${cleanUniverse}/${safeFile}`;
  }

  // Tự động thêm đuôi .webp nếu chưa có
  if (!/\.(webp|png|jpg|jpeg)$/i.test(url)) {
    url = `${url}.webp`;
  }

  return toCloudImageUrl(url);
};

/**
 * Hàm tương thích ngược từ characterUtils.js (tham số: universeRaw, imageUrlRaw)
 */
export const getCharacterImageUrl = (universeRaw, imageUrlRaw) => {
  const universe = universeRaw ? String(universeRaw).replace(/\s+/g, '') : 'B3';
  const rawPath = imageUrlRaw ? String(imageUrlRaw).trim() : '';
  const rawFileName = rawPath.split('/').pop().trim().replace(/\.(webp|png|jpg|jpeg)$/i, '');

  const folderName = sanitizePathString(universe);
  const fileName = sanitizePathString(rawFileName);

  return toCloudImageUrl(`/image/friend/${folderName}/${fileName}.webp`);
};

// =========================================================================
// 2. NHÓM HÀM XỬ LÝ LINK ẢNH STORY CARD
// =========================================================================

/**
 * Tạo đường dẫn ảnh Story Card để LƯU VÀO DATABASE (không có đuôi .webp)
 */
export const buildStoryCardImageUrl = (nameOrPath = '') => {
  if (!nameOrPath) return '';
  const rawFileName = String(nameOrPath).split('/').pop().replace(/\.webp$/i, '');
  const safeFileName = sanitizePathString(rawFileName.trim().replace(/\s+/g, '_'));
  return safeFileName ? `/image/storycard/${safeFileName}` : '';
};

/**
 * Chuẩn hóa URL ảnh Story Card để HIỂN THỊ LÊN UI (tự động nối link Cloudinary)
 */
export const getStoryCardImageUrl = (imageUrlRaw) => {
  if (!imageUrlRaw) return toCloudImageUrl('/image/storycard/default.webp');

  const rawPath = String(imageUrlRaw).trim();
  if (/^https?:\/\//i.test(rawPath)) return rawPath;

  const rawFileName = rawPath.split('/').pop().trim().replace(/\.(webp|png|jpg|jpeg)$/i, '');
  const safeFileName = sanitizePathString(rawFileName);

  return toCloudImageUrl(`/image/storycard/${safeFileName}.webp`);
};

// =========================================================================
// 3. NHÓM HÀM LẤY ICON UI, ROLE, BULLET, BARRIER, DIRECTION, TYPE & FIELD
// =========================================================================

const ROLE_SHORT_MAP = {
  Attack: 'ATK',
  Defense: 'DEF',
  Support: 'SUPP',
  Heal: 'HEAL',
  Speed: 'SPD',
  Destroy: 'DEST',
  Technical: 'TEC',
  Debuff: 'DBF',
};

/**
 * Lấy icon Role chuẩn (hỗ trợ cả dạng ngắn ATK_icon.png như characterUtils cũ)
 */
export const getRoleIconUrl = (role = '') => {
  if (!role) return '';
  const trimmed = String(role).trim();
  const normalizedRole = trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
  const shortRole = ROLE_SHORT_MAP[normalizedRole] || ROLE_SHORT_MAP[trimmed];

  if (shortRole) {
    return toCloudImageUrl(`/image/role/${shortRole}_icon.png`);
  }
  return toCloudImageUrl(`/image/role/${trimmed}.png`);
};

/**
 * Lấy icon loại đạn (Bullet Type) cho SpellCardBulletsForm & BulletLineCard
 */
export const getBulletIconUrl = (bulletType = '') => {
  if (!bulletType) return '';
  const cleanBullet = String(bulletType).trim().toUpperCase();
  const fileMap = {
    NORMAL: 'Normal',
    SLASH: 'Slash',
    HARD: 'Hard',
    HEAVY: 'Heavy',
    SHARP: 'Sharp',
    ENERGY: 'Energy',
    LASER: 'Laser',
    MISSILE: 'Missile',
    BODY: 'Body',
    LIQUID: 'Liquid',
    OFUDA: 'Ofuda',
    LIGHT: 'Light',
    SPELL: 'Spell',
  };
  const fileName = fileMap[cleanBullet] || (cleanBullet.charAt(0) + cleanBullet.slice(1).toLowerCase());
  return toCloudImageUrl(`/image/bullet/${fileName}.webp`);
};

export const getBarrierIconUrl = (barrierName = '') => {
  if (!barrierName) return '';
  const cleanName = String(barrierName).trim();
  return toCloudImageUrl(`/image/barrier/${cleanName}.webp`);
};

export const getDirectionIconUrl = (dir = '') => {
  if (!dir) return '';
  const cleanDir = String(dir).trim();
  return toCloudImageUrl(`/image/direction/${cleanDir}.png`);
};

export const getStoryCardTypeIconUrl = (type = '') => {
  if (!type) return '';
  const cleanType = String(type).trim();
  return toCloudImageUrl(`/image/type/${cleanType}.png`);
};

export const getRebirthIconUrl = () => toCloudImageUrl('/image/ui/Rebirth.png');

const FIELD_STAT_FILE_MAP = {
  YIN_ATK: 'YinAtk',
  YANG_ATK: 'YangAtk',
  YIN_DEF: 'YinDef',
  YANG_DEF: 'YangDef',
  CRIT_ATK: 'CritAtk',
  CRIT_DEF: 'CritDef',
  CRIT_ACC: 'CritAcc',
  CRIT_EVA: 'CritEva',
  AGI: 'Agi',
  ACC: 'Acc',
  EVA: 'Eva',
  SLASH: 'Slash',
  HARD: 'Hard',
  ENERGY: 'Energy',
  LASER: 'Laser',
  MISSILE: 'Missile',
  BODY: 'Body',
  NORMAL: 'Normal',
  LIQUID: 'Liquid',
  HEAVY: 'Heavy',
  SHARP: 'Sharp',
};

const ELEMENT_CODE_MAP = {
  FIRE: 'FI',
  WATER: 'WA',
  WOOD: 'WO',
  METAL: 'ME',
  EARTH: 'EA',
  SUN: 'SU',
  MOON: 'MO',
  STAR: 'ST',
  NO: 'NO',
};

/**
 * Lấy icon nguyên tố dạng 2 ký tự (.png) từ /image/element/
 */
export const getElementIconUrl = (element = '') => {
  if (!element) return '';
  const upper = String(element).trim().toUpperCase();
  const code = ELEMENT_CODE_MAP[upper] || upper.slice(0, 2);
  return toCloudImageUrl(`/image/element/${code}.png`);
};
/**
 * Tự động trả về đường dẫn icon chuẩn cho FIELD_EFFECT và SECRET_SEAL
 */
export const getFieldOrSealIconUrl = (effectCode, fieldStat = '', direction = 'UP') => {
  const code = String(effectCode || '').toUpperCase();
  const prefix = code === 'SECRET_SEAL' ? 'Membrane' : 'Field';
  const statKey = String(fieldStat || '').trim().toUpperCase();
  const statPart = FIELD_STAT_FILE_MAP[statKey] || '';
  const dirPart = direction === 'DOWN' ? 'Down' : 'Up';

  return toCloudImageUrl(`/image/inline/${prefix}${statPart}${dirPart}.webp`);
};

/**
 * Chèn tham số biến đổi vào URL Cloudinary ngay sau /image/upload/
 * Giữ nguyên nếu là ảnh local, link ngoài, hoặc đã có sẵn transform đó
 */
export const applyCloudinaryTransform = (url = '', transform = '') => {
  if (!url || !transform) return url;
  const cleanTransform = String(transform).replace(/^\/+|\/+$/g, '');
  if (!cleanTransform) return url;

  const uploadMarker = '/image/upload/';
  if (!url.includes('res.cloudinary.com')) return url;

  const markerIndex = url.indexOf(uploadMarker);
  if (markerIndex === -1) return url;

  const prefix = url.slice(0, markerIndex + uploadMarker.length);
  const rest = url.slice(markerIndex + uploadMarker.length);

  if (rest.startsWith(`${cleanTransform}/`)) return url;
  return `${prefix}${cleanTransform}/${rest}`;
};