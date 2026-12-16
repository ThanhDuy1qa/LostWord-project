/**
 * Bộ máy tính toán % đóng góp Bullet Line & Xếp hạng tối ưu Story Card <-> Spell Card
 * Hỗ trợ:
 *  - Quét toàn bộ các dòng hiệu ứng của Story Card (SELF, PARTY, ENEMY, TARGET)
 *  - Kiểm tra điều kiện khóa (role_lock, tag, character_lock) trên CẢ hiệu ứng gốc lẫn Luck Effect Options
 *  - Tách mỗi cặp Luck Effect Option (luck_group) có tăng sát thương thành 1 item xếp hạng riêng biệt
 *  - Tính sẵn pre_effects của Spell Card vào cấp buff trước khi xếp hạng
 *  - Xử lý đầy đủ các thuộc tính inline: HARD, SLICE, SPECULAR, PIERCING, SURE_HIT
 *  - Phân tách 3 kịch bản: ZERO_BUFF, FULL_BREAK, và RAW_DAMAGE (chỉ tính Element / Bullet Type)
 *  - Ghi chú cảnh báo Single-Target Debuff (target = 'TARGET')
 */

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

const ELEMENTS = new Set(['FIRE', 'WATER', 'WOOD', 'METAL', 'EARTH', 'SUN', 'MOON', 'STAR', 'NO']);
const BULLETS = new Set([
  'BODY', 'ENERGY', 'HEAVY', 'LASER', 'LIGHT', 'LIQUID',
  'MISSILE', 'NORMAL', 'OFUDA', 'SHARP', 'SLASH',
]);

const normalizeRole = (role = '') => {
  const r = String(role || '').trim().toUpperCase();
  if (!r || r === 'ALL' || r === 'ANY' || r === 'NONE' || r === 'NULL') return '';
  if (r.startsWith('ATK') || r.startsWith('ATTACK')) return 'ATTACK';
  if (r.startsWith('SPD') || r.startsWith('SPEED')) return 'SPEED';
  if (r.startsWith('DES') || r.startsWith('DESTROY')) return 'DESTROY';
  if (r.startsWith('TEC') || r.startsWith('TECH')) return 'TECHNICAL';
  if (r.startsWith('SUP') || r.startsWith('SUPPORT')) return 'SUPPORT';
  if (r.startsWith('DEF') || r.startsWith('DEFENSE')) return 'DEFENSE';
  if (r.startsWith('HEA') || r.startsWith('HEAL')) return 'HEAL';
  if (r.startsWith('DEB') || r.startsWith('DEBUFF')) return 'DEBUFF';
  return r;
};

const formatRoleTitle = (normRole = '') => {
  if (!normRole) return '';
  return normRole.charAt(0) + normRole.slice(1).toLowerCase();
};

const normalizeElementCode = (raw = '') => {
  const s = String(raw || '').trim().toUpperCase();
  if (!s || s === 'NO' || s === 'NO ELEMENT' || s === 'NO_ELEMENT' || s === 'NONE') return 'NO';
  return s;
};

const stripRebirth = (name = '') =>
  String(name || '')
    .replace(/\s*\(Rebirth\)\s*/gi, '')
    .replace(/\s+Rebirth$/gi, '')
    .trim()
    .toLowerCase();

/**
 * Kiểm tra điều kiện khóa (role_lock, tag, character_lock) cho 1 dòng hiệu ứng bất kỳ
 */
function evaluateEffectConditionLocks(eff, friendContext = {}) {
  const normFriendRole = normalizeRole(friendContext.role || '');
  const friendNameClean = stripRebirth(friendContext.name || '');
  const friendTags = new Set(
    (Array.isArray(friendContext.unit_tags) ? friendContext.unit_tags : []).map((t) =>
      String(t || '').trim().toLowerCase()
    )
  );

  // 1. Kiểm tra role_lock / class_lock
  let rawRole = eff.role_lock || eff.class_lock || eff.required_role || eff.role || '';
  if (!rawRole) {
    const text = String(eff.condition_text || eff.extra_text || eff.effect_text || '');
    const match = text.match(/\b(Attack|Speed|Destroy|Technical|Tech|Support|Defense|Heal|Debuff)[-\s]*Class\b/i);
    if (match) rawRole = match[1];
  }
  const requiredRole = normalizeRole(rawRole);

  // 2. Kiểm tra tag lock
  const rawTag = String(eff.tag || '').trim();
  const requiredTag = rawTag && rawTag.toUpperCase() !== 'NULL' ? rawTag : '';

  // 3. Kiểm tra character_lock
  const rawChar = String(eff.character_lock || '').trim();
  const requiredChar = rawChar && rawChar.toUpperCase() !== 'NULL' ? rawChar : '';

  const lockBadges = [];
  let isMatched = true;

  if (requiredRole) {
    lockBadges.push(`${formatRoleTitle(requiredRole)}-Class`);
    if (normFriendRole && requiredRole !== normFriendRole) {
      isMatched = false;
    }
  }

  if (requiredTag) {
    lockBadges.push(`Tag: ${requiredTag}`);
    if (friendTags.size > 0 && !friendTags.has(requiredTag.toLowerCase())) {
      isMatched = false;
    } else if (friendTags.size === 0 && friendContext.name) {
      isMatched = false;
    }
  }

  if (requiredChar) {
    lockBadges.push(`Char: ${requiredChar}`);
    if (friendNameClean && !friendNameClean.includes(stripRebirth(requiredChar))) {
      isMatched = false;
    }
  }

  return {
    isMatched,
    requiredRole,
    lockLabel: lockBadges.join(' · '),
  };
}

