const fs = require('fs').promises;
const path = require('path');
const pool = require('../config/db');

const ROOT_DIR = path.join(__dirname, '../../frontend/public/image/friend');
const FRIENDS_JSON_DIR = path.join(__dirname, '../../frontend/public/data/friends');

let cachedEffectCodes = null;
let cachedEffectTime = 0;

let cachedFriendsList = null;
let cachedFriendsTime = 0;
const FRIENDS_CACHE_TTL = 60 * 60 * 1000; // Cache danh sách nhân vật 1 giờ (tự xóa khi có thêm/sửa/xóa)

let cachedSearchIndex = null;
let cachedSearchIndexTime = 0;

const friendDetailCache = new Map();
const MAX_FRIEND_DETAIL_CACHE = 150;

const setFriendDetailCache = (key, data) => {
  if (friendDetailCache.size >= MAX_FRIEND_DETAIL_CACHE) {
    const oldestKey = friendDetailCache.keys().next().value;
    if (oldestKey !== undefined) friendDetailCache.delete(oldestKey);
  }
  friendDetailCache.set(key, { data, time: Date.now() });
};

const invalidateFriendsCache = () => {
  cachedFriendsList = null;
  cachedFriendsTime = 0;
  cachedSearchIndex = null;
  cachedSearchIndexTime = 0;
  friendDetailCache.clear();
};
const getValidEffectCodes = async (connection) => {
  const now = Date.now();
  if (cachedEffectCodes && now - cachedEffectTime < 5 * 60 * 1000) {
    return cachedEffectCodes;
  }
  const [effectRows] = await connection.query('SELECT effect_code FROM effect');
  cachedEffectCodes = new Set(effectRows.map(e => String(e.effect_code).trim().toUpperCase()));
  cachedEffectTime = now;
  return cachedEffectCodes;
};

let cachedBulletPropDict = null;
let cachedBulletPropTime = 0;

const getBulletPropertyDict = async (connection) => {
  const now = Date.now();
  if (cachedBulletPropDict && now - cachedBulletPropTime < 5 * 60 * 1000) {
    return cachedBulletPropDict;
  }
  const [rows] = await connection.query(
    'SELECT property_code, property_name, category, template_text, default_value, icon_url, sort_order FROM bullet_property_dict ORDER BY sort_order ASC'
  );
  const byCode = new Map();
  rows.forEach((r) => byCode.set(String(r.property_code).toUpperCase(), r));
  cachedBulletPropDict = { list: rows, byCode };
  cachedBulletPropTime = now;
  return cachedBulletPropDict;
};

// API lấy danh sách từ điển Bullet Property cho Frontend Editor
const getBulletPropertiesDict = async (req, res) => {
  try {
    const dict = await getBulletPropertyDict(pool);
    res.status(200).json(dict.list);
  } catch (error) {
    console.error('Lỗi lấy từ điển bullet_property_dict:', error);
    res.status(500).json({ error: 'Không thể lấy từ điển thuộc tính đạn' });
  }
};

const normalizeTarget = (raw) => {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'SELF') return 'SELF';
  if (upper === 'ALLIES' || upper === 'PARTY') return 'ALLIES';
  if (upper === 'ENEMIES' || upper === 'ALL_ENEMIES') return 'ENEMIES';
  if (upper === 'TARGET' || upper === 'ENEMY') return 'TARGET';
  return 'TARGET';
};

const formatTargetDisplay = (t) => {
  const norm = normalizeTarget(t);
  if (norm === 'SELF') return 'Self';
  if (norm === 'ALLIES') return 'Allies';
  if (norm === 'ENEMIES') return 'Enemies';
  return 'Target';
};

// Dựng chuỗi hiển thị từ template_text của bảng bullet_property_dict
const formatBulletPropertyText = (row) => {
  const tpl = row.template_text || '';
  const cat = row.category;

  if (cat === 'TAG') return tpl;

  if (cat === 'SCALE') {
    const val = row.value !== null && row.value !== undefined ? Number(row.value) : Number(row.default_value || 100);
    return tpl.replace('{value}', val);
  }

  if (cat === 'IMPACT') {
    return tpl.replace('{target}', formatTargetDisplay(row.target));
  }

  if (cat === 'ANOMALY') {
    const subMap = {
      POISON: 'Poisons',
      PARALYZE: 'Paralyzes',
      BURN: 'Burns',
      FREEZE: 'Freezes',
      BLIND: 'Blinds'
    };
    const subLabel = subMap[String(row.sub_type || '').toUpperCase()] || row.sub_type || 'Poisons';
    const val = row.value !== null && row.value !== undefined ? Number(row.value).toFixed(2) : '0.30';
    const dur = row.duration || 3;
    return tpl
      .replace('{target}', formatTargetDisplay(row.target))
      .replace('{sub_type}', subLabel)
      .replace('{value}', val)
      .replace('{duration}', dur);
  }

  if (cat === 'STATUS_BUFF') {
    const effName = row.effect_name || row.effect_code || '';
    const sign = row.direction === 'DOWN' ? '-' : '+';
    const val = row.value !== null && row.value !== undefined ? Number(row.value).toFixed(1) : '1.0';
    const dur = row.duration || 1;
    return tpl
      .replace('{target}', formatTargetDisplay(row.target))
      .replace('{effect_name}', effName)
      .replace(/\{direction\}\s*/, sign)
      .replace('{value}', val)
      .replace('{duration}', dur);
  }

  return tpl;
};

