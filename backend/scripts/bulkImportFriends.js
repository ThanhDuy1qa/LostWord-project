/**
 * Script import dữ liệu nhân vật (hỗ trợ TiDB Cloud Starter / MySQL, tự động retry khi mất mạng):
 * 1. Lần chạy mới (--reset): Xóa sạch 11 bảng chi tiết + xóa các bản ghi Rebirth (is_rebirth = 1) trong bảng friend.
 * 2. Nạp thật effectTextParser.js & friendDetailConfig.js để parse chuẩn Skill / Ability / Passives / Bullet Properties.
 * 3. Sửa lỗi khớp các nhân vật có dấu ';' trong mã vũ trụ (VD: B1;1, B1sc1, _semi_).
 * 4. Lưu checkpoint từng file vào scripts/.import_checkpoint.json để tự resume nếu rớt mạng.
 * 5. Khi hoàn tất 100%, tự động xóa file checkpoint.
 *
 * Cách chạy (tại thư mục backend):
 *   node scripts/bulkImportFriends.js --reset  -> Xóa dữ liệu cũ + checkpoint cũ và chạy lại từ đầu
 *   node scripts/bulkImportFriends.js          -> Chạy bình thường (tự resume nếu lần trước đang dở)
 */

const fs = require('fs');
const fsp = require('fs').promises;
const path = require('path');
const vm = require('vm');
const pool = require('../config/db');

const JSON_DATA_DIR = path.join(__dirname, '../../frontend/src/data/data_characters');
const PARSERS_PATH = path.join(__dirname, '../../frontend/src/utils/friendParsers.js');
const EFFECT_PARSER_PATH = path.join(__dirname, '../../frontend/src/utils/effectTextParser.js');
const CONFIG_PATH = path.join(__dirname, '../../frontend/src/constants/friendDetailConfig.js');
const CHECKPOINT_PATH = path.join(__dirname, '.import_checkpoint.json');

// =========================================================================
// 0. TIỆN ÍCH CHỐNG RỚT MẠNG (AUTO-RECONNECT & RETRY) + CHECKPOINT
// =========================================================================
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const NETWORK_ERROR_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
  'PROTOCOL_CONNECTION_LOST',
  'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
  'PROTOCOL_ENQUEUE_AFTER_QUIT',
  'ER_LOCK_DEADLOCK',
  'ER_LOCK_WAIT_TIMEOUT',
]);

function isTransientNetworkError(err) {
  if (!err) return false;
  if (err.code && NETWORK_ERROR_CODES.has(err.code)) return true;
  if (err.errno && [-4077, -4078, -4039, 1205, 1213, 2006, 2013].includes(err.errno)) return true;

  const msg = String(err.message || '').toLowerCase();
  return (
    msg.includes('closed state') ||
    msg.includes('connection lost') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('econnrefused') ||
    msg.includes('server has gone away') ||
    msg.includes('socket hang up') ||
    msg.includes('read econnreset') ||
    msg.includes('connect etimedout')
  );
}

async function waitForDatabaseRecovery() {
  let attempt = 0;
  while (true) {
    attempt++;
    try {
      await pool.query('SELECT 1');
      console.log(`🟢 Đã có mạng & kết nối lại MySQL/TiDB thành công (sau ${attempt} lần thử)! Tiếp tục chạy...`);
      return;
    } catch (pingErr) {
      if (attempt === 1 || attempt % 5 === 0) {
        console.log(`🟠 Mất mạng / mất kết nối DB (lần thử #${attempt}: ${pingErr.code || pingErr.message}). Đang chờ 3s...`);
      }
      await sleep(3000);
    }
  }
}

async function withRetry(taskFn, label = 'DB operation') {
  while (true) {
    try {
      return await taskFn();
    } catch (err) {
      if (!isTransientNetworkError(err)) {
        throw err;
      }
      console.warn(`⚠️ [${label}] Bị gián đoạn mạng (${err.code || err.message}). Đang chờ mạng ổn định để chạy lại bước này...`);
      await waitForDatabaseRecovery();
    }
  }
}

async function loadCheckpoint(forceReset = false) {
  if (forceReset && fs.existsSync(CHECKPOINT_PATH)) {
    await fsp.unlink(CHECKPOINT_PATH);
  }
  if (!fs.existsSync(CHECKPOINT_PATH)) {
    return { cleaned: false, completedFiles: [] };
  }
  try {
    const raw = await fsp.readFile(CHECKPOINT_PATH, 'utf-8');
    const data = JSON.parse(raw);
    return {
      cleaned: Boolean(data.cleaned),
      completedFiles: Array.isArray(data.completedFiles) ? data.completedFiles : [],
    };
  } catch {
    return { cleaned: false, completedFiles: [] };
  }
}

async function saveCheckpoint(state) {
  await fsp.writeFile(CHECKPOINT_PATH, JSON.stringify(state, null, 2), 'utf-8');
}