function extractStoryCardBonusStats(card = {}) {
  const src = card.stats && typeof card.stats === 'object' ? card.stats : card;
  const totals = {
    yin_atk: Number(src.yin_atk ?? src.ying_atk ?? 0),
    yang_atk: Number(src.yang_atk ?? 0),
    yin_def: Number(src.yin_def ?? src.ying_def ?? 0),
    yang_def: Number(src.yang_def ?? 0),
    agility: Number(src.agility ?? src.agi ?? 0),
  };

  const ex = card.ex_stats || card;
  const addSlot = (rawType, rawMax) => {
    const type = String(rawType || '').trim().toLowerCase();
    const maxVal = Number(rawMax || 0);
    if (!type || maxVal <= 0) return;
    if (type === 'yin_atk' || type === 'ying_atk') totals.yin_atk += maxVal;
    else if (type === 'yang_atk') totals.yang_atk += maxVal;
    else if (type === 'yin_def' || type === 'ying_def') totals.yin_def += maxVal;
    else if (type === 'yang_def') totals.yang_def += maxVal;
    else if (type === 'agility' || type === 'agi') totals.agility += maxVal;
  };
  addSlot(ex.stat1_type, ex.stat1_max);
  addSlot(ex.stat2_type, ex.stat2_max);

  return totals;
}

function formatSingleEffectLine(eff) {
  const code = String(eff.effect_code || '').trim().toUpperCase();
  const dir = String(eff.direction || 'UP').trim().toUpperCase();
  const val = Number(eff.value || 0);
  const target = String(eff.target || 'SELF').trim().toUpperCase();
  const turns = Number(eff.duration || eff.turns || 0);

  if (val <= 0) return null;

  const isAllySide = target === 'SELF' || target === 'PARTY';
  const isEnemySide = target === 'ENEMY' || target === 'TARGET';
  const isSingleTargetEnemy = target === 'TARGET';
  const turnSuffix = turns > 0 ? ` (${turns}T)` : '';

  let label = '';

  if (isAllySide && dir === 'UP' && (code === 'LUCK' || code === 'LUCK_UP')) {
    label = `Luck +${val}`;
  } else if (ELEMENTS.has(code) && dir === 'UP') {
    label = `${code} +${val}%`;
  } else if (BULLETS.has(code) && dir === 'UP') {
    label = `${code} +${val}%`;
  } else if (isAllySide && dir === 'UP') {
    const partySuffix = target === 'PARTY' ? ' [Party]' : '';
    if (code === 'YANG_ATK') label = `Yang ATK +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'YANG_ATK_II') label = `Yang ATK II +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'YING_ATK' || code === 'YIN_ATK') label = `Yin ATK +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'YING_ATK_II' || code === 'YIN_ATK_II') label = `Yin ATK II +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'YANG_DEF') label = `Yang DEF +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'YANG_DEF_II') label = `Yang DEF II +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'YING_DEF' || code === 'YIN_DEF') label = `Yin DEF +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'YING_DEF_II' || code === 'YIN_DEF_II') label = `Yin DEF II +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'AGI') label = `AGI +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'AGI_II') label = `AGI II +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'CRIT_ATK') label = `Crit ATK +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'CRIT_ATK_II') label = `Crit ATK II +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'ACC') label = `ACC +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'ACC_II') label = `ACC II +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'EVA') label = `EVA +${val}${partySuffix}${turnSuffix}`;
    else if (code === 'SPIRIT_POWER_UP' || code === 'SPIRIT_POWER') label = `Spirit Power +${val} P${partySuffix}`;
    else {
      label = `${code.replace(/_/g, ' ')} +${val}${partySuffix}${turnSuffix}`;
    }
  } else if (isEnemySide && dir === 'DOWN') {
    const stSuffix = isSingleTargetEnemy ? ' [ST]' : '';
    if (code === 'YANG_DEF') label = `Enemy Yang DEF -${val}${stSuffix}${turnSuffix}`;
    else if (code === 'YANG_DEF_II') label = `Enemy Yang DEF II -${val}${stSuffix}${turnSuffix}`;
    else if (code === 'YING_DEF' || code === 'YIN_DEF') label = `Enemy Yin DEF -${val}${stSuffix}${turnSuffix}`;
    else if (code === 'YING_DEF_II' || code === 'YIN_DEF_II') label = `Enemy Yin DEF II -${val}${stSuffix}${turnSuffix}`;
    else if (code === 'CRIT_DEF') label = `Enemy Crit DEF -${val}${stSuffix}${turnSuffix}`;
    else if (code === 'CRIT_DEF_II') label = `Enemy Crit DEF II -${val}${stSuffix}${turnSuffix}`;
    else if (code === 'EVA') label = `Enemy EVA -${val}${stSuffix}${turnSuffix}`;
    else if (code === 'EVA_II') label = `Enemy EVA II -${val}${stSuffix}${turnSuffix}`;
    else {
      label = `Enemy ${code.replace(/_/g, ' ')} -${val}${stSuffix}${turnSuffix}`;
    }
  }

  return label;
}

/**
 * Tổng hợp hồ sơ tính sát thương cho 1 Story Card (kèm 1 cặp Luck Option cụ thể nếu có)
 */