// Chuẩn hóa dữ liệu property (Object hoặc String text cũ) thành 1 dòng INSERT cho bảng bulletproperty
const normalizeBulletPropertyRow = (prop, bulletPropByCode, validEffectCodes) => {
  const safeNum = (v, def = null) => {
    if (v === null || v === undefined || v === '') return def;
    const n = Number(v);
    return Number.isNaN(n) ? def : n;
  };

  // Trường hợp 1: Frontend gửi lên Object có sẵn property_code
  if (prop && typeof prop === 'object' && prop.property_code) {
    const code = String(prop.property_code).trim().toUpperCase();
    const dictItem = bulletPropByCode.get(code);
    if (!dictItem) return null;

    if (code === 'IMPACT' || code === 'DELAY') {
      return {
        property_code: code,
        target: normalizeTarget(prop.target),
        effect_code: null,
        sub_type: null,
        direction: null,
        value: null,
        duration: 1
      };
    }

    if (code === 'BARRIER_ANOMALY') {
      return {
        property_code: 'BARRIER_ANOMALY',
        target: normalizeTarget(prop.target),
        effect_code: null,
        sub_type: String(prop.sub_type || 'POISON').toUpperCase(),
        direction: null,
        value: safeNum(prop.value, 0.3),
        duration: safeNum(prop.duration, 3)
      };
    }

    if (code === 'STATUS_BUFF') {
      const effCode = ensureValidEffectCode(prop.effect_code, prop.effect_text || '', validEffectCodes);
      return {
        property_code: 'STATUS_BUFF',
        target: normalizeTarget(prop.target),
        effect_code: effCode,
        sub_type: null,
        direction: prop.direction === 'DOWN' ? 'DOWN' : 'UP',
        value: safeNum(prop.value, 1),
        duration: safeNum(prop.duration, 1)
      };
    }

    if (dictItem.category === 'SCALE') {
      return {
        property_code: code,
        target: null,
        effect_code: null,
        sub_type: null,
        direction: null,
        value: safeNum(prop.value, Number(dictItem.default_value ?? 100)),
        duration: null
      };
    }

    // Nhóm TAG cố định
    return {
      property_code: code,
      target: null,
      effect_code: null,
      sub_type: null,
      direction: null,
      value: null,
      duration: null
    };
  }

  // Trường hợp 2: Frontend gửi Object STATUS_BUFF từ EffectRowItem (có effect_code nhưng chưa có property_code)
  if (prop && typeof prop === 'object' && prop.effect_code) {
    const effCode = ensureValidEffectCode(prop.effect_code, prop.effect_text || '', validEffectCodes);
    return {
      property_code: 'STATUS_BUFF',
      target: normalizeTarget(prop.target),
      effect_code: effCode,
      sub_type: null,
      direction: prop.direction === 'DOWN' ? 'DOWN' : 'UP',
      value: safeNum(prop.value, 1),
      duration: safeNum(prop.duration, 1)
    };
  }

  // Trường hợp 3: Dữ liệu dạng chuỗi text (VD: từ file JSON autofill)
  const str = String(prop || '').trim();
  if (!str) return null;
  const lower = str.toLowerCase();

  const tagMap = [
    ['[elastic]', 'ELASTIC'],
    ['[explosive]', 'EXPLOSIVE'],
    ['[precise]', 'PRECISE'],
    ['[specular]', 'SPECULAR'],
    ['[piercing]', 'PIERCING'],
    ['[sure-hit]', 'SURE_HIT'],
    ['[incineration]', 'INCINERATION'],
    ['[discharge]', 'DISCHARGE'],
    ['[melting]', 'MELTING'],
    ['[toxic]', 'TOXIC'],
    ['[flash]', 'FLASH'],
  ];
  for (const [prefix, code] of tagMap) {
    if (lower.startsWith(prefix) && bulletPropByCode.has(code)) {
      return {
        property_code: code,
        target: null,
        effect_code: null,
        sub_type: null,
        direction: null,
        value: null,
        duration: null
      };
    }
  }

  const scaleMap = [
    ['[slice]', 'SLICE', 100],
    ['[hard]', 'HARD', 100],
    ['[rebound]', 'REBOUND', 50],
    ['[absorb]', 'ABSORB', 10],
  ];
  for (const [prefix, code, defVal] of scaleMap) {
    if (lower.startsWith(prefix) && bulletPropByCode.has(code)) {
      const m = str.match(/\d+(?:\.\d+)?/);
      return {
        property_code: code,
        target: null,
        effect_code: null,
        sub_type: null,
        direction: null,
        value: m ? Number(m[0]) : defVal,
        duration: null
      };
    }
  }

  // Map Impact / Delay (luôn là 1 turn)
  if (/\b(impact|delay)\b/i.test(lower) && /^\[\s*(target|self|allies|enemies)\s*\]/i.test(str)) {
    const tMatch = str.match(/^\[\s*(target|self|allies|enemies)\s*\]/i);
    const propCode = /\bdelay\b/i.test(lower) ? 'DELAY' : 'IMPACT';
    if (bulletPropByCode.has(propCode)) {
      return {
        property_code: propCode,
        target: normalizeTarget(tMatch ? tMatch[1] : 'TARGET'),
        effect_code: null,
        sub_type: null,
        direction: null,
        value: null,
        duration: 1
      };
    }
  }

  // Map Barrier Anomaly
  const anomMatch = str.match(
    /^\[\s*(target|self|allies|enemies)\s*\]\s*(poisons?|paralyzes?|burns?|freezes?|blinds?)\s*([\d.]+)\s*barrier\(?s\)?\s*\(\s*(\d+)\s*turns?\s*\)/i
  );
  if (anomMatch) {
    const rawSub = anomMatch[2].toUpperCase();
    const subType = rawSub.startsWith('POISON')
      ? 'POISON'
      : rawSub.startsWith('PARALYZE')
      ? 'PARALYZE'
      : rawSub.startsWith('BURN')
      ? 'BURN'
      : rawSub.startsWith('FREEZE')
      ? 'FREEZE'
      : 'BLIND';

    return {
      property_code: 'BARRIER_ANOMALY',
      target: normalizeTarget(anomMatch[1]),
      effect_code: null,
      sub_type: subType,
      direction: null,
      value: Number(anomMatch[3]),
      duration: Number(anomMatch[4])
    };
  }

  // Map Status Buff inline: "[Self] Evasion +1.0 (2 turns)"
  const buffMatch = str.match(
    /^\[\s*(target|self|allies|enemies|party)\s*\]\s*(.+?)\s*([+-])\s*([\d.]+)\s*\(\s*(\d+)\s*turns?\s*\)/i
  );
  if (buffMatch) {
    const effCode = ensureValidEffectCode('', buffMatch[2], validEffectCodes);
    return {
      property_code: 'STATUS_BUFF',
      target: normalizeTarget(buffMatch[1]),
      effect_code: effCode,
      sub_type: null,
      direction: buffMatch[3] === '-' ? 'DOWN' : 'UP',
      value: Number(buffMatch[4]),
      duration: Number(buffMatch[5])
    };
  }

  return null;
};

const mapFolder = (u) => {
  if (!u) return '';
  return u.replaceAll('>', '__').replaceAll('<', '_').replaceAll('#', '%');
};

const EFFECT_PATTERNS = [
  [/secret\s*seal|membrane|max\s*barriers.*down|max\s*spirit\s*power.*down/i, 'SECRET_SEAL'],
  [/\[field\]/i, 'FIELD_EFFECT'],
  [/reduces?\s+[\d.]+%.*dmg|dmg\s*reduction|incoming\s*dmg\s*reduction|dmg\s*taken/i, 'DMG_REDUCTION'],
  [/reduces?\s+skill\s*cds?|skill\s*cd\s*reduction|cooldown\s*reduction/i, 'SKILL_CD_REDUCTION'],
  [/stage\s*exp/i, 'STAGE_EXP_UP'],
  [/friendship/i, 'FRIENDSHIP_UP'],
  [/restore.*hp|heal.*hp|restores.*hp|hp recovery|hồi hp/i, 'HP_RECOVERY'],
  [/cleanse.*(?:barrier|anomal)|barrier\s*status\s*heal/i, 'BARRIER_STATUS_HEAL'],
  [/unbind|remove.*bind|removes?.*debuff|clears?.*(?:bind|debuff)|xóa debuff/i, 'UNBIND'],
  [/dmg from unfavourable/i, 'DMG_FROM_UNFAVOURABLE'],
  [/dmg from favourable/i, 'DMG_FROM_FAVOURABLE'],
  [/dmg to resisted/i, 'DMG_TO_RESISTED'],
  [/dmg to effective/i, 'DMG_TO_EFFECTIVE'],
  [/resisted|resistence|resist/i, 'DMG_RES'],
  [/effective/i, 'DMG_EFFECTIVE'],
  [/spirit power rate|power scale/i, 'SPIRIT_POWER_RATE_UP'],
  [/spirit power|p up|sp up|p recovery/i, 'SPIRIT_POWER_UP'],
  [/barrier add|adds?\s+[\d.]*\s*barrier/i, 'BARRIER_ADD'],
  [/barrier recovery/i, 'BARRIER_RECOVERY'],
  [/crit atk ii/i, 'CRIT_ATK_II'],
  [/crit atk/i, 'CRIT_ATK'],
  [/crit def ii/i, 'CRIT_DEF_II'],
  [/crit def/i, 'CRIT_DEF'],
  [/crit accuracy ii|crit acc ii/i, 'CRIT_ACC_II'],
  [/crit accuracy|crit acc/i, 'CRIT_ACC'],
  [/yin atk ii/i, 'YIN_ATK_II'],
  [/yin atk|ying atk/i, 'YING_ATK'],
  [/yin def ii/i, 'YIN_DEF_II'],
  [/yin def|ying def/i, 'YING_DEF'],
  [/yang atk ii/i, 'YANG_ATK_II'],
  [/yang atk/i, 'YANG_ATK'],
  [/yang def ii/i, 'YANG_DEF_II'],
  [/yang def/i, 'YANG_DEF'],
  [/agility ii|agi ii/i, 'AGI_II'],
  [/agility|agi/i, 'AGI'],
  [/accuracy ii|acc ii/i, 'ACC_II'],
  [/accuracy|acc/i, 'ACC'],
  [/crit evasion ii|crit eva ii/i, 'CRIT_EVA_II'],
  [/crit evasion|crit eva/i, 'CRIT_EVA'],
  [/evasion ii|eva ii/i, 'EVA_II'],
  [/evasion|eva/i, 'EVA'],
  [/focus/i, 'FOCUS'],
  [/burn/i, 'ANOMALY_BURN'],
  [/freeze/i, 'ANOMALY_FREEZE'],
  [/paralyze/i, 'ANOMALY_PARALYZE'],
  [/poison/i, 'ANOMALY_POISON'],
  [/blind|dark/i, 'ANOMALY_BLIND']
];

