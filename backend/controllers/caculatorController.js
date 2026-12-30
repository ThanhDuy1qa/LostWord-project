const pool = require('../config/db');
const {
  rankStoryCardsForSpellCard,
  rankFriendsForStoryCard,
} = require('../services/damageOptimizer');

let cachedDataset = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 10 * 60 * 1000;

function clearOptimizerCache() {
  cachedDataset = null;
  cacheTimestamp = 0;
}

/**
 * Tải dữ liệu Luck Effect Options theo luck_group / option_index
 * Hỗ trợ đầy đủ các cột: luck_effect_id, storycard_id, luck_group, effect_code,
 * direction, value, target, duration, role_lock, tag, character_lock
 */
async function loadLuckEffectOptionsMap(scEffects) {
  const luckOptionsByCard = new Map();

  const pushOptionRow = (cardId, groupNum, row) => {
    const cid = Number(cardId);
    const gNum = Number(groupNum || 1);
    if (!cid) return;

    if (!luckOptionsByCard.has(cid)) {
      luckOptionsByCard.set(cid, new Map());
    }
    const cardGroups = luckOptionsByCard.get(cid);
    if (!cardGroups.has(gNum)) {
      cardGroups.set(gNum, []);
    }
    cardGroups.get(gNum).push(row);
  };

  const groupCols = ['luck_group', 'option_index', 'luck_option', 'group_index', 'option_no', 'slot_group'];
  const baseEffects = [];

  for (const eff of scEffects) {
    let foundGroup = null;
    for (const col of groupCols) {
      if (eff[col] !== undefined && eff[col] !== null && Number(eff[col]) > 0) {
        foundGroup = Number(eff[col]);
        break;
      }
    }
    if (foundGroup !== null) {
      pushOptionRow(eff.storycard_id, foundGroup, eff);
    } else {
      baseEffects.push(eff);
    }
  }

  if (luckOptionsByCard.size === 0) {
    try {
      const [tables] = await pool.query(
        `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME IN ('storycardluckeffect', 'storycard_luck_effect', 'storycardluckoption', 'storycard_luck_option')`
      );

      if (tables.length > 0) {
        const tableName = tables[0].TABLE_NAME;
        const [luckRows] = await pool.query(`SELECT * FROM \`${tableName}\``);

        for (const row of luckRows) {
          const gNum =
            row.luck_group ??
            row.option_index ??
            row.group_index ??
            row.luck_option ??
            row.option_no ??
            row.option_id ??
            1;
          pushOptionRow(row.storycard_id, gNum, row);
        }
      }
    } catch (err) {
      console.warn('Không thể đọc bảng luck effect options:', err.message);
    }
  }

  const formattedMap = new Map();
  for (const [cid, groupsMap] of luckOptionsByCard.entries()) {
    const groupsArr = Array.from(groupsMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([optIdx, effs]) => ({
        option_index: optIdx,
        effects: effs,
      }));
    formattedMap.set(cid, groupsArr);
  }

  return { baseEffects, luckOptionsMap: formattedMap };
}

