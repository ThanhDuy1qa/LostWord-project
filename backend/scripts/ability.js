/**
 * Script CHỈ cập nhật bảng friendability (đồng bộ cơ chế với bulkImportFriends_3.js):
 * 1. Hỗ trợ TiDB Cloud / MySQL, tự động retry khi mất mạng + checkpoint resume.
 * 2. Nạp thật effectTextParser.js & friendDetailConfig.js để parse chuẩn Ability.
 * 3. Tự động tách các dòng Ability bị dính chùm (Reflects:, Voids:, Immune to:...).
 * 4. Giải mã chuẩn mã vũ trụ có ký tự đặc biệt (';', '≪', '≫', 'æ', '~', '='...).
 * 5. KHÔNG xóa hay chạm vào các bảng khác, KHÔNG tự tạo mới nhân vật.
 * 6. Lưu danh sách các file JSON không khớp với DB vào scripts/unmatched_ability_files.txt.
 *
 * Cách chạy (tại thư mục backend):
 *   node scripts/ability.js --reset   -> Xóa checkpoint cũ và chạy lại từ đầu
 *   node scripts/ability.js           -> Chạy bình thường (tự resume nếu đang dở)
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
const CHECKPOINT_PATH = path.join(__dirname, '.ability_checkpoint.json');
const UNMATCHED_LOG_PATH = path.join(__dirname, 'unmatched_ability_files.txt');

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
      console.log(`🟢 Đã kết nối lại MySQL/TiDB (sau ${attempt} lần thử)! Tiếp tục...`);
      return;
    } catch (pingErr) {
      if (attempt === 1 || attempt % 5 === 0) {
        console.log(`🟠 Mất kết nối DB (lần thử #${attempt}: ${pingErr.code || pingErr.message}). Đang chờ 3s...`);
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
      if (!isTransientNetworkError(err)) throw err;
      console.warn(`⚠️ [${label}] Gián đoạn mạng (${err.code || err.message}). Đang chờ phục hồi...`);
      await waitForDatabaseRecovery();
    }
  }
}

async function loadCheckpoint(forceReset = false) {
  if (forceReset && fs.existsSync(CHECKPOINT_PATH)) {
    await fsp.unlink(CHECKPOINT_PATH);
  }
  if (!fs.existsSync(CHECKPOINT_PATH)) {
    return { completedFiles: [] };
  }
  try {
    const raw = await fsp.readFile(CHECKPOINT_PATH, 'utf-8');
    const data = JSON.parse(raw);
    return {
      completedFiles: Array.isArray(data.completedFiles) ? data.completedFiles : [],
    };
  } catch {
    return { completedFiles: [] };
  }
}

async function saveCheckpoint(state) {
  await fsp.writeFile(CHECKPOINT_PATH, JSON.stringify(state, null, 2), 'utf-8');
}

// =========================================================================
// 1. NẠP THẬT CÁC ES MODULE TRONG NODE.JS (GIỐNG bulkImportFriends_3.js)
// =========================================================================
function loadEsModule(filePath, extraGlobals = {}) {
  let code = fs.readFileSync(filePath, 'utf-8');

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
  const imageUtilsMock = {
    toCloudImageUrl: (u) => u || '',
    getRebirthIconUrl: () => '',
    getFriendDisplayUrl: (img) => img || '',
  };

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

  const effectParserMod = loadEsModule(EFFECT_PARSER_PATH, {
    ...imageUtilsMock,
    SCALING_CODES,
    RECURRING_CODES,
    NO_VALUE_CODES,
  });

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
// 2. TÁCH DÒNG ABILITY BỊ DÍNH CHÙM & GIẢI MÃ MÃ VŨ TRỤ / TÊN NHÂN VẬT
// =========================================================================
function splitMergedAbilityLines(abilityArr) {
  if (!Array.isArray(abilityArr)) return [];

  const splitRegex =
    /(?=\b(?:DMG\s+(?:to|from)\b|Each\s+layer\b|Converts?\s+(?:into|to)\b|On\s+Boost\b|On\s+Graze\b|Reflects?\s*:|Voids?\s*:|Immune\s+to\s*:|Absorbs?\s*:|Nullifies?\s*:|Resists?\s*:))/i;

  const result = [];
  for (const rawLine of abilityArr) {
    if (typeof rawLine !== 'string') {
      result.push(rawLine);
      continue;
    }
    const parts = rawLine.split(splitRegex);
    for (const part of parts) {
      const cleaned = part
        .replace(/\s+/g, ' ')
        .replace(/\s*:\s*/g, ': ')
        .replace(/\s*,\s*/g, ', ')
        .trim();
      if (cleaned) result.push(cleaned);
    }
  }
  return result;
}