const ensureValidEffectCode = (rawCode, rawText, validCodesSet) => {
  if (rawCode && validCodesSet.has(String(rawCode).trim().toUpperCase())) {
    return String(rawCode).trim().toUpperCase();
  }
  const text = String(rawText || '').toLowerCase();
  for (const [pattern, code] of EFFECT_PATTERNS) {
    if (pattern.test(text)) return code;
  }
  return 'DMG_UP';
};

const parseBulletStats = (bl = {}) => {
  const raw = String(bl.raw_stats || '');
  const m = raw.match(/PWR\s+([\d.]+)\s+ACC\s+([\d.]+)%?\s+CRI\s+([\d.]+)%?\s+x(\d+)(?:\s+(\d+))?/i);

  const numOr = (val, fallback) => {
    if (val === undefined || val === null || val === '') return fallback;
    const n = Number(val);
    return Number.isNaN(n) ? fallback : n;
  };

  return {
    pwr: numOr(bl.pwr ?? bl.power, m ? parseFloat(m[1]) : 0),
    acc: numOr(bl.acc ?? bl.accuracy, m ? parseInt(m[2], 10) : 100),
    cri: numOr(bl.cri ?? bl.crit_rate ?? bl.crit, m ? parseInt(m[3], 10) : 0),
    bullet_count: numOr(bl.bullet_count ?? bl.count, m ? parseInt(m[4], 10) : 1),
    boost_cost: numOr(bl.boost_cost ?? bl.p_cost, m && m[5] !== undefined ? parseInt(m[5], 10) : 0),
  };
};

const normalizeDamageType = (damageType, rawStats = '') => {
  const upper = String(damageType || '').trim().toUpperCase();
  if (upper.includes('YIN')) return 'YIN';
  if (upper.includes('YANG')) return 'YANG';
  if (/\byin\b/i.test(String(rawStats || ''))) return 'YIN';
  return 'YANG';
};

// 1. Lấy danh sách nhân vật gọn nhẹ cho trang List
const getAllFriends = async (req, res) => {
  try {
    const now = Date.now();
    if (cachedFriendsList && now - cachedFriendsTime < FRIENDS_CACHE_TTL) {
      res.set('Cache-Control', 'public, max-age=1800, stale-while-revalidate=3600');
      return res.status(200).json(cachedFriendsList);
    }

    const [rows] = await pool.query(`
      SELECT 
        f.friend_id,
        f.name,
        f.universe,
        f.role,
        f.is_rebirth,
        COALESCE(NULLIF(f.image_url, ''), base.image_url) AS image_url
      FROM friend f
      LEFT JOIN friend base ON f.base_friend_id = base.friend_id
      ORDER BY f.is_rebirth ASC, f.sort_order ASC, f.friend_id ASC
    `);

    cachedFriendsList = rows;
    cachedFriendsTime = now;

    res.set('Cache-Control', 'public, max-age=1800, stale-while-revalidate=3600');
    res.status(200).json(rows);
  } catch (error) {
    console.error("Lỗi Database:", error);
    res.status(500).json({ error: "Không thể lấy dữ liệu nhân vật" });
  }
};

// 2. Thêm nhân vật
const addFriend = async (req, res) => {
  try {
    const { name, rarity_code, universe, role, image_url, is_rebirth, base_friend_id } = req.body;

    if (is_rebirth) {
      const [existing] = await pool.query(
        `SELECT friend_id FROM friend 
         WHERE is_rebirth = 1 
           AND (
             (base_friend_id IS NOT NULL AND base_friend_id = ?) 
             OR (universe = ? AND LOWER(name) = LOWER(?))
           )`,
        [base_friend_id || 0, universe || '', name || '']
      );
      if (existing.length > 0) {
        return res.status(400).json({ error: "Nhân vật tái sinh đã tồn tại" });
      }
    }
    if (universe) {
      const folderName = mapFolder(universe);
      const universeDirPath = path.join(ROOT_DIR, folderName);
      await fs.mkdir(universeDirPath, { recursive: true });
    }

    const [result] = await pool.query(
      'INSERT INTO friend (name, rarity_code, universe, role, image_url, is_rebirth, base_friend_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        name,
        rarity_code || 'GENERAL',
        universe || '',
        role || 'Attack',
        image_url || '',
        is_rebirth ? 1 : 0,
        base_friend_id || null
      ]
    );

    invalidateFriendsCache();

    res.status(201).json({
      message: "Thêm nhân vật thành công!",
      friend_id: result.insertId
    });
  } catch (error) {
    console.error("Lỗi thêm nhân vật:", error);
    res.status(500).json({ error: "Lỗi server khi thêm dữ liệu nhân vật" });
  }
};

// 3. Cập nhật thông tin cơ bản nhân vật
const updateFriend = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, rarity_code, universe, role, image_url, is_rebirth, base_friend_id } = req.body;

    const [oldRecords] = await pool.query(
      'SELECT image_url, universe FROM friend WHERE friend_id = ?',
      [id]
    );
    if (oldRecords.length === 0) return res.status(404).json({ error: "Không tìm thấy" });

    const oldImageUrl = oldRecords[0].image_url;
    const oldUniverse = oldRecords[0].universe;

    if (oldImageUrl !== image_url || oldUniverse !== universe) {
      const oldFolder = mapFolder(oldUniverse);
      const newFolder = mapFolder(universe);
      const oldFileName = String(oldImageUrl || '')
        .split('/')
        .pop()
        .replace(/\.(webp|png|jpg|jpeg)$/i, '')
        .trim();
      const newFileName = String(image_url || '')
        .split('/')
        .pop()
        .replace(/\.(webp|png|jpg|jpeg)$/i, '')
        .trim();

      if (oldFileName && newFileName) {
        const oldFilePath = path.join(ROOT_DIR, oldFolder, `${oldFileName}.webp`);
        const newFilePath = path.join(ROOT_DIR, newFolder, `${newFileName}.webp`);

        try {
          await fs.access(oldFilePath);
          await fs.mkdir(path.dirname(newFilePath), { recursive: true });
          await fs.rename(oldFilePath, newFilePath);
        } catch (fileErr) {
          console.warn(`Không tìm thấy file cũ để đổi tên: ${oldFilePath}`);
        }
      }
    }

    await pool.query(
      'UPDATE friend SET name = ?, rarity_code = ?, universe = ?, role = ?, image_url = ?, is_rebirth = ?, base_friend_id = ? WHERE friend_id = ?',
      [
        name,
        rarity_code,
        universe,
        role,
        image_url,
        is_rebirth ? 1 : 0,
        base_friend_id || null,
        id
      ]
    );

    if (image_url) {
      await pool.query('UPDATE friend SET image_url = ? WHERE base_friend_id = ?', [image_url, id]);
    }

    invalidateFriendsCache();

    res.status(200).json({ message: "Cập nhật thành công!" });
  } catch (error) {
    console.error("Lỗi cập nhật nhân vật:", error);
    res.status(500).json({ error: "Lỗi server khi cập nhật dữ liệu." });
  }
};

// 4. Cập nhật thứ tự
const updateSortOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { sort_order } = req.body;
    await pool.query('UPDATE friend SET sort_order = ? WHERE friend_id = ?', [sort_order, id]);

    invalidateFriendsCache();

    res.status(200).json({ message: "Đã cập nhật thứ tự" });
  } catch (error) {
    res.status(500).json({ error: "Lỗi server" });
  }
};