// =========================================================================
// 1. NẠP TRỰC TIẾP CÁC ES MODULE THẬT (KHÔNG MOCK RỖNG) TRONG NODE.JS
// =========================================================================
function loadEsModule(filePath, extraGlobals = {}) {
  let code = fs.readFileSync(filePath, 'utf-8');

  // Loại bỏ các câu lệnh import/export block để không lỗi trong Node vm
  code = code.replace(/import\s+[\s\S]*?from\s+['"][^'"]+['"];?/g, '');
  code = code.replace(/export\s+\{[\s\S]*?\};?/g, '');

  const exportedNames = [];
  code = code.replace(/export\s+const\s+([a-zA-Z0-9_$]+)\s*=/g, (_, name) => {
    exportedNames.push(name);
    return `const ${name} =`;
  });
  code = code.replace(/export\s+function\s+([a-zA-Z0-9_$]+)\s*\(/g, (_, name) => {
    exportedNames.push(name);
    return `function ${name}(`;
  });

  code += `\nmodule.exports = { ${exportedNames.join(', ')} };`;

  const sandbox = {
    module: { exports: {} },
    exports: {},
    console,
    RegExp,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    Math,
    parseInt,
    parseFloat,
    isNaN,
    ...extraGlobals,
  };

  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox.module.exports;
}

function loadFriendParsers() {
  // Mock các hàm từ imageUtils.js mà friendDetailConfig.js gọi ở top-level
  const imageUtilsMock = {
    toCloudImageUrl: (u) => u || '',
    getRebirthIconUrl: () => '',
    getFriendDisplayUrl: (img) => img || '',
  };

  // 1. Nạp friendDetailConfig.js
  let SCALING_CODES = new Set(['RESONANCE', 'TEAMWORK', 'SHOWTIME', 'BUDDIES']);
  let RECURRING_CODES = new Set(['BARRIER_ADD', 'HP_RECOVERY', 'SPIRIT_POWER_UP', 'UNBIND']);
  let NO_VALUE_CODES = new Set([
    'QUICK', 'CHARGE',
    'WEAKNESS_EARTH', 'WEAKNESS_FIRE', 'WEAKNESS_METAL', 'WEAKNESS_MOON',
    'WEAKNESS_STAR', 'WEAKNESS_SUN', 'WEAKNESS_WATER', 'WEAKNESS_WOOD',
  ]);

  if (fs.existsSync(CONFIG_PATH)) {
    const configMod = loadEsModule(CONFIG_PATH, imageUtilsMock);
    if (configMod.SCALING_CODES) SCALING_CODES = configMod.SCALING_CODES;
    if (configMod.RECURRING_CODES) RECURRING_CODES = configMod.RECURRING_CODES;
    if (configMod.NO_VALUE_CODES) NO_VALUE_CODES = configMod.NO_VALUE_CODES;
  }

  // 2. Nạp thật effectTextParser.js
  const effectParserMod = loadEsModule(EFFECT_PARSER_PATH, {
    ...imageUtilsMock,
    SCALING_CODES,
    RECURRING_CODES,
    NO_VALUE_CODES,
  });

  // 3. Nạp thật friendParsers.js với các hàm phân tích thật từ effectTextParser.js
  return loadEsModule(PARSERS_PATH, {
    ...imageUtilsMock,
    SCALING_CODES,
    RECURRING_CODES,
    NO_VALUE_CODES,
    computeIsRecurring: effectParserMod.computeIsRecurring,
    inferEffectCode: effectParserMod.inferEffectCode,
    matchDictItem: effectParserMod.matchDictItem,
    parseSkillEffectItems: effectParserMod.parseSkillEffectItems,
    parseAbilityItem: effectParserMod.parseAbilityItem,
    parsePassiveItem: effectParserMod.parsePassiveItem,
  });
}

// =========================================================================
// 2. CÁC HÀM CHUẨN HÓA DỮ LIỆU DB & GIẢI MÃ KÝ TỰ ĐẶC BIỆT (ĐÃ SỬA LỖI ';')
// =========================================================================
const decodeUniverseCode = (rawCode = '') => {
  const s = String(rawCode || '').trim();
  if (/^AA$/i.test(s)) return 'A&A';

  return s
    .replace(/\.min(?=\d)/gi, '-')      // D8.min5 -> D8-5
    .replace(/ltlt/gi, '≪')             // C8ltlt -> C8≪
    .replace(/gtgt/gi, '≫')             // C3gtgt -> C3≫
    .replace(/lteq/gi, '≦')             // C3lteq -> C3≦
    .replace(/gteq/gi, '≧')             // C3gteq -> C3≧
    .replace(/int/gi, '∫')              // C3int -> C3∫
    .replace(/ae/gi, 'æ')               // A16ae -> A16æ
    .replace(/amp/gi, '&')              // A10amp -> A10&
    .replace(/td/gi, '~')               // C3td -> C3~
    .replace(/eq/gi, '=')               // C5eq -> C5=
    .replace(/qt/gi, "'")               // C3qt -> C3'
    .replace(/lt/gi, '<')               // C3lt -> C3<
    .replace(/gt/gi, '>')               // C5gt -> C5>
    .replace(/hs$/i, '#')               // Cb3hs -> Cb3#
    .replace(/_semi_/gi, ';')           // B1_semi_1 -> B1;1
    .replace(/semi/gi, ';')             // B1semi1 -> B1;1
    .replace(/sc(?=\d+|[a-z]*$)/gi, ';') // B1sc1, C3sc -> B1;1, C3;
    .replace(/%3b/gi, ';')              // URL encoded ';'
    .replace(/&#59;/gi, ';')            // HTML entity ';'
    .replace(/_hash_/gi, '#')
    .replace(/_qmark_/gi, '?')
    .replace(/_excl_/gi, '!')
    .replace(/_colon_/gi, ':')
    .replace(/_lt_/gi, '<')
    .replace(/_gt_/gi, '>')
    .replace(/_star_/gi, '*')
    .replace(/_quote_/gi, '"')
    .replace(/_pipe_/gi, '|')
    .replace(/_slash_/gi, '/')
    .replace(/\s+/g, '');
};

const decodeCharacterName = (rawName = '') =>
  String(rawName || '')
    .replace(/_hash_/gi, '#')
    .replace(/_qmark_/gi, '?')
    .replace(/_excl_/gi, '!')
    .replace(/_colon_/gi, ':')
    .replace(/_semi_/gi, ';')
    .replace(/_lt_/gi, '<')
    .replace(/_gt_/gi, '>')
    .replace(/_star_/gi, '*')
    .replace(/_quote_/gi, '"')
    .replace(/_pipe_/gi, '|')
    .replace(/_slash_/gi, '/')
    .replace(/__+/g, '_')
    .trim();

const NAME_ALIASES = {
  orin: 'rin kaenbyou',
  flan: 'flandre scarlet',
};

const stripRebirthSuffix = (name = '') =>
  String(name)
    .replace(/\s*\(\s*rebirth\s*\)/gi, '')
    .replace(/\s+rebirth\b/gi, '')
    .trim();

const normalizeNameKey = (name = '') => {
  const cleaned = decodeCharacterName(stripRebirthSuffix(name))
    .toLowerCase()
    .replace(/[_\s]+/g, ' ')
    .replace(/[^\p{L}\p{N}&~≦≧≪≫∫æ'=-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return NAME_ALIASES[cleaned] || cleaned;
};

// Giữ nguyên dấu ';' sau khi đã decode để khớp chính xác (VD: b1;1 === b1;1)
const normalizeCodeKey = (code = '') =>
  decodeUniverseCode(code)
    .trim()
    .toLowerCase()
    .replace(/^_+|_+$/g, '')
    .replace(/\s+/g, '');

const normalizeTarget = (raw) => {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'SELF') return 'SELF';
  if (upper === 'ALLIES' || upper === 'PARTY') return 'ALLIES';
  if (upper === 'ENEMIES' || upper === 'ALL_ENEMIES') return 'ENEMIES';
  if (upper === 'TARGET' || upper === 'ENEMY') return 'TARGET';
  return 'TARGET';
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
  [/\bquick\b/i, 'QUICK'],
  [/\bcharge\b/i, 'CHARGE'],
  [/earth\s*weakness|weakness\s*to\s*earth/i, 'WEAKNESS_EARTH'],
  [/fire\s*weakness|weakness\s*to\s*fire/i, 'WEAKNESS_FIRE'],
  [/metal\s*weakness|weakness\s*to\s*metal/i, 'WEAKNESS_METAL'],
  [/moon\s*weakness|weakness\s*to\s*moon/i, 'WEAKNESS_MOON'],
  [/star\s*weakness|weakness\s*to\s*star/i, 'WEAKNESS_STAR'],
  [/sun\s*weakness|weakness\s*to\s*sun/i, 'WEAKNESS_SUN'],
  [/water\s*weakness|weakness\s*to\s*water/i, 'WEAKNESS_WATER'],
  [/wood\s*weakness|weakness\s*to\s*wood/i, 'WEAKNESS_WOOD'],
  [/\bfire\s+(?:type\s+)?dmg\b/i, 'FIRE'],
  [/\bwater\s+(?:type\s+)?dmg\b/i, 'WATER'],
  [/\bwood\s+(?:type\s+)?dmg\b/i, 'WOOD'],
  [/\bmetal\s+(?:type\s+)?dmg\b/i, 'METAL'],
  [/\bearth\s+(?:type\s+)?dmg\b/i, 'EARTH'],
  [/\bsun\s+(?:type\s+)?dmg\b/i, 'SUN'],
  [/\bmoon\s+(?:type\s+)?dmg\b/i, 'MOON'],
  [/\bstar\s+(?:type\s+)?dmg\b/i, 'STAR'],
  [/\bno[- ]?element\s+(?:type\s+)?dmg\b/i, 'NO'],
  [/\bbody\s+(?:type\s+)?dmg\b/i, 'BODY'],
  [/\benergy\s+(?:type\s+)?dmg\b/i, 'ENERGY'],
  [/\bheavy\s+(?:type\s+)?dmg\b/i, 'HEAVY'],
  [/\blaser\s+(?:type\s+)?dmg\b/i, 'LASER'],
  [/\blight\s+(?:type\s+)?dmg\b/i, 'LIGHT'],
  [/\bliquid\s+(?:type\s+)?dmg\b/i, 'LIQUID'],
  [/\bmissile\s+(?:type\s+)?dmg\b/i, 'MISSILE'],
  [/\bnormal\s+(?:type\s+)?dmg\b/i, 'NORMAL'],
  [/\bofuda\s+(?:type\s+)?dmg\b/i, 'OFUDA'],
  [/\bsharp\s+(?:type\s+)?dmg\b/i, 'SHARP'],
  [/\bslash\s+(?:type\s+)?dmg\b/i, 'SLASH'],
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
  [/blind|dark/i, 'ANOMALY_BLIND'],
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

const normalizeBulletPropertyRow = (prop, bulletPropByCode, validEffectCodes) => {
  const safeNum = (v, def = null) => {
    if (v === null || v === undefined || v === '') return def;
    const n = Number(v);
    return Number.isNaN(n) ? def : n;
  };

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
        duration: 1,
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
        duration: safeNum(prop.duration, 3),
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
        duration: safeNum(prop.duration, 1),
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
        duration: null,
      };
    }

    return {
      property_code: code,
      target: null,
      effect_code: null,
      sub_type: null,
      direction: null,
      value: null,
      duration: null,
    };
  }

  return null;
};

const safeInt = (val, def = 0) => {
  const parsed = parseInt(val, 10);
  return Number.isNaN(parsed) ? def : parsed;
};

const safeFloat = (val, def = 0) => {
  const parsed = parseFloat(val);
  return Number.isNaN(parsed) ? def : parsed;
};

// =========================================================================
// 3. DỌN DẸP & LƯU CHI TIẾT 1 NHÂN VẬT
// =========================================================================
async function clearSingleFriendDetails(conn, friendId) {
  const [scRows] = await conn.query('SELECT spellcard_id FROM spellcard WHERE friend_id = ?', [friendId]);
  if (scRows.length > 0) {
    const scIds = scRows.map((r) => r.spellcard_id);
    const [blRows] = await conn.query('SELECT bullet_id FROM bulletline WHERE spellcard_id IN (?)', [scIds]);
    if (blRows.length > 0) {
      const blIds = blRows.map((r) => r.bullet_id);
      await conn.query('DELETE FROM bulletproperty WHERE bullet_id IN (?)', [blIds]);
      await conn.query('DELETE FROM bulletkiller WHERE bullet_id IN (?)', [blIds]);
    }
    await conn.query('DELETE FROM bulletline WHERE spellcard_id IN (?)', [scIds]);
    await conn.query('DELETE FROM spellcardeffect WHERE spellcard_id IN (?)', [scIds]);
  }
  await conn.query('DELETE FROM spellcard WHERE friend_id = ?', [friendId]);
  await conn.query('DELETE FROM friendskilleffect WHERE friend_id = ?', [friendId]);
  await conn.query('DELETE FROM friendskill WHERE friend_id = ?', [friendId]);
  await conn.query('DELETE FROM friendability WHERE friend_id = ?', [friendId]);
  await conn.query('DELETE FROM friendpassive WHERE friend_id = ?', [friendId]);
  await conn.query('DELETE FROM friendtag WHERE friend_id = ?', [friendId]);
  await conn.query('DELETE FROM friendstat WHERE friend_id = ?', [friendId]);
}

async function saveCharacterDetails(conn, friendId, apiPayload, validCodesSet, bulletPropByCode) {
  await clearSingleFriendDetails(conn, friendId);

  const {
    stats,
    unit_tags,
    skills,
    ability,
    switch_effect,
    passives,
    spellcards,
    is_rebirth,
    base_friend_id,
  } = apiPayload;

  await conn.query(
    `UPDATE friend 
     SET is_rebirth = COALESCE(?, is_rebirth), 
         base_friend_id = ?, 
         switch_effect = ? 
     WHERE friend_id = ?`,
    [
      is_rebirth !== undefined ? (is_rebirth ? 1 : 0) : null,
      base_friend_id || null,
      switch_effect || null,
      friendId,
    ]
  );

  if (stats) {
    await conn.query(
      `INSERT INTO friendstat (friend_id, hp, yin_atk, yang_atk, yin_def, yang_def, agility)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE 
         hp=VALUES(hp), yin_atk=VALUES(yin_atk), yang_atk=VALUES(yang_atk),
         yin_def=VALUES(yin_def), yang_def=VALUES(yang_def), agility=VALUES(agility)`,
      [
        friendId,
        safeInt(stats.hp),
        safeInt(stats.yin_atk),
        safeInt(stats.yang_atk),
        safeInt(stats.yin_def),
        safeInt(stats.yang_def),
        safeInt(stats.agility),
      ]
    );
  }

  if (Array.isArray(unit_tags) && unit_tags.length > 0) {
    const tagRows = unit_tags.map((tag) => [friendId, String(tag).trim()]);
    await conn.query('INSERT INTO friendtag (friend_id, tag_name) VALUES ?', [tagRows]);
  }

  const skillRows = [];
  const allSkillEffectRows = [];
  if (Array.isArray(skills) && skills.length > 0) {
    skills.forEach((sk, sIdx) => {
      const skillIndex = sIdx + 1;
      skillRows.push([friendId, skillIndex, safeInt(sk.cooldown, 3)]);

      const NO_VAL_CODES = new Set([
        'QUICK', 'CHARGE',
        'WEAKNESS_EARTH', 'WEAKNESS_FIRE', 'WEAKNESS_METAL', 'WEAKNESS_MOON',
        'WEAKNESS_STAR', 'WEAKNESS_SUN', 'WEAKNESS_WATER', 'WEAKNESS_WOOD',
      ]);

      if (Array.isArray(sk.effects) && sk.effects.length > 0) {
        sk.effects.forEach((eff, eIdx) => {
          const rawText = eff.extra_text || eff.effect_text || '';
          const validCode = ensureValidEffectCode(eff.effect_code, rawText, validCodesSet);
          const triggerType = eff.trigger_type === 'FIELD_BREAK' ? 'FIELD_BREAK' : 'NORMAL';
          const finalVal = NO_VAL_CODES.has(validCode) ? 0 : safeFloat(eff.value, 1);

          allSkillEffectRows.push([
            friendId,
            skillIndex,
            eIdx + 1,
            triggerType,
            eff.target || 'SELF',
            validCode,
            eff.direction || 'UP',
            safeFloat(eff.base_value, 0),
            finalVal,
            safeInt(eff.duration, 1),
            eff.is_infinite ? 1 : 0,
            eff.is_recurring ? 1 : 0,
            eff.scale_by || 'NONE',
            eff.element_code || null,
            ['FIELD_EFFECT', 'SECRET_SEAL', 'SYSTEM_MODIFIER', 'ANTIPHASE'].includes(validCode)
              ? (eff.field_stat || null)
              : null,
            eff.sync_from_stat || null,
            eff.sync_to_stat || null,
            rawText || null,
          ]);
        });
      }
    });

    await conn.query('INSERT INTO friendskill (friend_id, skill_index, cooldown) VALUES ?', [skillRows]);
    if (allSkillEffectRows.length > 0) {
      await conn.query(
        `INSERT INTO friendskilleffect 
         (friend_id, skill_index, effect_index, trigger_type, target, effect_code, direction, base_value, value, duration, is_infinite, is_recurring, scale_by, element_code, field_stat, sync_from_stat, sync_to_stat, extra_text) 
         VALUES ?`,
        [allSkillEffectRows]
      );
    }
  }

  if (Array.isArray(ability) && ability.length > 0) {
    const abRows = ability.map((ab, aIdx) => {
      const validCode = ensureValidEffectCode(ab.effect_code, '', validCodesSet);
      const trigger = ['PASSIVE', 'ON_BOOST', 'ON_GRAZE'].includes(ab.trigger_type)
        ? ab.trigger_type
        : 'PASSIVE';

      return [
        friendId,
        aIdx + 1,
        trigger,
        ab.target || 'SELF',
        validCode,
        ab.direction === 'DOWN' ? 'DOWN' : 'UP',
        safeFloat(ab.value, 0),
        trigger === 'PASSIVE' ? 0 : safeInt(ab.duration, 1),
        ab.barrier_types && String(ab.barrier_types).trim() !== ''
          ? String(ab.barrier_types).trim()
          : null,
      ];
    });

    await conn.query(
      `INSERT INTO friendability 
       (friend_id, line_index, trigger_type, target, effect_code, direction, value, duration, barrier_types) 
       VALUES ?`,
      [abRows]
    );
  }

  if (Array.isArray(passives) && passives.length > 0) {
    const validTriggers = new Set([
      'WHEN_ATTACKED',
      'AFTER_BEING_HIT',
      'TURN_START',
      'START_OF_WAVE',
      'PASSIVE',
    ]);

    const pasRows = passives.map((pas, pIdx) => {
      const isObj = pas && typeof pas === 'object';
      const rawText = !isObj ? String(pas || '') : '';
      const validCode = ensureValidEffectCode(isObj ? pas.effect_code : '', rawText, validCodesSet);
      const trigger = isObj && validTriggers.has(pas.trigger_type) ? pas.trigger_type : 'PASSIVE';

      return [
        friendId,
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
          : null,
      ];
    });

    await conn.query(
      `INSERT INTO friendpassive 
       (friend_id, passive_index, trigger_type, target, effect_code, direction, value, duration, chance, condition_text, hp_condition) 
       VALUES ?`,
      [pasRows]
    );
  }

  if (Array.isArray(spellcards) && spellcards.length > 0) {
    const scIds = [];
    for (let scIdx = 0; scIdx < spellcards.length; scIdx++) {
      const sc = spellcards[scIdx];
      const [res] = await conn.query(
        'INSERT INTO spellcard (friend_id, card_index, card_title, target_type) VALUES (?, ?, ?, ?)',
        [friendId, scIdx + 1, sc.card_title || sc.name || '', sc.target_type || sc.type || 'All']
      );
      scIds.push(res.insertId);
    }

    const allScEffectRows = [];
    const allBulletRows = [];
    const bulletMetaList = [];

    spellcards.forEach((sc, scIdx) => {
      const spellcardId = scIds[scIdx];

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
            eff.is_infinite ? 1 : 0,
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
            eff.is_infinite ? 1 : 0,
          ]);
        });
      }

      if (Array.isArray(sc.bullet_lines)) {
        sc.bullet_lines.forEach((bl, bIdx) => {
          const lineIndex = bIdx + 1;
          allBulletRows.push([
            spellcardId,
            lineIndex,
            safeFloat(bl.pwr, 0),
            safeInt(bl.acc, 100),
            safeInt(bl.cri, 0),
            safeInt(bl.bullet_count, 1),
            safeInt(bl.boost_cost, 0),
            String(bl.damage_type || 'YANG').toUpperCase().includes('YIN') ? 'YIN' : 'YANG',
            bl.element || '',
            bl.bullet_type || '',
          ]);
          bulletMetaList.push({ spellcardId, lineIndex, bl });
        });
      }
    });

    if (allScEffectRows.length > 0) {
      await conn.query(
        `INSERT INTO spellcardeffect 
         (spellcard_id, effect_type, effect_index, target, effect_code, direction, value, duration, is_infinite) 
         VALUES ?`,
        [allScEffectRows]
      );
    }

    if (allBulletRows.length > 0) {
      await conn.query(
        'INSERT INTO bulletline (spellcard_id, line_index, pwr, acc, cri, bullet_count, boost_cost, damage_type, element, bullet_type) VALUES ?',
        [allBulletRows]
      );

      const [insertedBullets] = await conn.query(
        'SELECT bullet_id, spellcard_id, line_index FROM bulletline WHERE spellcard_id IN (?)',
        [scIds]
      );

      const bulletIdMap = new Map();
      insertedBullets.forEach((b) => {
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
            const norm = normalizeBulletPropertyRow(rawProp, bulletPropByCode, validCodesSet);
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
              norm.duration,
            ]);
          });
        }

        if (Array.isArray(bl.killers)) {
          bl.killers.forEach((kName) => {
            allKillerRows.push([bulletId, kName]);
          });
        }
      });

      if (allPropRows.length > 0) {
        await conn.query(
          `INSERT INTO bulletproperty 
           (bullet_id, property_index, property_code, target, effect_code, sub_type, direction, value, duration) 
           VALUES ?`,
          [allPropRows]
        );
      }
      if (allKillerRows.length > 0) {
        await conn.query('INSERT INTO bulletkiller (bullet_id, killer_name) VALUES ?', [allKillerRows]);
      }
    }
  }
}