const decodeUniverseCode = (rawCode = '') => {
  const s = String(rawCode || '').trim();
  if (/^AA$/i.test(s)) return 'A&A';

  return s
    .replace(/\.min(?=\d)/gi, '-')
    .replace(/ltlt/gi, '≪')
    .replace(/gtgt/gi, '≫')
    .replace(/lteq/gi, '≦')
    .replace(/gteq/gi, '≧')
    .replace(/int/gi, '∫')
    .replace(/ae/gi, 'æ')
    .replace(/amp/gi, '&')
    .replace(/td/gi, '~')
    .replace(/eq/gi, '=')
    .replace(/qt/gi, "'")
    .replace(/lt/gi, '<')
    .replace(/gt/gi, '>')
    .replace(/hs$/i, '#')
    .replace(/_semi_/gi, ';')
    .replace(/semi/gi, ';')
    .replace(/sc(?=\d+|[a-z]*$)/gi, ';')
    .replace(/%3b/gi, ';')
    .replace(/&#59;/gi, ';')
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

const normalizeCodeKey = (code = '') =>
  decodeUniverseCode(code)
    .trim()
    .toLowerCase()
    .replace(/^_+|_+$/g, '')
    .replace(/\s+/g, '');

const normalizeImageKey = (imgUrl = '') => {
  if (!imgUrl) return '';
  const rawFile = String(imgUrl).split('/').pop().replace(/\.(webp|png|jpg|jpeg)$/i, '');
  return normalizeNameKey(rawFile);
};

const EFFECT_PATTERNS = [
  [/reflect/i, 'BARRIER_REFLECT'],
  [/void|immune|nullif/i, 'BARRIER_VOID'],
  [/converts?\s+into.*hp/i, 'BARRIER_CONVERT_HP'],
  [/converts?\s+into.*(spirit\s*power|\bp\b)/i, 'BARRIER_CONVERT_P'],
  [/each\s+layer.*\bdef\b/i, 'BARRIER_BOOST_DEF'],
  [/each\s+layer.*\b(atk|agi|agility|acc|accuracy|crit|eva|evasion)\b/i, 'BARRIER_BOOST_SUPPORT'],
  [/cleanse.*(?:barrier|anomal)|barrier\s*status\s*heal/i, 'BARRIER_STATUS_HEAL'],
  [/barrier\s*recovery|restore.*barrier/i, 'BARRIER_RECOVERY'],
  [/dmg from unfavourable/i, 'DMG_FROM_UNFAVOURABLE'],
  [/dmg from favourable/i, 'DMG_FROM_FAVOURABLE'],
  [/dmg to resisted/i, 'DMG_TO_RESISTED'],
  [/dmg to effective/i, 'DMG_TO_EFFECTIVE'],
  [/crit atk ii/i, 'CRIT_ATK_II'],
  [/crit atk/i, 'CRIT_ATK'],
  [/crit def ii/i, 'CRIT_DEF_II'],
  [/crit def/i, 'CRIT_DEF'],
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
  [/evasion ii|eva ii/i, 'EVA_II'],
  [/evasion|eva/i, 'EVA'],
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

const safeInt = (val, def = 0) => {
  const parsed = parseInt(val, 10);
  return Number.isNaN(parsed) ? def : parsed;
};

const safeFloat = (val, def = 0) => {
  const parsed = parseFloat(val);
  return Number.isNaN(parsed) ? def : parsed;
};

// =========================================================================
// 3. CHỈ CẬP NHẬT BẢNG friendability CHO 1 NHÂN VẬT
// =========================================================================
async function updateFriendAbilityOnly(conn, friendId, abilityList, validCodesSet) {
  await conn.query('DELETE FROM friendability WHERE friend_id = ?', [friendId]);

  if (!Array.isArray(abilityList) || abilityList.length === 0) return;

  const abRows = abilityList.map((ab, aIdx) => {
    const validCode = ensureValidEffectCode(ab.effect_code, ab.effect_text || '', validCodesSet);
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

// =========================================================================
// 4. LUỒNG CHÍNH
// =========================================================================
async function runAbilityOnlyUpdate() {
  const forceReset = process.argv.includes('--reset');
  const checkpoint = await loadCheckpoint(forceReset);
  const completedSet = new Set(checkpoint.completedFiles);

  console.log('⏳ Đang nạp bộ phân tích từ friendParsers.js & effectTextParser.js...');
  const { mapApiToState, mapStateToApi } = loadFriendParsers();

  console.log(`📂 Đang đọc thư mục JSON: ${JSON_DATA_DIR}`);
  const allFiles = (await fsp.readdir(JSON_DATA_DIR)).filter((f) => f.endsWith('.json'));
  console.log(`📄 Tìm thấy ${allFiles.length} file JSON.`);

  if (completedSet.size > 0) {
    console.log(`🔄 Resume checkpoint cũ: đã xong ${completedSet.size}/${allFiles.length} file.`);
  }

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
    // 1. Lấy từ điển effect
    const effectRows = await withRetry(async () => {
      const [rows] = await pool.query('SELECT effect_code, effect_name, effect_group FROM effect');
      return rows;
    }, 'Tải từ điển effect');

    const validCodesSet = new Set(effectRows.map((e) => String(e.effect_code).trim().toUpperCase()));
    const sortedEffectDict = [...effectRows].sort(
      (a, b) => (b.effect_name || '').length - (a.effect_name || '').length
    );

    // 2. Lấy toàn bộ danh sách friend hiện có (cả thường lẫn Rebirth)
    const allFriends = await withRetry(async () => {
      const [rows] = await pool.query(
        'SELECT friend_id, name, universe, role, rarity_code, image_url, is_rebirth, base_friend_id FROM friend'
      );
      return rows;
    }, 'Tải danh sách friend');

    console.log(`👥 Đang có ${allFriends.length} nhân vật (thường + Rebirth) trong bảng friend.`);

    const usedNormalFriendIds = new Set();

    const findFriendInDb = (item) => {
      const targetCode = normalizeCodeKey(item.universe);
      const targetNorm = normalizeNameKey(item.cleanName);
      const targetFirstWord = targetNorm.split(' ')[0];
      const rebirthFlag = item.isRebirth ? 1 : 0;

      const rawSlugWithoutCode = item.baseFileName
        .replace(/^[^_]+_/, '')
        .replace(/_rebirth$/i, '');
      const targetSlugNorm = normalizeNameKey(rawSlugWithoutCode);

      const sameUniverseAndType = allFriends.filter(
        (f) =>
          Number(f.is_rebirth || 0) === rebirthFlag &&
          normalizeCodeKey(f.universe) === targetCode
      );
      const poolToSearch = item.isRebirth
        ? sameUniverseAndType
        : sameUniverseAndType.filter((f) => !usedNormalFriendIds.has(f.friend_id));
      const searchList = poolToSearch.length > 0 ? poolToSearch : sameUniverseAndType;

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

    let updatedNormal = 0;
    let updatedRebirth = 0;
    let resumedSkipped = 0;
    const unmatchedFiles = [];

    for (let idx = 0; idx < parsedFiles.length; idx++) {
      const item = parsedFiles[idx];

      if (completedSet.has(item.fileName)) {
        resumedSkipped++;
        continue;
      }

      const dbFriend = findFriendInDb(item);
      if (!dbFriend) {
        unmatchedFiles.push(
          `${item.fileName} | Universe: ${item.universe} | Name: ${item.cleanName} | Rebirth: ${item.isRebirth ? 1 : 0}`
        );
        continue;
      }

      if (!item.isRebirth) {
        usedNormalFriendIds.add(dbFriend.friend_id);
      }

      await withRetry(async () => {
        const conn = await pool.getConnection();
        try {
          await conn.beginTransaction();

          const normalizedJsonData = {
            ...item.jsonData,
            ability: splitMergedAbilityLines(item.jsonData.ability),
          };

          const stateObj = mapApiToState(
            {
              ...normalizedJsonData,
              friend_id: dbFriend.friend_id,
              base_friend_id: dbFriend.base_friend_id || null,
              code: dbFriend.universe,
              universe: dbFriend.universe,
              name: stripRebirthSuffix(dbFriend.name),
              is_rebirth: dbFriend.is_rebirth,
              role: dbFriend.role,
              rarity_code: dbFriend.rarity_code,
            },
            sortedEffectDict
          );

          const apiPayload = mapStateToApi(stateObj, sortedEffectDict);
          await updateFriendAbilityOnly(
            conn,
            dbFriend.friend_id,
            apiPayload.ability,
            validCodesSet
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

      if (item.isRebirth) updatedRebirth++;
      else updatedNormal++;

      const totalDone = completedSet.size;
      if (totalDone % 25 === 0 || totalDone === parsedFiles.length) {
        console.log(`⏳ Tiến độ: ${totalDone}/${parsedFiles.length} file...`);
      }
    }

    // Lưu danh sách file JSON không khớp với DB ra file txt
    if (unmatchedFiles.length > 0) {
      const logContent = [
        `# DANH SÁCH FILE JSON KHÔNG TRÙNG VỚI DATABASE (${unmatchedFiles.length} file)`,
        `# Thời gian chạy: ${new Date().toISOString()}`,
        '',
        ...unmatchedFiles,
      ].join('\n');
      await fsp.writeFile(UNMATCHED_LOG_PATH, logContent, 'utf-8');
    } else if (fs.existsSync(UNMATCHED_LOG_PATH)) {
      await fsp.unlink(UNMATCHED_LOG_PATH);
    }

    if (fs.existsSync(CHECKPOINT_PATH)) {
      await fsp.unlink(CHECKPOINT_PATH);
    }

    console.log('\n========================================');
    console.log('✅ HOÀN TẤT CẬP NHẬT ABILITY!');
    if (resumedSkipped > 0) {
      console.log(`   - Bỏ qua (đã xong ở phiên trước): ${resumedSkipped}`);
    }
    console.log(`   - Bản thường đã cập nhật : ${updatedNormal}`);
    console.log(`   - Bản Rebirth đã cập nhật: ${updatedRebirth}`);
    console.log(`   - File JSON không khớp DB: ${unmatchedFiles.length}`);
    if (unmatchedFiles.length > 0) {
      console.log(`📝 Đã lưu danh sách file không khớp vào: ${UNMATCHED_LOG_PATH}`);
    }
    console.log('========================================\n');
  } catch (err) {
    console.error('❌ Lỗi nghiêm trọng (không phải lỗi mất mạng):', err);
    console.log('💡 Tiến độ đã được lưu tại scripts/.ability_checkpoint.json. Chạy lại lệnh để tiếp tục!');
  } finally {
    await pool.end();
  }
}

runAbilityOnlyUpdate();