async function getDataset() {
  if (cachedDataset && Date.now() - cacheTimestamp < CACHE_TTL_MS) {
    return cachedDataset;
  }

  const [storyCards] = await pool.query('SELECT * FROM storycard');
  const [rawScEffects] = await pool.query('SELECT * FROM storycardeffect');
  const { baseEffects, luckOptionsMap } = await loadLuckEffectOptionsMap(rawScEffects);

  // Tải chỉ số cơ bản từ bảng storycardstat
  let scStats = [];
  try {
    const [rows] = await pool.query('SELECT * FROM storycardstat');
    scStats = rows;
  } catch (err) {
    console.warn('Lỗi đọc bảng storycardstat:', err.message);
  }

  // Tải chỉ số EX từ bảng storycardexstat
  let scExStats = [];
  try {
    const [rows] = await pool.query('SELECT * FROM storycardexstat');
    scExStats = rows;
  } catch (err) {
    console.warn('Lỗi đọc bảng storycardexstat:', err.message);
  }

  const effectsByCardId = new Map();
  for (const eff of baseEffects) {
    const cid = Number(eff.storycard_id);
    if (!effectsByCardId.has(cid)) effectsByCardId.set(cid, []);
    effectsByCardId.get(cid).push(eff);
  }

  const statsByCardId = new Map(
    scStats.map((row) => [Number(row.storycard_id), row])
  );

  const exStatsByCardId = new Map(
    scExStats.map((row) => [Number(row.storycard_id), row])
  );

  const allStoryCards = storyCards.map((card) => {
    const cid = Number(card.storycard_id);
    return {
      ...card,
      stats: statsByCardId.get(cid) || null,
      effects: effectsByCardId.get(cid) || [],
      luck_effect_options: luckOptionsMap.get(cid) || [],
      ex_stats: exStatsByCardId.get(cid) || null,
    };
  });

  const [friends] = await pool.query(
    'SELECT friend_id, name, universe, role, rarity_code, is_rebirth, image_url FROM friend'
  );
  const [stats] = await pool.query('SELECT * FROM friendstat');
  const [spellcards] = await pool.query('SELECT * FROM spellcard ORDER BY friend_id, card_index');
  const [spellEffects] = await pool.query('SELECT * FROM spellcardeffect');
  const [bulletlines] = await pool.query('SELECT * FROM bulletline ORDER BY spellcard_id, line_index');
  const [bulletProps] = await pool.query('SELECT * FROM bulletproperty ORDER BY bullet_id, property_index');
  const [bulletKillers] = await pool.query('SELECT * FROM bulletkiller');

  // Tải unit_tags của nhân vật để kiểm tra điều kiện `tag` lock trên Story Card / Luck Card
  const tagsByFriend = new Map();
  try {
    const [tagRows] = await pool.query('SELECT * FROM friendtag');
    for (const tr of tagRows) {
      const fid = Number(tr.friend_id);
      const tVal = tr.tag_name || tr.tag || tr.name || '';
      if (!fid || !tVal) continue;
      if (!tagsByFriend.has(fid)) tagsByFriend.set(fid, []);
      tagsByFriend.get(fid).push(tVal);
    }
  } catch {
    // Bỏ qua nếu không có bảng friendtag
  }

  const statByFriend = new Map(stats.map((s) => [s.friend_id, s]));

  const preEffectsBySpellcard = new Map();
  for (const se of spellEffects) {
    const phase = String(se.effect_phase || se.phase || 'PRE').trim().toUpperCase();
    if (phase !== 'PRE') continue;
    if (!preEffectsBySpellcard.has(se.spellcard_id)) {
      preEffectsBySpellcard.set(se.spellcard_id, []);
    }
    preEffectsBySpellcard.get(se.spellcard_id).push(se);
  }

  const propsByBullet = new Map();
  for (const p of bulletProps) {
    if (!propsByBullet.has(p.bullet_id)) propsByBullet.set(p.bullet_id, []);
    propsByBullet.get(p.bullet_id).push(p);
  }

  const killersByBullet = new Map();
  for (const k of bulletKillers) {
    if (!killersByBullet.has(k.bullet_id)) killersByBullet.set(k.bullet_id, []);
    killersByBullet.get(k.bullet_id).push(k.killer_name);
  }

  const linesBySpellcard = new Map();
  for (const bl of bulletlines) {
    if (!linesBySpellcard.has(bl.spellcard_id)) linesBySpellcard.set(bl.spellcard_id, []);
    linesBySpellcard.get(bl.spellcard_id).push({
      ...bl,
      properties: propsByBullet.get(bl.bullet_id) || [],
      killers: killersByBullet.get(bl.bullet_id) || [],
    });
  }

  const scByFriend = new Map();
  const spellcardLookup = new Map();
  for (const sc of spellcards) {
    const fullSc = {
      ...sc,
      pre_effects: preEffectsBySpellcard.get(sc.spellcard_id) || [],
      bullet_lines: linesBySpellcard.get(sc.spellcard_id) || [],
    };
    if (!scByFriend.has(sc.friend_id)) scByFriend.set(sc.friend_id, []);
    scByFriend.get(sc.friend_id).push(fullSc);
    spellcardLookup.set(Number(sc.spellcard_id), fullSc);
  }

  const friendLookup = new Map();
  const allFriendsWithSpellCards = friends.map((f) => {
    const fullFriend = {
      ...f,
      unit_tags: tagsByFriend.get(Number(f.friend_id)) || [],
      stats: statByFriend.get(f.friend_id) || {
        yin_atk: 1000,
        yang_atk: 1000,
        yin_def: 800,
        yang_def: 800,
        agility: 800,
      },
      spellcards: scByFriend.get(f.friend_id) || [],
    };
    friendLookup.set(Number(f.friend_id), fullFriend);
    return fullFriend;
  });

  cachedDataset = {
    allStoryCards,
    storyCardLookup: new Map(allStoryCards.map((c) => [Number(c.storycard_id), c])),
    allFriendsWithSpellCards,
    friendLookup,
    spellcardLookup,
  };
  cacheTimestamp = Date.now();
  return cachedDataset;
}

exports.getSpellCardRecommendations = async (req, res) => {
  try {
    const spellcardId = Number(req.params.spellcardId);
    const limit = Math.min(Number(req.query.limit) || 30, 80);
    const dataset = await getDataset();

    const sc = dataset.spellcardLookup.get(spellcardId);
    if (!sc) {
      return res.status(404).json({ message: 'Không tìm thấy Spell Card' });
    }

    const friend = dataset.friendLookup.get(Number(sc.friend_id));
    if (!friend) {
      return res.status(404).json({ message: 'Không tìm thấy nhân vật sở hữu Spell Card' });
    }

    const result = rankStoryCardsForSpellCard(
      friend,
      sc.bullet_lines,
      dataset.allStoryCards,
      limit,
      {
        target_type: sc.target_type,
        pre_effects: sc.pre_effects || [],
      }
    );

    return res.json({
      spellcard_id: sc.spellcard_id,
      card_title: sc.card_title,
      friend_role: friend.role,
      ...result,
    });
  } catch (err) {
    console.error('Lỗi getSpellCardRecommendations:', err);
    return res.status(500).json({ message: 'Lỗi tính toán tối ưu Story Card' });
  }
};

exports.getStoryCardBestUsers = async (req, res) => {
  try {
    const storycardId = Number(req.params.storycardId);
    const spellCategory = String(req.query.type || 'ALL').toUpperCase();
    const mode = String(req.query.mode || 'ZERO_BUFF').toUpperCase();
    const search = String(req.query.search || '');
    const limit = Math.min(Number(req.query.limit) || 40, 100);

    const dataset = await getDataset();
    const card = dataset.storyCardLookup.get(storycardId);
    if (!card) {
      return res.status(404).json({ message: 'Không tìm thấy Story Card' });
    }

    const ranking = rankFriendsForStoryCard(card, dataset.allFriendsWithSpellCards, {
      spellCategory,
      mode,
      search,
      limit,
    });

    return res.json({
      storycard_id: card.storycard_id,
      name: card.name,
      mode,
      spell_category: spellCategory,
      total_matches: ranking.length,
      results: ranking,
    });
  } catch (err) {
    console.error('Lỗi getStoryCardBestUsers:', err);
    return res.status(500).json({ message: 'Lỗi tính toán nhân vật phù hợp Story Card' });
  }
};

exports.clearOptimizerCache = clearOptimizerCache;