function buildStoryCardProfile(card, baseEffects = [], friendContext = {}, chosenLuckOption = null) {
  const normFriendRole = normalizeRole(friendContext.role || '');
  const bonusStats = extractStoryCardBonusStats(card);

  const hasBonusStats =
    bonusStats.yin_atk > 0 ||
    bonusStats.yang_atk > 0 ||
    bonusStats.yin_def > 0 ||
    bonusStats.yang_def > 0 ||
    bonusStats.agility > 0;

  const luckOptionsList = Array.isArray(card.luck_effect_options) ? card.luck_effect_options : [];

  const profile = {
    storycard_id: card.storycard_id,
    name: card.name,
    rarity: card.rarity,
    image_url: card.image_url,
    bonusStats,
    eleBonus: {},
    bulletBonus: {},
    yangAtkUp: 0,
    yangAtkUpII: 0,
    yinAtkUp: 0,
    yinAtkUpII: 0,
    yangDefUp: 0,
    yangDefUpII: 0,
    yinDefUp: 0,
    yinDefUpII: 0,
    agiUp: 0,
    agiUpII: 0,
    critAtkUp: 0,
    critAtkUpII: 0,
    accUp: 0,
    accUpII: 0,
    yangDefDown: 0,
    yangDefDownII: 0,
    yinDefDown: 0,
    yinDefDownII: 0,
    luckUp: 0,
    appliedRoles: new Set(),
    lockedRoles: new Set(),
    allEffects: [], // Toàn bộ hiệu ứng gốc của thẻ [{ text, is_active, class_lock }]
    luckOptionPair: chosenLuckOption
      ? {
          option_index: chosenLuckOption.option_index,
          effects: [], // [{ text, is_active, class_lock }]
        }
      : null,
    activeTags: [],
    hasSingleTargetDebuff: false,
    singleTargetEffects: [],
    hasPartyBuff: false,
    hasAnyDamageEffect: hasBonusStats,
    hasRawModifierEffect: hasBonusStats,
    hasLuckEffect: luckOptionsList.length > 0 || Boolean(card.ex_stats),
  };

  const applyEffectRow = (eff, isFromLuckOption = false) => {
    const condCheck = evaluateEffectConditionLocks(eff, friendContext);
    const isMatchedClass = condCheck.isMatched;

    if (condCheck.requiredRole) {
      profile.lockedRoles.add(condCheck.requiredRole);
      if (isMatchedClass && normFriendRole) {
        profile.appliedRoles.add(condCheck.requiredRole);
      }
    }

    const code = String(eff.effect_code || '').trim().toUpperCase();
    const dir = String(eff.direction || 'UP').trim().toUpperCase();
    const val = Number(eff.value || 0);
    const target = String(eff.target || 'SELF').trim().toUpperCase();

    const isAllySide = target === 'SELF' || target === 'PARTY';
    const isEnemySide = target === 'ENEMY' || target === 'TARGET';
    const isSingleTargetEnemy = target === 'TARGET';

    if (val <= 0) return;

    const displayLabel = formatSingleEffectLine(eff);
    if (!displayLabel) return;

    if (isMatchedClass) {
      if (isAllySide && dir === 'UP' && (code === 'LUCK' || code === 'LUCK_UP')) {
        profile.luckUp += val;
        profile.hasLuckEffect = true;
      } else if (ELEMENTS.has(code) && dir === 'UP') {
        profile.eleBonus[code] = (profile.eleBonus[code] || 0) + val;
        profile.hasAnyDamageEffect = true;
        profile.hasRawModifierEffect = true;
      } else if (BULLETS.has(code) && dir === 'UP') {
        profile.bulletBonus[code] = (profile.bulletBonus[code] || 0) + val;
        profile.hasAnyDamageEffect = true;
        profile.hasRawModifierEffect = true;
      } else if (isAllySide && dir === 'UP') {
        if (code === 'YANG_ATK') { profile.yangAtkUp += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'YANG_ATK_II') { profile.yangAtkUpII += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'YING_ATK' || code === 'YIN_ATK') { profile.yinAtkUp += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'YING_ATK_II' || code === 'YIN_ATK_II') { profile.yinAtkUpII += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'YANG_DEF') { profile.yangDefUp += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'YANG_DEF_II') { profile.yangDefUpII += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'YING_DEF' || code === 'YIN_DEF') { profile.yinDefUp += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'YING_DEF_II' || code === 'YIN_DEF_II') { profile.yinDefUpII += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'AGI') { profile.agiUp += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'AGI_II') { profile.agiUpII += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'CRIT_ATK') { profile.critAtkUp += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'CRIT_ATK_II') { profile.critAtkUpII += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'ACC') { profile.accUp += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'ACC_II') { profile.accUpII += val; profile.hasAnyDamageEffect = true; }

        if (target === 'PARTY') {
          profile.hasPartyBuff = true;
        }
      } else if (isEnemySide && dir === 'DOWN') {
        if (code === 'YANG_DEF') { profile.yangDefDown += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'YANG_DEF_II') { profile.yangDefDownII += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'YING_DEF' || code === 'YIN_DEF') { profile.yinDefDown += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'YING_DEF_II' || code === 'YIN_DEF_II') { profile.yinDefDownII += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'CRIT_DEF') { profile.critAtkUp += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'CRIT_DEF_II') { profile.critAtkUpII += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'EVA') { profile.accUp += val; profile.hasAnyDamageEffect = true; }
        else if (code === 'EVA_II') { profile.accUpII += val; profile.hasAnyDamageEffect = true; }

        if (isSingleTargetEnemy) {
          profile.hasSingleTargetDebuff = true;
          profile.singleTargetEffects.push(displayLabel.replace(' [ST]', ''));
        }
      }
    }

    const effEntry = {
      text: displayLabel,
      is_active: isMatchedClass,
      class_lock: condCheck.lockLabel,
    };

    if (isFromLuckOption && profile.luckOptionPair) {
      profile.luckOptionPair.effects.push(effEntry);
      profile.activeTags.push(
        !isMatchedClass && condCheck.lockLabel ? `${displayLabel} (${condCheck.lockLabel})` : displayLabel
      );
    } else {
      profile.allEffects.push(effEntry);
      profile.activeTags.push(
        !isMatchedClass && condCheck.lockLabel ? `${displayLabel} (${condCheck.lockLabel})` : displayLabel
      );
    }
  };

  for (const eff of baseEffects) {
    applyEffectRow(eff, false);
  }

  if (chosenLuckOption && Array.isArray(chosenLuckOption.effects)) {
    for (const luckEff of chosenLuckOption.effects) {
      applyEffectRow(luckEff, true);
    }
  }

  return profile;
}