// 5. Xóa nhân vật
const deleteFriend = async (req, res) => {
  const { id } = req.params;
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [oldRecords] = await connection.query(
      'SELECT image_url, universe FROM friend WHERE friend_id = ?',
      [id]
    );
    if (oldRecords.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Không tìm thấy nhân vật để xóa.' });
    }

    const oldImageUrl = oldRecords[0].image_url || '';
    const oldUniverse = oldRecords[0].universe || '';

    const [scRows] = await connection.query(
      'SELECT spellcard_id FROM spellcard WHERE friend_id = ?',
      [id]
    );
    if (scRows.length > 0) {
      const scIds = scRows.map((r) => r.spellcard_id);
      await connection.query(
        'DELETE bp FROM bulletproperty bp INNER JOIN bulletline bl ON bp.bullet_id = bl.bullet_id WHERE bl.spellcard_id IN (?)',
        [scIds]
      );
      await connection.query(
        'DELETE bk FROM bulletkiller bk INNER JOIN bulletline bl ON bk.bullet_id = bl.bullet_id WHERE bl.spellcard_id IN (?)',
        [scIds]
      );
      await connection.query('DELETE FROM bulletline WHERE spellcard_id IN (?)', [scIds]);
      await connection.query('DELETE FROM spellcardeffect WHERE spellcard_id IN (?)', [scIds]);
    }

    await connection.query('DELETE FROM spellcard WHERE friend_id = ?', [id]);
    await connection.query('DELETE FROM friendskilleffect WHERE friend_id = ?', [id]);
    await connection.query('DELETE FROM friendskill WHERE friend_id = ?', [id]);
    await connection.query('DELETE FROM friendability WHERE friend_id = ?', [id]);
    await connection.query('DELETE FROM friendpassive WHERE friend_id = ?', [id]);
    await connection.query('DELETE FROM friendtag WHERE friend_id = ?', [id]);
    await connection.query('DELETE FROM friendstat WHERE friend_id = ?', [id]);

    await connection.query('UPDATE friend SET base_friend_id = NULL WHERE base_friend_id = ?', [id]);

    const [result] = await connection.query('DELETE FROM friend WHERE friend_id = ?', [id]);
    if (result.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Không tìm thấy nhân vật để xóa.' });
    }

    await connection.commit();

    const rawFileName = String(oldImageUrl)
      .split('/')
      .pop()
      .replace(/\.(webp|png|jpg|jpeg)$/i, '')
      .trim();

    if (rawFileName) {
      const oldFolder = mapFolder(oldUniverse);
      const filePath = path.join(ROOT_DIR, oldFolder, `${rawFileName}.webp`);
      try {
        await fs.access(filePath);
        await fs.unlink(filePath);
      } catch (fileErr) {
        // Không tìm thấy file cục bộ thì bỏ qua
      }
    }

    invalidateFriendsCache();
    res.status(200).json({ message: 'Xóa nhân vật thành công!' });
  } catch (error) {
    await connection.rollback();
    console.error('Lỗi khi xóa nhân vật:', error);
    res.status(500).json({ error: 'Lỗi server khi xóa dữ liệu.', details: error.message });
  } finally {
    connection.release();
  }
};

const getRarities = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM rarity');
    res.status(200).json(rows);
  } catch (error) {
    res.status(500).json({ error: "Lỗi server khi lấy dữ liệu Rarity" });
  }
};

const getFriendSuggestions = async (req, res) => {
  try {
    const { universe = '', name = '' } = req.query;
    const [rows] = await pool.query(
      `SELECT 
         f.friend_id, f.name, f.universe, f.role, f.rarity_code, 
         COALESCE(NULLIF(f.image_url, ''), base.image_url) AS image_url, 
         f.is_rebirth, f.base_friend_id 
       FROM friend f
       LEFT JOIN friend base ON f.base_friend_id = base.friend_id
       WHERE f.universe LIKE ? AND f.name LIKE ? 
       LIMIT 10`,
      [`%${universe}%`, `%${name}%`]
    );
    res.status(200).json(rows);
  } catch (error) {
    res.status(500).json({ error: "Lỗi gợi ý nhân vật" });
  }
};

// 8. Đọc file JSON
const getFriendJsonData = async (req, res) => {
  try {
    const { filename } = req.params;
    const safeFileName = path.basename(filename);
    const cleanFileName = safeFileName.endsWith('.json') ? safeFileName : `${safeFileName}.json`;
    const filePath = path.join(FRIENDS_JSON_DIR, cleanFileName);

    await fs.access(filePath);
    const fileData = await fs.readFile(filePath, 'utf-8');
    res.status(200).json(JSON.parse(fileData));
  } catch (error) {
    res.status(500).json({ error: "Không thể đọc dữ liệu file JSON" });
  }
};

