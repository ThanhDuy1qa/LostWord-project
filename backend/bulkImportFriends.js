/**
 * Script chạy 1 lần:
 * 1. Xóa sạch 11 bảng chi tiết + xóa các bản ghi Rebirth (is_rebirth = 1) trong bảng friend.
 * 2. Giữ nguyên các bản ghi gốc (is_rebirth = 0) trong bảng friend.
 * 3. Đọc toàn bộ JSON tại frontend/src/data/data_characters/*.json, parse qua friendParsers.js
 *    và nạp lại đầy đủ dữ liệu cho cả bản thường lẫn bản Rebirth.
 *
 * Cách chạy (tại thư mục backend):
 *   node scripts/bulkImportFriends.js
 */

const fs = require('fs');
const fsp = require('fs').promises;
const path = require('path');
const vm = require('vm');
const pool = require('../config/db');

const JSON_DATA_DIR = path.join(__dirname, '../../frontend/src/data/data_characters');
const PARSERS_PATH = path.join(__dirname, '../../frontend/src/utils/friendParsers.js');

// =========================================================================
// 1. NẠP TRỰC TIẾP ES MODULE friendParsers.js TRONG NODE.JS (KHÔNG CẦN CÀI THÊM LIB)
// =========================================================================
function loadFriendParsers() {
  let code = fs.readFileSync(PARSERS_PATH, 'utf-8');

  // Thay thế import getFriendDisplayUrl bằng hàm passthrough đơn giản
  code = code.replace(
    /import\s+\{\s*getFriendDisplayUrl\s*\}\s+from\s+['"][^'"]+['"];?/g,
    'const getFriendDisplayUrl = (img) => img || "";'
  );

  // Chuyển đổi export const / export function sang gắn vào exports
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
  };

  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox.module.exports;
}

// =========================================================================
// 2. CÁC HÀM CHUẨN HÓA DỮ LIỆU DB (ĐỒNG BỘ VỚI friendController.js)
// =========================================================================
const stripRebirthSuffix = (name = '') =>
  String(name)
    .replace(/\s*\(\s*rebirth\s*\)/gi, '')
    .replace(/\s+rebirth\b/gi, '')
    .trim();