function buildCardNotes(cardProfile, spellTargetType = '', mode = 'ZERO_BUFF') {
  if (mode === 'RAW_DAMAGE') return [];

  const notes = [];
  const isSpellAoe = String(spellTargetType || '').trim().toLowerCase() === 'all';

  if (cardProfile.hasSingleTargetDebuff) {
    const stList = cardProfile.singleTargetEffects.join(', ');
    if (isSpellAoe) {
      notes.push(`Single-Target debuff (${stList}): chỉ áp dụng lên 1 mục tiêu chính khi dùng Spell AoE.`);
    } else {
      notes.push(`Single-Target debuff (${stList}): chỉ tác dụng lên 1 kẻ địch.`);
    }
  }

  if (cardProfile.hasPartyBuff) {
    notes.push('Buff toàn đội (Party).');
  }

  return notes;
}

function inspectSpellCardScaling(lines = []) {
  let hasHard = false;
  let hasSlice = false;
  let hasSpecular = false;
  let hasPiercing = false;

  for (const line of lines) {
    for (const prop of (line.properties || [])) {
      const code = String(prop.property_code || '').trim().toUpperCase();
      if (code === 'HARD' && Number(prop.value || 0) > 0) hasHard = true;
      if (code === 'SLICE' && Number(prop.value || 0) > 0) hasSlice = true;
      if (code === 'SPECULAR') hasSpecular = true;
      if (code === 'PIERCING') hasPiercing = true;
    }
  }
  return { hasHard, hasSlice, hasSpecular, hasPiercing };
}

function parseSpellPreEffects(preEffects = []) {
  const pre = {
    yangAtk: 0,
    yinAtk: 0,
    yangDef: 0,
    yinDef: 0,
    agi: 0,
    critAtk: 0,
    acc: 0,
    enemyYangDefDown: 0,
    enemyYinDefDown: 0,
  };

  for (const eff of preEffects) {
    const code = String(eff.effect_code || '').trim().toUpperCase();
    const dir = String(eff.direction || 'UP').trim().toUpperCase();
    const val = Number(eff.value || 0);
    const target = String(eff.target || 'SELF').trim().toUpperCase();

    const isAlly = target === 'SELF' || target === 'PARTY';
    const isEnemy = target === 'ENEMY' || target === 'TARGET';

    if (val <= 0) continue;

    if (isAlly && dir === 'UP') {
      if (code === 'YANG_ATK') pre.yangAtk += val;
      else if (code === 'YING_ATK' || code === 'YIN_ATK') pre.yinAtk += val;
      else if (code === 'YANG_DEF') pre.yangDef += val;
      else if (code === 'YING_DEF' || code === 'YIN_DEF') pre.yinDef += val;
      else if (code === 'AGI') pre.agi += val;
      else if (code === 'CRIT_ATK') pre.critAtk += val;
      else if (code === 'ACC') pre.acc += val;
    } else if (isEnemy && dir === 'DOWN') {
      if (code === 'YANG_DEF') pre.enemyYangDefDown += val;
      else if (code === 'YING_DEF' || code === 'YIN_DEF') pre.enemyYinDefDown += val;
      else if (code === 'CRIT_DEF') pre.critAtk += val;
      else if (code === 'EVA') pre.acc += val;
    }
  }
  return pre;
}