// 9. Lấy chi tiết nhân vật theo ID
const getFriendById = async (req, res) => {
  try {
    const { id } = req.params;
    const cacheKey = String(id).trim();
    const now = Date.now();
    const cached = friendDetailCache.get(cacheKey);
    if (cached && now - cached.time < FRIENDS_CACHE_TTL) {
      return res.status(200).json(cached.data);
    }

    const [
      [friends],
      [stats],
      [tags],
      [skills],
      [skillEffects],
      [abilities],
      [passives],
      [spellcards],
      [effects],
      [bullets],
      [props],
      [killers]
    ] = await Promise.all([
      pool.query(`
        SELECT f.*, COALESCE(NULLIF(f.image_url, ''), base.image_url) AS image_url
        FROM friend f LEFT JOIN friend base ON f.base_friend_id = base.friend_id
        WHERE f.friend_id = ?
      `, [id]),
      pool.query('SELECT * FROM friendstat WHERE friend_id = ?', [id]),
      pool.query('SELECT tag_name FROM friendtag WHERE friend_id = ?', [id]),
      pool.query('SELECT * FROM friendskill WHERE friend_id = ? ORDER BY skill_index', [id]),
      pool.query(`
        SELECT 
          fse.skill_index, fse.effect_index, fse.trigger_type, fse.target, fse.effect_code, fse.direction,
          fse.base_value, fse.value, fse.duration, fse.is_infinite, fse.field_stat, fse.sync_from_stat, fse.sync_to_stat,
          COALESCE(fse.extra_text, eff.effect_name, '') AS extra_text,
          COALESCE(fse.extra_text, eff.effect_name, '') AS effect_text,
          COALESCE(eff.effect_group, '') AS ui_group, COALESCE(eff.effect_name, '') AS effect_name
        FROM friendskilleffect fse
        LEFT JOIN effect eff ON fse.effect_code = eff.effect_code
        WHERE fse.friend_id = ? 
        ORDER BY fse.skill_index, fse.effect_index
      `, [id]),
      pool.query(`
        SELECT 
          fa.line_index, fa.trigger_type, fa.target, fa.effect_code,
          fa.direction, fa.value, fa.duration, fa.barrier_types,
          COALESCE(eff.effect_group, '') AS ui_group,
          COALESCE(eff.effect_name, '') AS effect_name
        FROM friendability fa
        LEFT JOIN effect eff ON fa.effect_code = eff.effect_code
        WHERE fa.friend_id = ? 
        ORDER BY fa.line_index
      `, [id]),
      pool.query(`
        SELECT 
          fp.passive_index, fp.trigger_type, fp.target, fp.effect_code,
          fp.direction, fp.value, fp.duration, fp.chance, fp.condition_text, fp.hp_condition,
          COALESCE(eff.effect_group, '') AS ui_group,
          COALESCE(eff.effect_name, '') AS effect_name
        FROM friendpassive fp
        LEFT JOIN effect eff ON fp.effect_code = eff.effect_code
        WHERE fp.friend_id = ? 
        ORDER BY fp.passive_index
      `, [id]),
      pool.query('SELECT * FROM spellcard WHERE friend_id = ? ORDER BY card_index', [id]),
      pool.query(`
        SELECT sce.spellcard_id, sce.effect_type, sce.effect_index, sce.target, sce.effect_code, sce.direction,
               sce.value, sce.duration, sce.is_infinite,
               COALESCE(eff.effect_group, '') AS ui_group, COALESCE(eff.effect_name, '') AS effect_name 
        FROM spellcardeffect sce
        INNER JOIN spellcard sc ON sce.spellcard_id = sc.spellcard_id
        LEFT JOIN effect eff ON sce.effect_code = eff.effect_code
        WHERE sc.friend_id = ?
        ORDER BY sce.effect_index
      `, [id]),
      pool.query(`
        SELECT bl.*
        FROM bulletline bl
        INNER JOIN spellcard sc ON bl.spellcard_id = sc.spellcard_id
        WHERE sc.friend_id = ?
        ORDER BY bl.line_index
      `, [id]),
      pool.query(`
        SELECT 
          bp.bullet_id, bp.property_index, bp.property_code, bp.target, bp.effect_code,
          bp.sub_type, bp.direction, bp.value, bp.duration,
          bpd.property_name, bpd.category, bpd.template_text, bpd.default_value, bpd.icon_url,
          eff.effect_name
        FROM bulletproperty bp
        INNER JOIN bulletline bl ON bp.bullet_id = bl.bullet_id
        INNER JOIN spellcard sc ON bl.spellcard_id = sc.spellcard_id
        INNER JOIN bullet_property_dict bpd ON bp.property_code = bpd.property_code
        LEFT JOIN effect eff ON bp.effect_code = eff.effect_code
        WHERE sc.friend_id = ?
        ORDER BY bp.property_index
      `, [id]),
      pool.query(`
        SELECT bk.bullet_id, bk.killer_name
        FROM bulletkiller bk
        INNER JOIN bulletline bl ON bk.bullet_id = bl.bullet_id
        INNER JOIN spellcard sc ON bl.spellcard_id = sc.spellcard_id
        WHERE sc.friend_id = ?
      `, [id])
    ]);

    if (friends.length === 0) return res.status(404).json({ error: "Không tìm thấy nhân vật" });
    const friend = friends[0];

    const formattedSkills = skills.map(s => ({
      skill_name: s.skill_name || (s.skill_index === 4 ? 'X-Change Skill' : `Skill ${s.skill_index}`),
      cooldown: s.cooldown,
      is_x_change: Boolean(s.is_x_change),
      x_change_from: s.x_change_from || '',
      effects: skillEffects
        .filter(e => e.skill_index === s.skill_index)
        .map(e => ({
          trigger_type: e.trigger_type || 'NORMAL',
          target: e.target || 'SELF',
          effect_code: e.effect_code || '',
          direction: e.direction || 'UP',
          base_value: e.base_value ?? 0,
          value: e.value ?? 1,
          duration: e.duration ?? 1,
          is_infinite: Boolean(e.is_infinite),
          field_stat: e.field_stat || '',
          sync_from_stat: e.sync_from_stat || '',
          sync_to_stat: e.sync_to_stat || '',
          effect_text: e.effect_text || e.extra_text || e.effect_name || '',
          ui_group: e.ui_group || ''
        }))
    }));

    const propsMap = {};
    props.forEach(p => {
      if (!propsMap[p.bullet_id]) propsMap[p.bullet_id] = [];
      propsMap[p.bullet_id].push({
        property_code: p.property_code,
        property_name: p.property_name,
        category: p.category,
        target: p.target,
        effect_code: p.effect_code,
        effect_name: p.effect_name || '',
        sub_type: p.sub_type,
        direction: p.direction,
        value: p.value !== null ? Number(p.value) : null,
        duration: p.duration !== null ? Number(p.duration) : null,
        icon_url: p.icon_url || '',
        property_text: formatBulletPropertyText(p)
      });
    });

    const killersMap = {};
    killers.forEach(k => {
      if (!killersMap[k.bullet_id]) killersMap[k.bullet_id] = [];
      killersMap[k.bullet_id].push(k.killer_name);
    });

    const effectsMap = {};
    effects.forEach(e => {
      if (!effectsMap[e.spellcard_id]) effectsMap[e.spellcard_id] = [];
      effectsMap[e.spellcard_id].push(e);
    });

    const bulletsMap = {};
    bullets.forEach(b => {
      if (!bulletsMap[b.spellcard_id]) bulletsMap[b.spellcard_id] = [];
      const pwr = Number(b.pwr ?? 0);
      const acc = Number(b.acc ?? 100);
      const cri = Number(b.cri ?? 0);
      const bulletCount = Number(b.bullet_count ?? 1);
      const boostCost = Number(b.boost_cost ?? 0);

      bulletsMap[b.spellcard_id].push({
        id: b.bullet_id,
        pwr,
        power: pwr,
        acc,
        accuracy: acc,
        cri,
        crit_rate: cri,
        crit: cri,
        bullet_count: bulletCount,
        count: bulletCount,
        boost_cost: boostCost,
        p_cost: boostCost,
        damage_type: normalizeDamageType(b.damage_type),
        element: b.element,
        bullet_type: b.bullet_type,
        properties: propsMap[b.bullet_id] || [],
        killers: killersMap[b.bullet_id] || []
      });
    });

    const mapEffectItem = (e) => ({
      target: e.target || 'SELF',
      effect_code: e.effect_code || '',
      direction: e.direction || 'UP',
      value: e.value ?? 1,
      duration: e.duration ?? 1,
      is_infinite: Boolean(e.is_infinite),
      effect_text: e.effect_name || '',
      ui_group: e.ui_group || ''
    });

    const formattedSpellcards = spellcards.map(sc => {
      const scEffects = effectsMap[sc.spellcard_id] || [];
      return {
        id: sc.spellcard_id,
        card_title: sc.card_title,
        target_type: sc.target_type,
        pre_effects: scEffects.filter(e => e.effect_type === 'PRE').map(mapEffectItem),
        post_effects: scEffects.filter(e => e.effect_type === 'POST').map(mapEffectItem),
        bullet_lines: bulletsMap[sc.spellcard_id] || []
      };
    });

    const payload = {
      ...friend,
      stats: stats[0] || {},
      unit_tags: tags.map(t => t.tag_name),
      skills: formattedSkills,
      switch_effect: friend.switch_effect || '',
      ability: abilities.map(a => ({
        trigger_type: a.trigger_type || 'PASSIVE',
        target: a.target || 'SELF',
        effect_code: a.effect_code || 'DMG_TO_EFFECTIVE',
        ui_group: a.ui_group || '',
        direction: a.direction || 'UP',
        value: a.value !== null ? Number(a.value) : 0,
        duration: a.duration !== null ? Number(a.duration) : 0,
        barrier_types: a.barrier_types || ''
      })),
      passives: passives.map(p => ({
        trigger_type: p.trigger_type || 'PASSIVE',
        target: p.target || 'SELF',
        effect_code: p.effect_code || 'DMG_REDUCTION',
        ui_group: p.ui_group || '',
        direction: p.direction || 'UP',
        value: p.value !== null ? Number(p.value) : 0,
        duration: p.duration !== null ? Number(p.duration) : 0,
        chance: p.chance !== null ? Number(p.chance) : 100,
        condition_text: p.condition_text || '',
        hp_condition: p.hp_condition || ''
      })),
      spellcards: formattedSpellcards
    };

    setFriendDetailCache(cacheKey, payload);
    res.status(200).json(payload);
  } catch (error) {
    console.error("Lỗi lấy thông tin nhân vật:", error);
    res.status(500).json({ error: "Lỗi server khi lấy dữ liệu nhân vật" });
  }
};