const normalizeNameKey = (name = '') =>
  stripRebirthSuffix(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const normalizeCodeKey = (code = '') => String(code || '').trim().toLowerCase();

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
// 3. LƯU CHI TIẾT 1 NHÂN VẬT VÀO MYSQL
// =========================================================================
async function saveCharacterDetails(connection, friendId, apiPayload, validCodesSet, bulletPropByCode) {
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

  await connection.query(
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
    await connection.query(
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

  const phase1Promises = [];

  if (Array.isArray(unit_tags) && unit_tags.length > 0) {
    const tagRows = unit_tags.map((tag) => [friendId, String(tag).trim()]);
    phase1Promises.push(
      connection.query('INSERT INTO friendtag (friend_id, tag_name) VALUES ?', [tagRows])
    );
  }

  const skillRows = [];
  const allSkillEffectRows = [];
  if (Array.isArray(skills) && skills.length > 0) {
    skills.forEach((sk, sIdx) => {
      const skillIndex = sIdx + 1;
      skillRows.push([friendId, skillIndex, safeInt(sk.cooldown, 3)]);

      if (Array.isArray(sk.effects) && sk.effects.length > 0) {
        sk.effects.forEach((eff, eIdx) => {
          const rawText = eff.extra_text || eff.effect_text || '';
          const validCode = ensureValidEffectCode(eff.effect_code, rawText, validCodesSet);
          const triggerType = eff.trigger_type === 'FIELD_BREAK' ? 'FIELD_BREAK' : 'NORMAL';

          allSkillEffectRows.push([
            friendId,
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
            ['FIELD_EFFECT', 'SECRET_SEAL', 'SYSTEM_MODIFIER'].includes(validCode)
              ? eff.field_stat || null
              : null,
            eff.sync_from_stat || null,
            eff.sync_to_stat || null,
            rawText || null,
          ]);
        });
      }
    });

    phase1Promises.push(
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

    phase1Promises.push(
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

    phase1Promises.push(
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
          [friendId, scIdx + 1, sc.card_title || sc.name || '', sc.target_type || sc.type || 'All']
        )
      )
    : [];

  const [, scResults] = await Promise.all([
    Promise.all(phase1Promises),
    Promise.all(scInsertPromises),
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
    const newScIds = scResults.map((r) => r[0].insertId);
    const [insertedBullets] = await connection.query(
      'SELECT bullet_id, spellcard_id, line_index FROM bulletline WHERE spellcard_id IN (?)',
      [newScIds]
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
}

// =========================================================================
// 4. LUỒNG CHÍNH CHẠY 1 LẦN
// =========================================================================
async function runBatchImport() {
  console.log('⏳ Đang nạp bộ phân tích từ friendParsers.js...');
  const { mapApiToState, mapStateToApi } = loadFriendParsers();

  console.log(`📂 Đang đọc thư mục JSON: ${JSON_DATA_DIR}`);
  const allFiles = (await fsp.readdir(JSON_DATA_DIR)).filter((f) => f.endsWith('.json'));
  console.log(`📄 Tìm thấy ${allFiles.length} file JSON.`);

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

    const rawNameFromJson = jsonData.name || jsonData.character_name || jsonData.chara_name || nameParts.join(' ');
    const isRebirth = Boolean(
      isRebirthFromFile ||
      Number(jsonData.is_rebirth) === 1 ||
      jsonData.is_rebirth === true ||
      /\(\s*rebirth\s*\)/i.test(rawNameFromJson)
    );

    const universe = (jsonData.code || jsonData.universe || jsonData.character_code || fallbackCode).trim();
    const cleanName = stripRebirthSuffix(rawNameFromJson);

    parsedFiles.push({
      fileName,
      jsonData,
      universe,
      cleanName,
      isRebirth,
    });
  }

  parsedFiles.sort((a, b) => Number(a.isRebirth) - Number(b.isRebirth));

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Lấy từ điển effect & bullet_property_dict
    const [[effectRows], [propRows]] = await Promise.all([
      connection.query('SELECT effect_code, effect_name, effect_group FROM effect'),
      connection.query('SELECT property_code, category, default_value FROM bullet_property_dict'),
    ]);

    const validCodesSet = new Set(effectRows.map((e) => String(e.effect_code).trim().toUpperCase()));
    const sortedEffectDict = [...effectRows].sort(
      (a, b) => (b.effect_name || '').length - (a.effect_name || '').length
    );

    const bulletPropByCode = new Map();
    propRows.forEach((r) => bulletPropByCode.set(String(r.property_code).toUpperCase(), r));

    // BƯỚC DỌN DẸP: Xóa 11 bảng chi tiết + xóa các bản Rebirth trong bảng friend
    console.log('🧹 Đang xóa dữ liệu chi tiết cũ và các bản Rebirth cũ...');
    await connection.query('DELETE FROM bulletproperty');
    await connection.query('DELETE FROM bulletkiller');
    await connection.query('DELETE FROM bulletline');
    await connection.query('DELETE FROM spellcardeffect');
    await connection.query('DELETE FROM spellcard');
    await connection.query('DELETE FROM friendskilleffect');
    await connection.query('DELETE FROM friendskill');
    await connection.query('DELETE FROM friendability');
    await connection.query('DELETE FROM friendpassive');
    await connection.query('DELETE FROM friendtag');
    await connection.query('DELETE FROM friendstat');
    await connection.query('UPDATE friend SET switch_effect = NULL');
    const [delRebirthRes] = await connection.query('DELETE FROM friend WHERE is_rebirth = 1');
    console.log(`   ✔ Đã xóa ${delRebirthRes.affectedRows} bản ghi Rebirth cũ & làm sạch 11 bảng chi tiết.`);

    // Lấy toàn bộ danh sách friend gốc còn lại
    const [baseFriends] = await connection.query(
      'SELECT friend_id, name, universe, role, rarity_code, image_url FROM friend WHERE is_rebirth = 0 OR is_rebirth IS NULL'
    );
    console.log(`👥 Đang có ${baseFriends.length} nhân vật gốc trong bảng friend.`);

    // Hàm tìm bản gốc trong bảng friend (khớp exact hoặc khớp theo tên rút gọn)
    const findBaseFriend = (universe, cleanName) => {
      const targetCode = normalizeCodeKey(universe);
      const targetNorm = normalizeNameKey(cleanName);
      const targetFirstWord = targetNorm.split(' ')[0];

      // 1. Khớp chính xác universe + tên đầy đủ
      let exact = baseFriends.find(
        (f) =>
          normalizeCodeKey(f.universe) === targetCode &&
          normalizeNameKey(f.name) === targetNorm
      );
      if (exact) return exact;

      // 2. Fallback cho các file Rebirth chỉ ghi tên ngắn (VD: "Satori" khớp với "Satori Komeiji")
      const candidates = baseFriends.filter(
        (f) =>
          normalizeCodeKey(f.universe) === targetCode &&
          (normalizeNameKey(f.name).startsWith(`${targetNorm} `) ||
            normalizeNameKey(f.name).endsWith(` ${targetNorm}`) ||
            (targetFirstWord && normalizeNameKey(f.name).split(' ')[0] === targetFirstWord))
      );
      if (candidates.length === 1) return candidates[0];

      return null;
    };

    let normalSuccess = 0;
    let rebirthSuccess = 0;
    const skippedFiles = [];

    for (const item of parsedFiles) {
      const baseFriend = findBaseFriend(item.universe, item.cleanName);

      if (!baseFriend) {
        skippedFiles.push(`${item.fileName} (Universe: ${item.universe}, Name: ${item.cleanName})`);
        continue;
      }

      let targetFriendId = baseFriend.friend_id;
      const canonicalName = stripRebirthSuffix(baseFriend.name); // Luôn giữ tên đầy đủ từ bảng friend gốc

      if (item.isRebirth) {
        // Tạo bản ghi mới cho Rebirth, giữ nguyên tên gốc, role, rarity_code, image_url = ''
        const [insertRes] = await connection.query(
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

      // Chạy qua đúng pipeline mapApiToState -> mapStateToApi của Frontend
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
        connection,
        targetFriendId,
        apiPayload,
        validCodesSet,
        bulletPropByCode
      );

      if (item.isRebirth) {
        rebirthSuccess++;
      } else {
        normalSuccess++;
      }
    }

    await connection.commit();

    console.log('\n========================================');
    console.log('✅ HOÀN TẤT IMPORT DỮ LIỆU NHÂN VẬT!');
    console.log(`   - Bản thường đã cập nhật : ${normalSuccess}`);
    console.log(`   - Bản Rebirth đã tạo mới : ${rebirthSuccess}`);
    console.log(`   - File bỏ qua (chưa có gốc trong DB): ${skippedFiles.length}`);
    if (skippedFiles.length > 0) {
      console.log('⚠️ Danh sách file chưa có bản gốc trong bảng friend:');
      skippedFiles.forEach((f) => console.log(`     • ${f}`));
    }
    console.log('========================================\n');
  } catch (err) {
    await connection.rollback();
    console.error('❌ Lỗi nghiêm trọng, đã ROLLBACK toàn bộ dữ liệu:', err);
  } finally {
    connection.release();
    await pool.end();
  }
}

runBatchImport();
