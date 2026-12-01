const fs = require('fs').promises;
const path = require('path');
const pool = require('../config/db');

const ROOT_DIR = path.join(__dirname, '../../frontend/public/image/friend');
const FRIENDS_JSON_DIR = path.join(__dirname, '../../frontend/public/data/friends');

let cachedEffectCodes = null;
let cachedEffectTime = 0;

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

const mapFolder = (u) => {
  if (!u) return '';
  return u.replaceAll('>', '__').replaceAll('<', '_').replaceAll('#', '%');
};

const EFFECT_PATTERNS = [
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

const normalizeDamageType = (damageType, rawStats = '') => {
  const upper = String(damageType || '').trim().toUpperCase();
  if (upper.includes('YIN')) return 'YIN';
  if (upper.includes('YANG')) return 'YANG';
  if (/\byin\b/i.test(String(rawStats || ''))) return 'YIN';
  return 'YANG';
};

// 1. Lấy danh sách nhân vật
const getAllFriends = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT 
        f.*,
        COALESCE(NULLIF(f.image_url, ''), base.image_url) AS image_url,
        r.rarity_name,
        IF(fs.friend_id IS NOT NULL, 1, 0) AS has_details
      FROM friend f 
      LEFT JOIN friend base ON f.base_friend_id = base.friend_id
      JOIN rarity r ON f.rarity_code = r.rarity_code
      LEFT JOIN friendstat fs ON f.friend_id = fs.friend_id
      ORDER BY f.sort_order ASC, f.friend_id ASC
    `);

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
      const oldFileName = oldImageUrl.split('/').pop();
      const newFileName = image_url.split('/').pop();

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
    res.status(200).json({ message: "Đã cập nhật thứ tự" });
  } catch (error) {
    res.status(500).json({ error: "Lỗi server" });
  }
};

// 5. Xóa nhân vật
const deleteFriend = async (req, res) => {
  try {
    const { id } = req.params;
    const [oldRecords] = await pool.query('SELECT image_url, universe FROM friend WHERE friend_id = ?', [id]);
    if (oldRecords.length > 0) {
      const oldFolder = mapFolder(oldRecords[0].universe);
      const fileName = oldRecords[0].image_url.split('/').pop();
      const filePath = path.join(ROOT_DIR, oldFolder, `${fileName}.webp`);
      try {
        await fs.access(filePath);
        await fs.unlink(filePath);
      } catch (fileErr) {}
    }

    const [result] = await pool.query('DELETE FROM friend WHERE friend_id = ?', [id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: "Không tìm thấy nhân vật để xóa." });

    res.status(200).json({ message: "Xóa nhân vật thành công!" });
  } catch (error) {
    res.status(500).json({ error: "Lỗi server khi xóa dữ liệu." });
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

    const [
      [friends],
      [stats],
      [tags],
      [skills],
      [skillEffects],
      [abilities],
      [passives],
      [spellcards]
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
      pool.query('SELECT * FROM spellcard WHERE friend_id = ? ORDER BY card_index', [id])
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

    let formattedSpellcards = [];
    if (spellcards.length > 0) {
      const scIds = spellcards.map(sc => sc.spellcard_id);

      const [[effects], [bullets]] = await Promise.all([
        pool.query(`
          SELECT sce.spellcard_id, sce.effect_type, sce.effect_index, sce.target, sce.effect_code, sce.direction,
                 sce.value, sce.duration, sce.is_infinite,
                 COALESCE(eff.effect_group, '') AS ui_group, COALESCE(eff.effect_name, '') AS effect_name 
          FROM spellcardeffect sce
          LEFT JOIN effect eff ON sce.effect_code = eff.effect_code
          WHERE sce.spellcard_id IN (?) 
          ORDER BY sce.effect_index
        `, [scIds]),
        pool.query('SELECT * FROM bulletline WHERE spellcard_id IN (?) ORDER BY line_index', [scIds])
      ]);

      const bulletIds = bullets.map(b => b.bullet_id);
      const propsMap = {};
      const killersMap = {};

      if (bulletIds.length > 0) {
        const [[props], [killers]] = await Promise.all([
          pool.query('SELECT bullet_id, property_text FROM bulletproperty WHERE bullet_id IN (?) ORDER BY property_index', [bulletIds]),
          pool.query('SELECT bullet_id, killer_name FROM bulletkiller WHERE bullet_id IN (?)', [bulletIds])
        ]);

        props.forEach(p => {
          if (!propsMap[p.bullet_id]) propsMap[p.bullet_id] = [];
          propsMap[p.bullet_id].push(p.property_text);
        });

        killers.forEach(k => {
          if (!killersMap[k.bullet_id]) killersMap[k.bullet_id] = [];
          killersMap[k.bullet_id].push(k.killer_name);
        });
      }

      const effectsMap = {};
      effects.forEach(e => {
        if (!effectsMap[e.spellcard_id]) effectsMap[e.spellcard_id] = [];
        effectsMap[e.spellcard_id].push(e);
      });

      const bulletsMap = {};
      bullets.forEach(b => {
        if (!bulletsMap[b.spellcard_id]) bulletsMap[b.spellcard_id] = [];
        bulletsMap[b.spellcard_id].push({
          id: b.bullet_id,
          raw_stats: b.raw_stats,
          damage_type: normalizeDamageType(b.damage_type, b.raw_stats),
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

      formattedSpellcards = spellcards.map(sc => {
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
    }

    res.status(200).json({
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
    });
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

    const validCodesSet = await getValidEffectCodes(connection);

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

    // 1. Xóa dữ liệu cũ & Upsert Stats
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

    // 2. Bulk Insert Tags, Skills, Ability, Passives & Spellcards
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
              validCode === 'FIELD_EFFECT' ? (eff.field_stat || null) : null,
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

    // 3. Bulk Insert Skill Effects + Spellcard Effects + Toàn bộ Bullet Lines (1 lệnh duy nhất)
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
            allBulletRows.push([
              spellcardId,
              lineIndex,
              bl.raw_stats || '',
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
          'INSERT INTO bulletline (spellcard_id, line_index, raw_stats, damage_type, element, bullet_type) VALUES ?',
          [allBulletRows]
        )
      );
    }

    await Promise.all(phase2Promises);

    // 4. Lấy lại bullet_id vừa tạo & Bulk Insert Properties + Killers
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
          bl.properties.forEach((pText, pIdx) => {
            allPropRows.push([bulletId, pIdx + 1, pText]);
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
          connection.query('INSERT INTO bulletproperty (bullet_id, property_index, property_text) VALUES ?', [allPropRows])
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
    res.status(200).json({ message: "Lưu thành công toàn bộ dữ liệu nhân vật!" });
  } catch (error) {
    await connection.rollback();
    console.error("Lỗi khi cập nhật nhân vật:", error);
    res.status(500).json({ error: "Lỗi lưu dữ liệu nhân vật vào Database.", details: error.message });
  } finally {
    connection.release();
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
  updateFriendDetail: updateFriendDetails
};