// 10. Lưu toàn bộ chi tiết nhân vật vào MySQL (Tối ưu Full Bulk Insert)
const updateFriendDetails = async (req, res) => {
  const { id } = req.params;
  const { stats, unit_tags, skills, ability, switch_effect, passives, spellcards, is_rebirth, base_friend_id } = req.body;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [validCodesSet, bulletPropDict] = await Promise.all([
      getValidEffectCodes(connection),
      getBulletPropertyDict(connection)
    ]);

    const [, [oldSpellcards]] = await Promise.all([
      connection.query(
        `UPDATE friend 
         SET is_rebirth = COALESCE(?, is_rebirth), 
             base_friend_id = ?, 
             switch_effect = ? 
         WHERE friend_id = ?`,
        [
          is_rebirth !== undefined ? (is_rebirth ? 1 : 0) : null,
          base_friend_id || null,
          switch_effect || null,
          id
        ]
      ),
      connection.query('SELECT spellcard_id FROM spellcard WHERE friend_id = ?', [id])
    ]);

    const safeInt = (val, def = 0) => {
      const parsed = parseInt(val, 10);
      return isNaN(parsed) ? def : parsed;
    };
    const safeFloat = (val, def = 0) => {
      const parsed = parseFloat(val);
      return isNaN(parsed) ? def : parsed;
    };

    const cleanupPromises = [
      connection.query('DELETE FROM friendtag WHERE friend_id = ?', [id]),
      connection.query('DELETE FROM friendskilleffect WHERE friend_id = ?', [id]),
      connection.query('DELETE FROM friendability WHERE friend_id = ?', [id]),
      connection.query('DELETE FROM friendpassive WHERE friend_id = ?', [id])
    ];

    if (stats) {
      cleanupPromises.push(
        connection.query(
          `INSERT INTO friendstat (friend_id, hp, yin_atk, yang_atk, yin_def, yang_def, agility)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE 
             hp=VALUES(hp), yin_atk=VALUES(yin_atk), yang_atk=VALUES(yang_atk),
             yin_def=VALUES(yin_def), yang_def=VALUES(yang_def), agility=VALUES(agility)`,
          [
            id,
            safeInt(stats.hp),
            safeInt(stats.yin_atk),
            safeInt(stats.yang_atk),
            safeInt(stats.yin_def),
            safeInt(stats.yang_def),
            safeInt(stats.agility)
          ]
        )
      );
    }

    const scIds = oldSpellcards.map(sc => sc.spellcard_id);
    if (scIds.length > 0) {
      cleanupPromises.push(
        connection.query('DELETE FROM spellcardeffect WHERE spellcard_id IN (?)', [scIds]),
        connection.query(
          'DELETE bp FROM bulletproperty bp INNER JOIN bulletline bl ON bp.bullet_id = bl.bullet_id WHERE bl.spellcard_id IN (?)',
          [scIds]
        ),
        connection.query(
          'DELETE bk FROM bulletkiller bk INNER JOIN bulletline bl ON bk.bullet_id = bl.bullet_id WHERE bl.spellcard_id IN (?)',
          [scIds]
        )
      );
    }

    await Promise.all(cleanupPromises);

    const parentDeletePromises = [
      connection.query('DELETE FROM friendskill WHERE friend_id = ?', [id])
    ];
    if (scIds.length > 0) {
      parentDeletePromises.push(
        connection.query('DELETE FROM bulletline WHERE spellcard_id IN (?)', [scIds]),
        connection.query('DELETE FROM spellcard WHERE friend_id = ?', [id])
      );
    }
    await Promise.all(parentDeletePromises);

    const phase1InsertPromises = [];

    if (Array.isArray(unit_tags) && unit_tags.length > 0) {
      const tagRows = unit_tags.map(tag => [id, String(tag).trim()]);
      phase1InsertPromises.push(
        connection.query('INSERT INTO friendtag (friend_id, tag_name) VALUES ?', [tagRows])
      );
    }

    const skillRows = [];
    const allSkillEffectRows = [];
    if (Array.isArray(skills) && skills.length > 0) {
      skills.forEach((sk, sIdx) => {
        const skillIndex = sIdx + 1;
        skillRows.push([id, skillIndex, safeInt(sk.cooldown, 3)]);

        if (Array.isArray(sk.effects) && sk.effects.length > 0) {
          sk.effects.forEach((eff, eIdx) => {
            const rawText = eff.extra_text || eff.effect_text || '';
            const validCode = ensureValidEffectCode(eff.effect_code, rawText, validCodesSet);
            const triggerType = eff.trigger_type === 'FIELD_BREAK' ? 'FIELD_BREAK' : 'NORMAL';

            allSkillEffectRows.push([
              id,
              skillIndex,
              eIdx + 1,
              triggerType,
              eff.target || 'SELF',
              validCode,
              eff.direction || 'UP',
              safeFloat(eff.base_value, 0),
              safeFloat(eff.value, 1),
              safeInt(eff.duration, 1),
              eff.is_infinite ? 1 : 0,
              eff.is_recurring ? 1 : 0,
              eff.scale_by || 'NONE',
              eff.element_code || null,
              [
                'FIELD_EFFECT',
                'SECRET_SEAL',
                'SYSTEM_MODIFIER',
                'RESONANCE',
                'TEAMWORK',
                'SHOWTIME',
                'BUDDIES'
              ].includes(validCode)
                ? (eff.field_stat || null)
                : null,
              eff.sync_from_stat || null,
              eff.sync_to_stat || null,
              rawText || null
            ]);
          });
        }
      });

      phase1InsertPromises.push(
        connection.query('INSERT INTO friendskill (friend_id, skill_index, cooldown) VALUES ?', [skillRows])
      );
    }

    if (Array.isArray(ability) && ability.length > 0) {
      const abRows = ability.map((ab, aIdx) => {
        const validCode = ensureValidEffectCode(ab.effect_code, '', validCodesSet);
        const trigger = ['PASSIVE', 'ON_BOOST', 'ON_GRAZE'].includes(ab.trigger_type)
          ? ab.trigger_type
          : 'PASSIVE';

        return [
          id,
          aIdx + 1,
          trigger,
          ab.target || 'SELF',
          validCode,
          ab.direction === 'DOWN' ? 'DOWN' : 'UP',
          safeFloat(ab.value, 0),
          trigger === 'PASSIVE' ? 0 : safeInt(ab.duration, 1),
          ab.barrier_types && String(ab.barrier_types).trim() !== ''
            ? String(ab.barrier_types).trim()
            : null
        ];
      });

      phase1InsertPromises.push(
        connection.query(
          `INSERT INTO friendability 
          (friend_id, line_index, trigger_type, target, effect_code, direction, value, duration, barrier_types) 
          VALUES ?`,
          [abRows]
        )
      );
    }

    if (Array.isArray(passives) && passives.length > 0) {
      const validTriggers = new Set([
        'WHEN_ATTACKED',
        'AFTER_BEING_HIT',
        'TURN_START',
        'START_OF_WAVE',
        'PASSIVE'
      ]);

      const pasRows = passives.map((pas, pIdx) => {
        const isObj = pas && typeof pas === 'object';
        const rawText = !isObj ? String(pas || '') : '';
        const validCode = ensureValidEffectCode(isObj ? pas.effect_code : '', rawText, validCodesSet);
        const trigger = isObj && validTriggers.has(pas.trigger_type) ? pas.trigger_type : 'PASSIVE';

        return [
          id,
          pIdx + 1,
          trigger,
          (isObj && pas.target) || 'SELF',
          validCode,
          isObj && pas.direction === 'DOWN' ? 'DOWN' : 'UP',
          safeFloat(isObj ? pas.value : 0, 0),
          safeInt(isObj ? pas.duration : 0, 0),
          safeInt(isObj ? pas.chance : 100, 100),
          isObj && pas.condition_text && String(pas.condition_text).trim() !== ''
            ? String(pas.condition_text).trim()
            : null,
          isObj && pas.hp_condition && String(pas.hp_condition).trim() !== ''
            ? String(pas.hp_condition).trim()
            : null
        ];
      });

      phase1InsertPromises.push(
        connection.query(
          `INSERT INTO friendpassive 
          (friend_id, passive_index, trigger_type, target, effect_code, direction, value, duration, chance, condition_text, hp_condition) 
          VALUES ?`,
          [pasRows]
        )
      );
    }

    const scInsertPromises = Array.isArray(spellcards)
      ? spellcards.map((sc, scIdx) =>
          connection.query(
            'INSERT INTO spellcard (friend_id, card_index, card_title, target_type) VALUES (?, ?, ?, ?)',
            [id, scIdx + 1, sc.card_title || sc.name || '', sc.target_type || sc.type || 'All']
          )
        )
      : [];

    const [, scResults] = await Promise.all([
      Promise.all(phase1InsertPromises),
      Promise.all(scInsertPromises)
    ]);

    const phase2Promises = [];

    if (allSkillEffectRows.length > 0) {
      phase2Promises.push(
        connection.query(
          `INSERT INTO friendskilleffect 
          (friend_id, skill_index, effect_index, trigger_type, target, effect_code, direction, base_value, value, duration, is_infinite, is_recurring, scale_by, element_code, field_stat, sync_from_stat, sync_to_stat, extra_text) 
          VALUES ?`,
          [allSkillEffectRows]
        )
      );
    }

    const allScEffectRows = [];
    const allBulletRows = [];
    const bulletMetaList = [];

    if (Array.isArray(spellcards) && spellcards.length > 0) {
      spellcards.forEach((sc, scIdx) => {
        const spellcardId = scResults[scIdx][0].insertId;

        if (Array.isArray(sc.pre_effects)) {
          sc.pre_effects.forEach((eff, i) => {
            allScEffectRows.push([
              spellcardId,
              'PRE',
              i + 1,
              eff.target || 'SELF',
              ensureValidEffectCode(eff.effect_code, eff.effect_text, validCodesSet),
              eff.direction || 'UP',
              safeFloat(eff.value, 1),
              safeInt(eff.duration, 1),
              eff.is_infinite ? 1 : 0
            ]);
          });
        }

        if (Array.isArray(sc.post_effects)) {
          sc.post_effects.forEach((eff, i) => {
            allScEffectRows.push([
              spellcardId,
              'POST',
              i + 1,
              eff.target || 'SELF',
              ensureValidEffectCode(eff.effect_code, eff.effect_text, validCodesSet),
              eff.direction || 'UP',
              safeFloat(eff.value, 1),
              safeInt(eff.duration, 1),
              eff.is_infinite ? 1 : 0
            ]);
          });
        }

        if (Array.isArray(sc.bullet_lines)) {
          sc.bullet_lines.forEach((bl, bIdx) => {
            const lineIndex = bIdx + 1;
            const dmgType = normalizeDamageType(bl.damage_type, bl.raw_stats);
            const bStats = parseBulletStats(bl);
            allBulletRows.push([
              spellcardId,
              lineIndex,
              bStats.pwr,
              bStats.acc,
              bStats.cri,
              bStats.bullet_count,
              bStats.boost_cost,
              dmgType,
              bl.element || '',
              bl.bullet_type || ''
            ]);
            bulletMetaList.push({ spellcardId, lineIndex, bl });
          });
        }
      });
    }

    if (allScEffectRows.length > 0) {
      phase2Promises.push(
        connection.query(
          `INSERT INTO spellcardeffect 
          (spellcard_id, effect_type, effect_index, target, effect_code, direction, value, duration, is_infinite) 
          VALUES ?`,
          [allScEffectRows]
        )
      );
    }

    if (allBulletRows.length > 0) {
      phase2Promises.push(
        connection.query(
          'INSERT INTO bulletline (spellcard_id, line_index, pwr, acc, cri, bullet_count, boost_cost, damage_type, element, bullet_type) VALUES ?',
          [allBulletRows]
        )
      );
    }

    await Promise.all(phase2Promises);

    if (bulletMetaList.length > 0) {
      const newScIds = scResults.map(r => r[0].insertId);
      const [insertedBullets] = await connection.query(
        'SELECT bullet_id, spellcard_id, line_index FROM bulletline WHERE spellcard_id IN (?)',
        [newScIds]
      );

      const bulletIdMap = new Map();
      insertedBullets.forEach(b => {
        bulletIdMap.set(`${b.spellcard_id}_${b.line_index}`, b.bullet_id);
      });

      const allPropRows = [];
      const allKillerRows = [];

      bulletMetaList.forEach(({ spellcardId, lineIndex, bl }) => {
        const bulletId = bulletIdMap.get(`${spellcardId}_${lineIndex}`);
        if (!bulletId) return;

        if (Array.isArray(bl.properties)) {
          let propIdx = 1;
          bl.properties.forEach((rawProp) => {
            const norm = normalizeBulletPropertyRow(rawProp, bulletPropDict.byCode, validCodesSet);
            if (!norm) return;

            allPropRows.push([
              bulletId,
              propIdx++,
              norm.property_code,
              norm.target,
              norm.effect_code,
              norm.sub_type,
              norm.direction,
              norm.value,
              norm.duration
            ]);
          });
        }

        if (Array.isArray(bl.killers)) {
          bl.killers.forEach(kName => {
            allKillerRows.push([bulletId, kName]);
          });
        }
      });

      const phase3Promises = [];
      if (allPropRows.length > 0) {
        phase3Promises.push(
          connection.query(
            `INSERT INTO bulletproperty 
            (bullet_id, property_index, property_code, target, effect_code, sub_type, direction, value, duration) 
            VALUES ?`,
            [allPropRows]
          )
        );
      }
      if (allKillerRows.length > 0) {
        phase3Promises.push(
          connection.query('INSERT INTO bulletkiller (bullet_id, killer_name) VALUES ?', [allKillerRows])
        );
      }
      if (phase3Promises.length > 0) {
        await Promise.all(phase3Promises);
      }
    }

    await connection.commit();
    invalidateFriendsCache();

    res.status(200).json({ message: "Lưu thành công toàn bộ dữ liệu nhân vật!" });
  } catch (error) {
    await connection.rollback();
    console.error("Lỗi khi cập nhật nhân vật:", error);
    res.status(500).json({ error: "Lỗi lưu dữ liệu nhân vật vào Database.", details: error.message });
  } finally {
    connection.release();
  }
};