// =========================================================================
// 4. LUỒNG CHÍNH
// =========================================================================
async function runBatchImport() {
  const forceReset = process.argv.includes('--reset');
  const checkpoint = await loadCheckpoint(forceReset);
  const completedSet = new Set(checkpoint.completedFiles);

  console.log('⏳ Đang nạp bộ phân tích từ friendParsers.js & effectTextParser.js...');
  const { mapApiToState, mapStateToApi } = loadFriendParsers();

  console.log(`📂 Đang đọc thư mục JSON: ${JSON_DATA_DIR}`);
  const allFiles = (await fsp.readdir(JSON_DATA_DIR)).filter((f) => f.endsWith('.json'));
  console.log(`📄 Tìm thấy ${allFiles.length} file JSON.`);

  if (completedSet.size > 0) {
    console.log(`🔄 Phát hiện checkpoint cũ: đã hoàn thành ${completedSet.size}/${allFiles.length} file. Sẽ tiếp tục phần còn lại!`);
  }

  // Phân tách và sắp xếp: chạy bản thường trước, bản rebirth sau
  const parsedFiles = [];
  for (const fileName of allFiles) {
    const fullPath = path.join(JSON_DATA_DIR, fileName);
    const rawContent = await fsp.readFile(fullPath, 'utf-8');
    const jsonData = JSON.parse(rawContent);

    const baseFileName = fileName.replace(/\.json$/i, '');
    const parts = baseFileName.split('_');
    const fallbackCode = parts[0] || '';
    const nameParts = parts.slice(1);
    let isRebirthFromFile = false;

    if (nameParts.length > 0 && nameParts[nameParts.length - 1].toLowerCase() === 'rebirth') {
      isRebirthFromFile = true;
      nameParts.pop();
    }

    const rawNameFromJson =
      jsonData.name || jsonData.character_name || jsonData.chara_name || nameParts.join(' ');
    const isRebirth = Boolean(
      isRebirthFromFile ||
        Number(jsonData.is_rebirth) === 1 ||
        jsonData.is_rebirth === true ||
        /\(\s*rebirth\s*\)/i.test(rawNameFromJson)
    );

    const universe = decodeUniverseCode(
      (jsonData.code || jsonData.universe || jsonData.character_code || fallbackCode).trim()
    );
    const cleanName = decodeCharacterName(stripRebirthSuffix(rawNameFromJson));

    parsedFiles.push({
      fileName,
      baseFileName,
      jsonData,
      universe,
      cleanName,
      isRebirth,
    });
  }

  parsedFiles.sort((a, b) => Number(a.isRebirth) - Number(b.isRebirth));

  try {
    // 1. Lấy từ điển effect & bullet_property_dict
    const [effectRows, propRows] = await withRetry(async () => {
      const [[eff], [prop]] = await Promise.all([
        pool.query('SELECT effect_code, effect_name, effect_group FROM effect'),
        pool.query('SELECT property_code, category, default_value FROM bullet_property_dict'),
      ]);
      return [eff, prop];
    }, 'Tải từ điển effect');

    const validCodesSet = new Set(effectRows.map((e) => String(e.effect_code).trim().toUpperCase()));
    const sortedEffectDict = [...effectRows].sort(
      (a, b) => (b.effect_name || '').length - (a.effect_name || '').length
    );

    const bulletPropByCode = new Map();
    propRows.forEach((r) => bulletPropByCode.set(String(r.property_code).toUpperCase(), r));

    // 2. Xóa các bản Rebirth cũ & làm sạch 11 bảng chi tiết (chỉ chạy 1 lần ở đầu phiên)
    if (!checkpoint.cleaned) {
      await withRetry(async () => {
        console.log('🧹 Đang xóa dữ liệu chi tiết cũ và các bản Rebirth cũ...');
        const conn = await pool.getConnection();
        try {
          await conn.query('DELETE FROM bulletproperty');
          await conn.query('DELETE FROM bulletkiller');
          await conn.query('DELETE FROM bulletline');
          await conn.query('DELETE FROM spellcardeffect');
          await conn.query('DELETE FROM spellcard');
          await conn.query('DELETE FROM friendskilleffect');
          await conn.query('DELETE FROM friendskill');
          await conn.query('DELETE FROM friendability');
          await conn.query('DELETE FROM friendpassive');
          await conn.query('DELETE FROM friendtag');
          await conn.query('DELETE FROM friendstat');
          await conn.query('UPDATE friend SET switch_effect = NULL');
          const [delRebirthRes] = await conn.query('DELETE FROM friend WHERE is_rebirth = 1');
          console.log(`   ✔ Đã xóa ${delRebirthRes.affectedRows} bản ghi Rebirth cũ & làm sạch 11 bảng chi tiết.`);
        } finally {
          conn.release();
        }
      }, 'Dọn dẹp bảng cũ');

      checkpoint.cleaned = true;
      await saveCheckpoint(checkpoint);
    }

    // 3. Lấy danh sách nhân vật gốc
    const baseFriends = await withRetry(async () => {
      const [rows] = await pool.query(
        'SELECT friend_id, name, universe, role, rarity_code, image_url FROM friend WHERE is_rebirth = 0 OR is_rebirth IS NULL'
      );
      return rows;
    }, 'Tải danh sách friend gốc');

    console.log(`👥 Đang có ${baseFriends.length} nhân vật gốc trong bảng friend.`);

    const usedNormalFriendIds = new Set();

    const normalizeImageKey = (imgUrl = '') => {
      if (!imgUrl) return '';
      const rawFile = String(imgUrl).split('/').pop().replace(/\.(webp|png|jpg|jpeg)$/i, '');
      return normalizeNameKey(rawFile);
    };

    const findBaseFriend = (item) => {
      const targetCode = normalizeCodeKey(item.universe);
      const targetNorm = normalizeNameKey(item.cleanName);
      const targetFirstWord = targetNorm.split(' ')[0];

      const rawSlugWithoutCode = item.baseFileName
        .replace(/^[^_]+_/, '')
        .replace(/_rebirth$/i, '');
      const targetSlugNorm = normalizeNameKey(rawSlugWithoutCode);

      const sameUniverse = baseFriends.filter(
        (f) => normalizeCodeKey(f.universe) === targetCode
      );
      const poolToSearch = item.isRebirth
        ? sameUniverse
        : sameUniverse.filter((f) => !usedNormalFriendIds.has(f.friend_id));
      const searchList = poolToSearch.length > 0 ? poolToSearch : sameUniverse;

      if (targetSlugNorm) {
        const byImage = searchList.find((f) => {
          const imgKey = normalizeImageKey(f.image_url);
          return imgKey && (imgKey === targetSlugNorm || imgKey === targetNorm);
        });
        if (byImage) return byImage;
      }

      const exactMatches = searchList.filter(
        (f) => normalizeNameKey(f.name) === targetNorm
      );
      if (exactMatches.length >= 1) return exactMatches[0];

      const partialMatches = searchList.filter(
        (f) =>
          normalizeNameKey(f.name).startsWith(`${targetNorm} `) ||
          normalizeNameKey(f.name).endsWith(` ${targetNorm}`) ||
          (targetFirstWord && normalizeNameKey(f.name).split(' ')[0] === targetFirstWord)
      );
      if (partialMatches.length >= 1) return partialMatches[0];

      return null;
    };

    let normalSuccess = 0;
    let rebirthSuccess = 0;
    let createdBaseCount = 0;
    let resumedSkipped = 0;

    for (let idx = 0; idx < parsedFiles.length; idx++) {
      const item = parsedFiles[idx];
      let baseFriend = findBaseFriend(item);

      // Nếu trong bảng friend chưa có bản gốc (bao gồm các nhân vật có dấu ';'), tự động thêm mới
      if (!baseFriend) {
        const canonicalUniverse = item.universe || 'UNKNOWN';
        const canonicalName = item.cleanName || item.baseFileName;
        const role = item.jsonData.role || 'Attack';
        const rarity = item.jsonData.rarity_code || 'GENERAL';

        const created = await withRetry(async () => {
          const [insRes] = await pool.query(
            `INSERT INTO friend (name, rarity_code, universe, role, image_url, sort_order, is_rebirth, base_friend_id)
             VALUES (?, ?, ?, ?, '', 999, 0, NULL)`,
            [canonicalName, rarity, canonicalUniverse, role]
          );
          return {
            friend_id: insRes.insertId,
            name: canonicalName,
            universe: canonicalUniverse,
            role,
            rarity_code: rarity,
            image_url: '',
          };
        }, `Tạo gốc ${canonicalUniverse} ${canonicalName}`);

        baseFriend = created;
        baseFriends.push(created);
        createdBaseCount++;
      }

      if (!item.isRebirth) {
        usedNormalFriendIds.add(baseFriend.friend_id);
      }

      if (completedSet.has(item.fileName)) {
        resumedSkipped++;
        continue;
      }

      const canonicalName = stripRebirthSuffix(baseFriend.name);

      await withRetry(async () => {
        const conn = await pool.getConnection();
        try {
          await conn.beginTransaction();

          let targetFriendId = baseFriend.friend_id;

          if (item.isRebirth) {
            const [existingRebirth] = await conn.query(
              'SELECT friend_id FROM friend WHERE is_rebirth = 1 AND base_friend_id = ? LIMIT 1',
              [baseFriend.friend_id]
            );

            if (existingRebirth.length > 0) {
              targetFriendId = existingRebirth[0].friend_id;
            } else {
              const [insertRes] = await conn.query(
                `INSERT INTO friend (name, rarity_code, universe, role, image_url, sort_order, is_rebirth, base_friend_id)
                 VALUES (?, ?, ?, ?, '', 999, 1, ?)`,
                [
                  canonicalName,
                  baseFriend.rarity_code || 'GENERAL',
                  baseFriend.universe,
                  baseFriend.role || 'Attack',
                  baseFriend.friend_id,
                ]
              );
              targetFriendId = insertRes.insertId;
            }
          }

          const stateObj = mapApiToState(
            {
              ...item.jsonData,
              friend_id: targetFriendId,
              base_friend_id: item.isRebirth ? baseFriend.friend_id : null,
              code: baseFriend.universe,
              universe: baseFriend.universe,
              name: canonicalName,
              is_rebirth: item.isRebirth ? 1 : 0,
              role: baseFriend.role,
              rarity_code: baseFriend.rarity_code,
            },
            sortedEffectDict
          );

          stateObj.friend_id = targetFriendId;
          stateObj.base_friend_id = item.isRebirth ? baseFriend.friend_id : null;
          stateObj.name = canonicalName;
          stateObj.universe = baseFriend.universe;
          stateObj.code = baseFriend.universe;
          stateObj.is_rebirth = item.isRebirth ? 1 : 0;

          const apiPayload = mapStateToApi(stateObj, sortedEffectDict);
          await saveCharacterDetails(
            conn,
            targetFriendId,
            apiPayload,
            validCodesSet,
            bulletPropByCode
          );

          await conn.commit();
        } catch (err) {
          try {
            if (conn.connection && !conn.connection._closing) {
              await conn.rollback();
            }
          } catch (_) {}
          throw err;
        } finally {
          conn.release();
        }
      }, item.fileName);

      completedSet.add(item.fileName);
      checkpoint.completedFiles = Array.from(completedSet);
      await saveCheckpoint(checkpoint);

      if (item.isRebirth) {
        rebirthSuccess++;
      } else {
        normalSuccess++;
      }

      const totalDone = completedSet.size;
      if (totalDone % 25 === 0 || totalDone === parsedFiles.length) {
        console.log(`⏳ Tiến độ: ${totalDone}/${parsedFiles.length} file...`);
      }
    }

    if (fs.existsSync(CHECKPOINT_PATH)) {
      await fsp.unlink(CHECKPOINT_PATH);
    }

    console.log('\n========================================');
    console.log('✅ HOÀN TẤT IMPORT DỮ LIỆU NHÂN VẬT!');
    if (resumedSkipped > 0) {
      console.log(`   - Bỏ qua (đã xong ở phiên trước): ${resumedSkipped}`);
    }
    console.log(`   - Bản gốc tự động tạo mới: ${createdBaseCount}`);
    console.log(`   - Bản thường đã cập nhật : ${normalSuccess}`);
    console.log(`   - Bản Rebirth đã tạo mới : ${rebirthSuccess}`);
    console.log('========================================\n');
  } catch (err) {
    console.error('❌ Lỗi nghiêm trọng (không phải lỗi mất mạng):', err);
    console.log('💡 Tiến độ đã được lưu tại scripts/.import_checkpoint.json. Chạy lại lệnh để tiếp tục!');
  } finally {
    await pool.end();
  }
}

runBatchImport();