function evaluateSpellCardDamage(unitStats, lines, cardProfile = null, options = {}) {
  const mode = options.mode || 'ZERO_BUFF';
  const maxBoost = options.maxBoost ?? 3;
  const isFullBreak = mode === 'FULL_BREAK';
  const isRawDamage = mode === 'RAW_DAMAGE';

  // Chế độ RAW_DAMAGE bỏ qua toàn bộ buff/debuff chỉ số và pre_effects, chỉ tính Element / Bullet Type
  const pre = isRawDamage ? parseSpellPreEffects([]) : parseSpellPreEffects(options.preEffects || []);
  const breakDefFactor = isFullBreak ? 4.0 : 1.0;

  const cardBonus = cardProfile?.bonusStats || {};
  const totalUnitYinAtk = Number(unitStats.yin_atk || 1000) + Number(cardBonus.yin_atk || 0);
  const totalUnitYangAtk = Number(unitStats.yang_atk || 1000) + Number(cardBonus.yang_atk || 0);
  const totalUnitYinDef = Number(unitStats.yin_def || 800) + Number(cardBonus.yin_def || 0);
  const totalUnitYangDef = Number(unitStats.yang_def || 800) + Number(cardBonus.yang_def || 0);
  const totalUnitAgi = Number(unitStats.agility || 800) + Number(cardBonus.agility || 0);

  let totalScore = 0;
  const lineBreakdown = [];

  for (const line of lines) {
    if ((line.boost_cost ?? 0) > maxBoost) continue;

    // Quét các TAG inline trên dòng đạn: SPECULAR, PIERCING, SURE_HIT
    let isSpecular = false;
    let isPiercing = false;
    let isSureHit = false;
    for (const prop of (line.properties || [])) {
      const pCode = String(prop.property_code || '').trim().toUpperCase();
      if (pCode === 'SPECULAR') isSpecular = true;
      else if (pCode === 'PIERCING') isPiercing = true;
      else if (pCode === 'SURE_HIT') isSureHit = true;
    }

    const isYin = String(line.damage_type || 'YANG').toUpperCase() === 'YIN';
    // Specular: Đánh vào loại DEF đối nghịch (YIN đánh Yang DEF, YANG đánh Yin DEF)
    const targetYinDef = isSpecular ? !isYin : isYin;

    const baseAtk = isYin ? totalUnitYinAtk : totalUnitYangAtk;
    const baseDef = isYin ? totalUnitYinDef : totalUnitYangDef;
    const baseAgi = totalUnitAgi;

    const preAtk = isYin ? pre.yinAtk : pre.yangAtk;
    const preDef = isYin ? pre.yinDef : pre.yangDef;
    const preEnemyDefDown = targetYinDef ? pre.enemyYinDefDown : pre.enemyYangDefDown;

    const atkLv1 = isRawDamage
      ? 0
      : clamp(preAtk + (cardProfile ? (isYin ? cardProfile.yinAtkUp : cardProfile.yangAtkUp) : 0), 0, 10);
    const atkLv2 = isRawDamage
      ? 0
      : clamp(cardProfile ? (isYin ? cardProfile.yinAtkUpII : cardProfile.yangAtkUpII) : 0, 0, 10);
    const defLv1 = isRawDamage
      ? 0
      : clamp(preDef + (cardProfile ? (isYin ? cardProfile.yinDefUp : cardProfile.yangDefUp) : 0), 0, 10);
    const defLv2 = isRawDamage
      ? 0
      : clamp(cardProfile ? (isYin ? cardProfile.yinDefUpII : cardProfile.yangDefUpII) : 0, 0, 10);
    const agiLv1 = isRawDamage ? 0 : clamp(pre.agi + (cardProfile ? cardProfile.agiUp : 0), 0, 10);
    const agiLv2 = isRawDamage ? 0 : clamp(cardProfile ? cardProfile.agiUpII : 0, 0, 10);

    const critLv1 = isRawDamage ? 0 : clamp(pre.critAtk + (cardProfile ? cardProfile.critAtkUp : 0), 0, 10);
    const critLv2 = isRawDamage ? 0 : clamp(cardProfile ? cardProfile.critAtkUpII : 0, 0, 10);
    const accLv1 = isRawDamage ? 0 : clamp(pre.acc + (cardProfile ? cardProfile.accUp : 0), 0, 10);
    const accLv2 = isRawDamage ? 0 : clamp(cardProfile ? cardProfile.accUpII : 0, 0, 10);

    // Piercing: Không bị ảnh hưởng bởi DEF Down (cấp I và II), nhưng vẫn hưởng Full Break bình thường
    const ignoreEnemyDefDown = isPiercing || isFullBreak || isRawDamage;
    const enemyDefDownLv1 = ignoreEnemyDefDown
      ? 0
      : clamp(
          preEnemyDefDown + (cardProfile ? (targetYinDef ? cardProfile.yinDefDown : cardProfile.yangDefDown) : 0),
          0,
          10
        );
    const enemyDefDownLv2 = ignoreEnemyDefDown
      ? 0
      : clamp(
          cardProfile ? (targetYinDef ? cardProfile.yinDefDownII : cardProfile.yangDefDownII) : 0,
          0,
          10
        );

    const effAtk = baseAtk * (1 + 0.3 * atkLv1) * (1 + 0.3 * atkLv2);
    let effScale = 0;
    const inlineScales = [];

    for (const prop of (line.properties || [])) {
      const pCode = String(prop.property_code || '').trim().toUpperCase();
      const pRatio = Number(prop.value || 0) / 100;
      if (pRatio <= 0) continue;

      if (pCode === 'HARD') {
        effScale += baseDef * (1 + 0.3 * defLv1) * (1 + 0.3 * defLv2) * pRatio;
        inlineScales.push({ type: 'HARD', percent: Number(prop.value) });
      } else if (pCode === 'SLICE') {
        effScale += baseAgi * (1 + 0.3 * agiLv1) * (1 + 0.3 * agiLv2) * pRatio;
        inlineScales.push({ type: 'SLICE', percent: Number(prop.value) });
      }
    }

    const eleCode = normalizeElementCode(line.element);
    const bulletCode = String(line.bullet_type || '').toUpperCase();
    const eleMult = isFullBreak && eleCode !== 'NO' ? 2.0 : 1.0;

    // Hệ số % Element + % Bullet Type của Story Card được áp dụng ở mọi chế độ
    const elePct = cardProfile ? (cardProfile.eleBonus[eleCode] || 0) : 0;
    const bulletPct = cardProfile ? (cardProfile.bulletBonus[bulletCode] || 0) : 0;
    const cardTypeMult = 1 + (elePct + bulletPct) / 100;

    const hasKiller = Array.isArray(line.killers) && line.killers.length > 0;
    const critRate = hasKiller ? 1.0 : clamp(Number(line.cri || 5) / 100, 0, 1);
    const critDamageMult = (2.0 + 0.3 * critLv1) * Math.pow(1.17, critLv2);
    const expectedCritMult = (1 - critRate) * 1.0 + critRate * critDamageMult;

    const baseAcc = Number(line.acc || 100) / 100;
    const accMult = Math.min(3.0, Math.pow(1.2, accLv1)) * Math.min(3.0, Math.pow(1.2, accLv2));
    const hitChance = isSureHit ? 1.0 : clamp(baseAcc * accMult, 0, 1);

    const enemyDefDebuffMult = (1 + 0.3 * enemyDefDownLv1) * (1 + 0.3 * enemyDefDownLv2);

    const pwr = Number(line.pwr || 0);
    const count = Number(line.bullet_count || 1);

    const rawLineDmg =
      (effAtk + effScale) *
      expectedCritMult *
      eleMult *
      cardTypeMult *
      enemyDefDebuffMult *
      breakDefFactor *
      hitChance *
      pwr *
      count;

    totalScore += rawLineDmg;
    lineBreakdown.push({
      line_index: line.line_index,
      boost_cost: line.boost_cost,
      element: line.element,
      bullet_type: line.bullet_type,
      damage_type: line.damage_type,
      pwr,
      bullet_count: count,
      inline_scales: inlineScales,
      is_specular: isSpecular,
      is_piercing: isPiercing,
      is_sure_hit: isSureHit,
      has_killer: hasKiller,
      raw_score: rawLineDmg,
      share_percent: 0,
    });
  }

  if (totalScore > 0) {
    for (const item of lineBreakdown) {
      item.share_percent = Number(((item.raw_score / totalScore) * 100).toFixed(2));
    }
  }

  return {
    totalScore,
    lineBreakdown,
  };
}