// 11. Search Index (hỗ trợ lọc Elements & Bullets theo ALL / LW x Any / Solo / All)
const getFriendsSearchIndex = async (req, res) => {
  try {
    const now = Date.now();
    if (cachedSearchIndex && now - cachedSearchIndexTime < FRIENDS_CACHE_TTL) {
      res.set('Cache-Control', 'public, max-age=1800, stale-while-revalidate=3600');
      return res.status(200).json(cachedSearchIndex);
    }

    const [
      [friends],
      [tags],
      [skillEffs],
      [abilities],
      [passives],
      [spellcards],
      [scEffects],
      [bullets],
      [bulletProps],
      [killers]
    ] = await Promise.all([
      pool.query(`
        SELECT f.friend_id, f.name, f.universe, f.role, f.rarity_code, f.is_rebirth, f.switch_effect,
               COALESCE(NULLIF(f.image_url, ''), base.image_url) AS image_url
        FROM friend f
        LEFT JOIN friend base ON f.base_friend_id = base.friend_id
        ORDER BY f.is_rebirth ASC, f.sort_order ASC, f.friend_id ASC
      `),
      pool.query('SELECT friend_id, tag_name FROM friendtag'),
      pool.query('SELECT friend_id, effect_code, target, direction, trigger_type, field_stat, extra_text FROM friendskilleffect'),
      pool.query('SELECT friend_id, effect_code, target, direction, trigger_type, barrier_types FROM friendability'),
      pool.query('SELECT friend_id, effect_code, target, direction, trigger_type, condition_text FROM friendpassive'),
      pool.query('SELECT spellcard_id, friend_id, card_index, card_title, target_type FROM spellcard'),
      pool.query('SELECT spellcard_id, effect_code, target, direction FROM spellcardeffect'),
      pool.query('SELECT bullet_id, spellcard_id, element, bullet_type, damage_type FROM bulletline'),
      pool.query('SELECT bullet_id, property_code, sub_type, target, effect_code FROM bulletproperty'),
      pool.query('SELECT bullet_id, killer_name FROM bulletkiller')
    ]);

    const byId = new Map();
    const scToFriend = new Map();
    const bulletToSc = new Map();

    for (const f of friends) {
      byId.set(f.friend_id, {
        friend_id: f.friend_id,
        name: f.name,
        universe: f.universe,
        role: f.role,
        rarity_code: f.rarity_code,
        is_rebirth: f.is_rebirth,
        image_url: f.image_url,
        tags: new Set(),
        effects: new Set(),
        abilities: new Set(),
        anomalies: new Set(),

        // Mọi spell (thường + LW)
        elements_all: new Set(),
        elements_solo: new Set(),
        elements_all_target: new Set(),
        bullet_types: new Set(),
        bullets_solo: new Set(),
        bullets_all_target: new Set(),

        // Riêng Last Word (LW)
        elements_lw: new Set(),
        elements_lw_solo: new Set(),
        elements_lw_all_target: new Set(),
        bullets_lw: new Set(),
        bullets_lw_solo: new Set(),
        bullets_lw_all_target: new Set(),

        damage_types: new Set(),
        killers: new Set(),
        textParts: [f.name, f.universe, f.role, f.rarity_code, f.switch_effect || '']
      });
    }

    // Gom tags
    for (const t of tags) {
      const item = byId.get(t.friend_id);
      if (!item) continue;
      item.tags.add(t.tag_name);
      item.textParts.push(t.tag_name);
    }

    // Gom Skill effects
    for (const e of skillEffs) {
      const item = byId.get(e.friend_id);
      if (!item) continue;
      const code = String(e.effect_code || '').toUpperCase();
      const target = String(e.target || '').toUpperCase();
      const dir = String(e.direction || 'UP').toUpperCase();
      if (code) {
        item.effects.add(code);
        item.effects.add(`${code}:${dir}`);
        item.effects.add(`${code}:${target}`);
        if (code.startsWith('ANOMALY_')) {
          item.anomalies.add(`${code.replace('ANOMALY_', '')}:${target}`);
        }
      }
      if (e.field_stat) item.textParts.push(e.field_stat);
      if (e.extra_text) item.textParts.push(e.extra_text);
    }

    // Gom Ability
    for (const a of abilities) {
      const item = byId.get(a.friend_id);
      if (!item) continue;
      const code = String(a.effect_code || '').toUpperCase();
      if (code) {
        item.abilities.add(code);
        item.effects.add(code);
      }
      if (a.barrier_types) {
        item.abilities.add(String(a.barrier_types).toUpperCase());
        item.textParts.push(a.barrier_types);
      }
    }

    // Gom Passive
    for (const p of passives) {
      const item = byId.get(p.friend_id);
      if (!item) continue;
      if (p.effect_code) item.effects.add(String(p.effect_code).toUpperCase());
      if (p.condition_text) item.textParts.push(p.condition_text);
    }

    // Map spellcard -> friend_id & tìm Last Word (card_index cao nhất của mỗi nhân vật)
    const maxCardIndex = new Map();
    for (const sc of spellcards) {
      scToFriend.set(sc.spellcard_id, sc);
      const item = byId.get(sc.friend_id);
      if (item && sc.card_title) item.textParts.push(sc.card_title);
      const curMax = maxCardIndex.get(sc.friend_id) || 0;
      if (sc.card_index > curMax) maxCardIndex.set(sc.friend_id, sc.card_index);
    }

    for (const e of scEffects) {
      const sc = scToFriend.get(e.spellcard_id);
      if (!sc) continue;
      const item = byId.get(sc.friend_id);
      if (!item) continue;
      const code = String(e.effect_code || '').toUpperCase();
      const target = String(e.target || '').toUpperCase();
      if (code) {
        item.effects.add(code);
        item.effects.add(`${code}:${target}`);
        if (code.startsWith('ANOMALY_')) {
          item.anomalies.add(`${code.replace('ANOMALY_', '')}:${target}`);
        }
      }
    }

    for (const b of bullets) {
      const sc = scToFriend.get(b.spellcard_id);
      if (!sc) continue;
      bulletToSc.set(b.bullet_id, sc);
      const item = byId.get(sc.friend_id);
      if (!item) continue;

      const isLW = sc.card_index === maxCardIndex.get(sc.friend_id);
      const rawTarget = String(sc.target_type || '').trim().toUpperCase();
      const isAll = rawTarget === 'ALL' || rawTarget.includes('ALL');
      const isSolo = rawTarget === 'SOLO' || rawTarget.includes('SOLO');

      if (b.element) {
        let el = String(b.element).trim().toUpperCase().replace(/\s+/g, '_');
        if (el === 'NO_ELEMENT' || el === 'NONE') el = 'NO';

        item.elements_all.add(el);
        if (isSolo) item.elements_solo.add(el);
        if (isAll) item.elements_all_target.add(el);

        if (isLW) {
          item.elements_lw.add(el);
          if (isSolo) item.elements_lw_solo.add(el);
          if (isAll) item.elements_lw_all_target.add(el);
        }
      }

      if (b.bullet_type) {
        const bt = String(b.bullet_type).trim().toUpperCase();

        item.bullet_types.add(bt);
        if (isSolo) item.bullets_solo.add(bt);
        if (isAll) item.bullets_all_target.add(bt);

        if (isLW) {
          item.bullets_lw.add(bt);
          if (isSolo) item.bullets_lw_solo.add(bt);
          if (isAll) item.bullets_lw_all_target.add(bt);
        }
      }

      if (b.damage_type) item.damage_types.add(String(b.damage_type).toUpperCase());
    }

    for (const bp of bulletProps) {
      const sc = bulletToSc.get(bp.bullet_id);
      if (!sc) continue;
      const item = byId.get(sc.friend_id);
      if (!item) continue;
      const pCode = String(bp.property_code || '').toUpperCase();
      const target = String(bp.target || '').toUpperCase();
      if (pCode) item.effects.add(pCode);
      if (pCode === 'BARRIER_ANOMALY' && bp.sub_type) {
        item.anomalies.add(`${String(bp.sub_type).toUpperCase()}:${target}`);
      }
      if (bp.effect_code) {
        item.effects.add(String(bp.effect_code).toUpperCase());
      }
    }

    for (const k of killers) {
      const sc = bulletToSc.get(k.bullet_id);
      if (!sc) continue;
      const item = byId.get(sc.friend_id);
      if (!item) continue;
      item.killers.add(k.killer_name);
      item.textParts.push(k.killer_name);
    }

    const result = Array.from(byId.values()).map((it) => ({
      friend_id: it.friend_id,
      name: it.name,
      universe: it.universe,
      role: it.role,
      rarity_code: it.rarity_code,
      is_rebirth: it.is_rebirth,
      image_url: it.image_url,
      tags: Array.from(it.tags),
      effects: Array.from(it.effects),
      abilities: Array.from(it.abilities),
      anomalies: Array.from(it.anomalies),

      elements_all: Array.from(it.elements_all),
      elements_solo: Array.from(it.elements_solo),
      elements_all_target: Array.from(it.elements_all_target),
      elements_lw: Array.from(it.elements_lw),
      elements_lw_solo: Array.from(it.elements_lw_solo),
      elements_lw_all_target: Array.from(it.elements_lw_all_target),

      bullet_types: Array.from(it.bullet_types),
      bullets_solo: Array.from(it.bullets_solo),
      bullets_all_target: Array.from(it.bullets_all_target),
      bullets_lw: Array.from(it.bullets_lw),
      bullets_lw_solo: Array.from(it.bullets_lw_solo),
      bullets_lw_all_target: Array.from(it.bullets_lw_all_target),

      damage_types: Array.from(it.damage_types),
      killers: Array.from(it.killers),
      search_text: it.textParts.join(' ').toLowerCase()
    }));

    cachedSearchIndex = result;
    cachedSearchIndexTime = now;

    res.set('Cache-Control', 'public, max-age=1800, stale-while-revalidate=3600');
    res.status(200).json(result);
  } catch (error) {
    console.error('Lỗi tạo Search Index nhân vật:', error);
    res.status(500).json({ error: 'Không thể tải dữ liệu lọc nhân vật' });
  }
};

module.exports = {
  getAllFriends,
  addFriend,
  updateFriend,
  updateSortOrder,
  deleteFriend,
  getRarities,
  getFriendSuggestions,
  getFriendJsonData,
  getFriendById,
  getFriendDetails: getFriendById,
  getFriendDetail: getFriendById,
  updateFriendDetails,
  updateFriendDetail: updateFriendDetails,
  getBulletPropertiesDict,
  getFriendsSearchIndex
};