/**
 * Tạo danh sách các item xếp hạng riêng biệt cho từng cặp Luck Effect Option có tăng sát thương
 */
function expandLuckCardOptionEntries(
  card,
  unitStats,
  lines,
  friendContext,
  baseScore,
  mode,
  preEffects,
  spellTargetType
) {
  const optionsList = Array.isArray(card.luck_effect_options) ? card.luck_effect_options : [];
  const entries = [];
  const isRawMode = mode === 'RAW_DAMAGE';

  if (optionsList.length === 0) {
    const profile = buildStoryCardProfile(card, card.effects || [], friendContext, null);
    if (isRawMode ? !profile.hasRawModifierEffect : !profile.hasAnyDamageEffect) return entries;

    const evalRes = evaluateSpellCardDamage(unitStats, lines, profile, { mode, preEffects });
    const gainPct = baseScore > 0
      ? Number((((evalRes.totalScore - baseScore) / baseScore) * 100).toFixed(2))
      : 0;

    if (gainPct > 0.01) {
      entries.push({
        entry_key: `${card.storycard_id}_base`,
        storycard_id: card.storycard_id,
        name: card.name,
        rarity: card.rarity,
        image_url: card.image_url,
        is_luck_card: true,
        luck_bonus: profile.luckUp,
        luck_option_pair: null,
        matched_class_bonus: profile.appliedRoles.size > 0,
        has_single_target_debuff: isRawMode ? false : profile.hasSingleTargetDebuff,
        notes: buildCardNotes(profile, spellTargetType, mode),
        all_effects: profile.allEffects,
        active_effects: profile.activeTags,
        gain_percent: gainPct,
      });
    }
    return entries;
  }

  for (const optGroup of optionsList) {
    const profile = buildStoryCardProfile(card, card.effects || [], friendContext, optGroup);
    if (isRawMode ? !profile.hasRawModifierEffect : !profile.hasAnyDamageEffect) continue;

    const evalRes = evaluateSpellCardDamage(unitStats, lines, profile, { mode, preEffects });
    const gainPct = baseScore > 0
      ? Number((((evalRes.totalScore - baseScore) / baseScore) * 100).toFixed(2))
      : 0;

    if (gainPct > 0.01) {
      entries.push({
        entry_key: `${card.storycard_id}_opt_${optGroup.option_index}`,
        storycard_id: card.storycard_id,
        name: card.name,
        rarity: card.rarity,
        image_url: card.image_url,
        is_luck_card: true,
        luck_bonus: profile.luckUp,
        luck_option_pair: profile.luckOptionPair,
        matched_class_bonus: profile.appliedRoles.size > 0,
        has_single_target_debuff: isRawMode ? false : profile.hasSingleTargetDebuff,
        notes: buildCardNotes(profile, spellTargetType, mode),
        all_effects: profile.allEffects,
        active_effects: profile.activeTags,
        gain_percent: gainPct,
      });
    }
  }

  return entries;
}

/**
 * CHIỀU 1: Cho 1 Nhân vật + 1 Spell Card -> Top 30 Story Card & từng cặp Luck Card Option
 */
function rankStoryCardsForSpellCard(friend, lines, allStoryCards, topLimit = 30, spellMeta = {}) {
  const unitStats = friend.stats || {};
  const friendContext = {
    role: friend.role || '',
    name: friend.name || '',
    unit_tags: friend.unit_tags || [],
  };
  const spellTargetType = spellMeta.target_type || '';
  const preEffects = spellMeta.pre_effects || [];

  const baseZero = evaluateSpellCardDamage(unitStats, lines, null, {
    mode: 'ZERO_BUFF',
    preEffects,
  });
  const baseBreak = evaluateSpellCardDamage(unitStats, lines, null, {
    mode: 'FULL_BREAK',
    preEffects,
  });
  const baseRaw = evaluateSpellCardDamage(unitStats, lines, null, {
    mode: 'RAW_DAMAGE',
    preEffects: [],
  });

  const zeroBuffRanking = [];
  const fullBreakRanking = [];
  const rawDamageRanking = [];

  for (const card of allStoryCards) {
    const hasLuckOptions = Array.isArray(card.luck_effect_options) && card.luck_effect_options.length > 0;
    const baseProfile = buildStoryCardProfile(card, card.effects || [], friendContext, null);
    const isLuckCard = hasLuckOptions || baseProfile.hasLuckEffect || baseProfile.luckUp > 0;

    if (isLuckCard) {
      const zeroLuckEntries = expandLuckCardOptionEntries(
        card,
        unitStats,
        lines,
        friendContext,
        baseZero.totalScore,
        'ZERO_BUFF',
        preEffects,
        spellTargetType
      );
      zeroBuffRanking.push(...zeroLuckEntries);

      const breakLuckEntries = expandLuckCardOptionEntries(
        card,
        unitStats,
        lines,
        friendContext,
        baseBreak.totalScore,
        'FULL_BREAK',
        preEffects,
        spellTargetType
      );
      fullBreakRanking.push(...breakLuckEntries);

      const rawLuckEntries = expandLuckCardOptionEntries(
        card,
        unitStats,
        lines,
        friendContext,
        baseRaw.totalScore,
        'RAW_DAMAGE',
        [],
        spellTargetType
      );
      rawDamageRanking.push(...rawLuckEntries);
    } else if (baseProfile.hasAnyDamageEffect || baseProfile.hasRawModifierEffect) {
      const withZero = evaluateSpellCardDamage(unitStats, lines, baseProfile, { mode: 'ZERO_BUFF', preEffects });
      const withBreak = evaluateSpellCardDamage(unitStats, lines, baseProfile, { mode: 'FULL_BREAK', preEffects });
      const withRaw = evaluateSpellCardDamage(unitStats, lines, baseProfile, { mode: 'RAW_DAMAGE', preEffects: [] });

      const gainZeroPct = baseZero.totalScore > 0
        ? Number((((withZero.totalScore - baseZero.totalScore) / baseZero.totalScore) * 100).toFixed(2))
        : 0;
      const gainBreakPct = baseBreak.totalScore > 0
        ? Number((((withBreak.totalScore - baseBreak.totalScore) / baseBreak.totalScore) * 100).toFixed(2))
        : 0;
      const gainRawPct = baseRaw.totalScore > 0
        ? Number((((withRaw.totalScore - baseRaw.totalScore) / baseRaw.totalScore) * 100).toFixed(2))
        : 0;

      const commonObj = {
        entry_key: `${card.storycard_id}_normal`,
        storycard_id: card.storycard_id,
        name: card.name,
        rarity: card.rarity,
        image_url: card.image_url,
        is_luck_card: false,
        luck_bonus: 0,
        luck_option_pair: null,
        matched_class_bonus: baseProfile.appliedRoles.size > 0,
        has_single_target_debuff: baseProfile.hasSingleTargetDebuff,
        notes: buildCardNotes(baseProfile, spellTargetType, 'ZERO_BUFF'),
        all_effects: baseProfile.allEffects,
        active_effects: baseProfile.activeTags,
      };

      if (gainZeroPct > 0.01) {
        zeroBuffRanking.push({ ...commonObj, gain_percent: gainZeroPct });
      }
      if (gainBreakPct > 0.01) {
        fullBreakRanking.push({ ...commonObj, gain_percent: gainBreakPct });
      }
      if (baseProfile.hasRawModifierEffect && gainRawPct > 0.01) {
        rawDamageRanking.push({
          ...commonObj,
          has_single_target_debuff: false,
          notes: [],
          gain_percent: gainRawPct,
        });
      }
    }
  }

  const sortCards = (a, b) => {
    if (b.gain_percent !== a.gain_percent) return b.gain_percent - a.gain_percent;
    if (a.matched_class_bonus !== b.matched_class_bonus) {
      return a.matched_class_bonus ? -1 : 1;
    }
    return (a.luck_option_pair?.option_index || 999) - (b.luck_option_pair?.option_index || 999);
  };

  zeroBuffRanking.sort(sortCards);
  fullBreakRanking.sort(sortCards);
  rawDamageRanking.sort(sortCards);

  const takeBalancedTop = (list, limit) => {
    const combinedTop = list.slice(0, limit);
    const seenKeys = new Set(combinedTop.map((x) => x.entry_key));
    const extraNormals = list.filter((x) => !x.is_luck_card && !seenKeys.has(x.entry_key)).slice(0, limit);
    return [...combinedTop, ...extraNormals];
  };

  return {
    scaling_info: inspectSpellCardScaling(lines),
    spell_target_type: spellTargetType || 'Solo',
    zero_buff: {
      line_contributions: baseZero.lineBreakdown,
      top_cards: takeBalancedTop(zeroBuffRanking, topLimit),
    },
    full_break: {
      line_contributions: baseBreak.lineBreakdown,
      top_cards: takeBalancedTop(fullBreakRanking, topLimit),
    },
    raw_damage: {
      line_contributions: baseRaw.lineBreakdown,
      top_cards: takeBalancedTop(rawDamageRanking, topLimit),
    },
  };
}

/**
 * CHIỀU 2: Cho 1 Story Card -> Tìm các nhân vật hưởng lợi nhất theo từng loại Spell
 */
/**
 * CHIỀU 2: Cho 1 Story Card -> Tìm các nhân vật hưởng lợi nhất theo từng loại Spell
 */
function rankFriendsForStoryCard(card, allFriendsWithSpellCards, options = {}) {
  const {
    spellCategory = 'ALL',
    mode = 'ZERO_BUFF',
    search = '',
    limit = 30,
  } = options;

  const searchLower = String(search || '').trim().toLowerCase();
  const isRawMode = mode === 'RAW_DAMAGE';
  const results = [];

  // Lọc trùng bản gốc vs bản Rebirth: nếu có bản Rebirth thì chỉ giữ bản Rebirth
  const deduplicatedFriendsMap = new Map();
  for (const friend of allFriendsWithSpellCards) {
    const cleanBaseName = String(friend.name || '')
      .replace(/\s*\(Rebirth\)\s*/gi, '')
      .replace(/\s+Rebirth$/gi, '')
      .trim();
    const dedupKey = `${String(friend.universe || '').trim().toLowerCase()}::${cleanBaseName.toLowerCase()}`;
    const isRebirthUnit = Boolean(friend.is_rebirth) || /\(rebirth\)/i.test(friend.name || '');

    const existing = deduplicatedFriendsMap.get(dedupKey);
    if (!existing || (!existing._isRebirth && isRebirthUnit)) {
      deduplicatedFriendsMap.set(dedupKey, {
        ...friend,
        name: cleanBaseName, // Trả về tên sạch không kèm "(Rebirth)"
        _isRebirth: isRebirthUnit,
      });
    }
  }

  for (const friend of deduplicatedFriendsMap.values()) {
    if (searchLower) {
      const fullName = `${friend.universe || ''} ${friend.name || ''}`.toLowerCase();
      if (!fullName.includes(searchLower)) continue;
    }

    const friendContext = {
      role: friend.role || '',
      name: friend.name || '',
      unit_tags: friend.unit_tags || [],
    };

    const baseProfile = buildStoryCardProfile(card, card.effects || [], friendContext, null);
    const hasLuckOptions = Array.isArray(card.luck_effect_options) && card.luck_effect_options.length > 0;
    const hasUsefulEffect = isRawMode
      ? baseProfile.hasRawModifierEffect || hasLuckOptions
      : baseProfile.hasAnyDamageEffect || baseProfile.hasLuckEffect || hasLuckOptions;

    if (!hasUsefulEffect) continue;

    for (const sc of friend.spellcards) {
      const isLastWord = Number(sc.card_index) === 3;
      const targetNorm = String(sc.target_type || '').trim().toLowerCase();
      const isAoe = !isLastWord && (
        targetNorm === 'all'
      );
      const category = isLastWord ? 'LAST_WORD' : (isAoe ? 'AOE_SPELL' : 'ST_SPELL');

      if (spellCategory !== 'ALL' && category !== spellCategory) continue;

      const preEffects = isRawMode ? [] : (sc.pre_effects || []);
      const baseEval = evaluateSpellCardDamage(friend.stats, sc.bullet_lines, null, { mode, preEffects });
      if (baseEval.totalScore <= 0) continue;

      if (hasLuckOptions) {
        const luckEntries = expandLuckCardOptionEntries(
          card,
          friend.stats,
          sc.bullet_lines,
          friendContext,
          baseEval.totalScore,
          mode,
          preEffects,
          sc.target_type
        );

        for (const entry of luckEntries) {
          results.push({
            friend_id: friend.friend_id,
            name: friend.name,
            universe: friend.universe,
            role: friend.role,
            rarity_code: friend.rarity_code,
            is_rebirth: friend.is_rebirth,
            image_url: friend.image_url,
            spellcard_id: sc.spellcard_id,
            card_index: sc.card_index,
            card_title: sc.card_title,
            target_type: sc.target_type,
            spell_category: category,
            is_luck_card: true,
            luck_bonus: entry.luck_bonus,
            luck_option_pair: entry.luck_option_pair,
            matched_class_bonus: entry.matched_class_bonus,
            has_single_target_debuff: entry.has_single_target_debuff,
            notes: entry.notes,
            all_effects: entry.all_effects,
            active_effects: entry.active_effects,
            gain_percent: entry.gain_percent,
          });
        }
      } else {
        const withCard = evaluateSpellCardDamage(friend.stats, sc.bullet_lines, baseProfile, { mode, preEffects });
        const gainPct = Number((((withCard.totalScore - baseEval.totalScore) / baseEval.totalScore) * 100).toFixed(2));
        if (gainPct <= 0.01 && (isRawMode || !baseProfile.hasLuckEffect)) continue;

        results.push({
          friend_id: friend.friend_id,
          name: friend.name,
          universe: friend.universe,
          role: friend.role,
          rarity_code: friend.rarity_code,
          is_rebirth: friend.is_rebirth,
          image_url: friend.image_url,
          spellcard_id: sc.spellcard_id,
          card_index: sc.card_index,
          card_title: sc.card_title,
          target_type: sc.target_type,
          spell_category: category,
          is_luck_card: baseProfile.hasLuckEffect,
          luck_bonus: baseProfile.luckUp,
          luck_option_pair: null,
          matched_class_bonus: baseProfile.appliedRoles.size > 0,
          has_single_target_debuff: isRawMode ? false : baseProfile.hasSingleTargetDebuff,
          notes: buildCardNotes(baseProfile, sc.target_type, mode),
          all_effects: baseProfile.allEffects,
          active_effects: baseProfile.activeTags,
          gain_percent: Math.max(0, gainPct),
        });
      }
    }
  }

  results.sort((a, b) => {
    if (b.gain_percent !== a.gain_percent) return b.gain_percent - a.gain_percent;
    if (a.matched_class_bonus !== b.matched_class_bonus) {
      return a.matched_class_bonus ? -1 : 1;
    }
    return (b.luck_bonus || 0) - (a.luck_bonus || 0);
  });

  // Nếu xem tab ALL: lấy top `limit` riêng cho TỪNG nhóm (LW / AoE / ST) để không bị nhóm này chèn hết slot của nhóm kia
  if (spellCategory === 'ALL') {
    const lwList = results.filter((r) => r.spell_category === 'LAST_WORD').slice(0, limit);
    const aoeList = results.filter((r) => r.spell_category === 'AOE_SPELL').slice(0, limit);
    const stList = results.filter((r) => r.spell_category === 'ST_SPELL').slice(0, limit);
    return [...lwList, ...aoeList, ...stList];
  }

  return results.slice(0, limit);
}

module.exports = {
  normalizeRole,
  evaluateEffectConditionLocks,
  extractStoryCardBonusStats,
  buildStoryCardProfile,
  buildCardNotes,
  inspectSpellCardScaling,
  evaluateSpellCardDamage,
  rankStoryCardsForSpellCard,
  rankFriendsForStoryCard,
};