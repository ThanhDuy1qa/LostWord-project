// src/utils/friendParsers.js
import { getFriendDisplayUrl } from './imageUtils';
import { SCALING_CODES } from '../constants/friendDetailConfig';
import {
  computeIsRecurring,
  inferEffectCode,
  matchDictItem,
  parseSkillEffectItems,
  parseAbilityItem,
  parsePassiveItem,
} from './effectTextParser';

// Re-export lại để không làm gãy các file đang import từ friendParsers
export {
  inferEffectCode,
  matchDictItem,
  parseSkillEffectItems,
  parseAbilityItem,
  parsePassiveItem,
};

const REGEX_RAW_STATS = /PWR\s+([\d.]+)\s+ACC\s+([\d.]+)%?\s+CRI\s+([\d.]+)%?\s+x(\d+)(?:\s+(\d+))?/i;

export const parseRawStats = (rawStats) => {
  if (!rawStats || typeof rawStats !== 'string') {
    return { power: 0, accuracy: 100, crit_rate: 0, bullet_count: 1, p_cost: 0 };
  }
  const match = rawStats.match(REGEX_RAW_STATS);
  if (!match) {
    return { power: 0, accuracy: 100, crit_rate: 0, bullet_count: 1, p_cost: 0 };
  }
  return {
    power: parseFloat(match[1]) || 0,
    accuracy: parseFloat(match[2]) || 0,
    crit_rate: parseFloat(match[3]) || 0,
    bullet_count: parseInt(match[4], 10) || 1,
    p_cost: match[5] !== undefined ? parseInt(match[5], 10) : 0,
  };
};

export const formatRawStats = (line) => {
  const pwr = line.power ?? 0;
  const acc = line.accuracy ?? 100;
  const cri = line.crit_rate ?? line.crit ?? 0;
  const count = line.bullet_count ?? line.count ?? 1;
  const pCost = line.p_cost ?? 0;

  let result = `PWR ${pwr} ACC ${acc}% CRI ${cri}% x${count}`;
  if (pCost > 0) result += ` ${pCost}`;
  return result;
};

const extractDamageType = (line = {}, sc = {}) => {
  const candidates = [
    line.damage_type,
    line.damageType,
    line.atk_type,
    line.attack_type,
    line.scale_type,
    line.yin_yang,
    sc.damage_type,
    sc.damageType,
    sc.atk_type,
  ];

  for (const val of candidates) {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      const upper = String(val).trim().toUpperCase();
      if (upper.includes('YIN')) return 'YIN';
      if (upper.includes('YANG')) return 'YANG';
    }
  }

  const fallbackText = `${line.type || ''} ${line.raw_stats || ''}`;
  if (/\byin\b/i.test(fallbackText)) return 'YIN';
  return 'YANG';
};

export const FIELD_STAT_OPTIONS = [
  { value: 'YANG_ATK', label: 'Yang ATK' },
  { value: 'YIN_ATK', label: 'Yin ATK' },
  { value: 'YANG_DEF', label: 'Yang DEF' },
  { value: 'YIN_DEF', label: 'Yin DEF' },
  { value: 'CRIT_ATK', label: 'Crit ATK' },
  { value: 'CRIT_DEF', label: 'Crit DEF' },
  { value: 'CRIT_ACC', label: 'Crit Accuracy' },
  { value: 'CRIT_EVA', label: 'Crit Evasion' },
  { value: 'ACC', label: 'Accuracy' },
  { value: 'EVA', label: 'Evasion' },
  { value: 'DMG_DEALT', label: 'DMG Dealt' },
  { value: 'DMG_TAKEN', label: 'DMG Taken' },
  { value: 'FIRE_DMG', label: 'Fire DMG' },
  { value: 'WATER_DMG', label: 'Water DMG' },
  { value: 'WOOD_DMG', label: 'Wood DMG' },
  { value: 'METAL_DMG', label: 'Metal DMG' },
  { value: 'EARTH_DMG', label: 'Earth DMG' },
  { value: 'SUN_DMG', label: 'Sun DMG' },
  { value: 'MOON_DMG', label: 'Moon DMG' },
  { value: 'STAR_DMG', label: 'Star DMG' },
  { value: 'NO_ELEMENT_DMG', label: 'No-Element DMG' },
  { value: 'BULLET_DMG', label: 'Bullet DMG' },
];

export const formatAbilityToApi = (abItem) => {
  const trigger = ['PASSIVE', 'ON_BOOST', 'ON_GRAZE'].includes(abItem.trigger_type)
    ? abItem.trigger_type
    : 'PASSIVE';

  return {
    trigger_type: trigger,
    target: abItem.target || 'SELF',
    effect_code: String(abItem.effect_code || 'DMG_TO_EFFECTIVE').toUpperCase(),
    direction: abItem.direction === 'DOWN' ? 'DOWN' : 'UP',
    value: Number(abItem.value ?? 0),
    duration: trigger === 'PASSIVE' ? 0 : Number(abItem.duration ?? 1),
    barrier_types: abItem.barrier_types || '',
  };
};

export const formatPassiveToApi = (pasItem) => ({
  trigger_type: pasItem.trigger_type || 'PASSIVE',
  target: pasItem.target || 'SELF',
  effect_code: String(pasItem.effect_code || 'DMG_REDUCTION').toUpperCase(),
  direction: pasItem.direction === 'DOWN' ? 'DOWN' : 'UP',
  value: Number(pasItem.value ?? 0),
  duration: Number(pasItem.duration ?? 0),
  chance: Number(pasItem.chance ?? 100),
  condition_text: pasItem.condition_text || '',
  hp_condition: pasItem.hp_condition || '',
});

export const getDefaultCharData = () => {
  const defaultSpellCards = [1, 2, 3].map((idx) => ({
    id: idx,
    card_title: `Spell Card ${idx}`,
    title: `Spell Card ${idx}`,
    name: `Spell Card ${idx}`,
    target_type: 'Solo',
    pre_effects: [],
    post_effects: [],
    bullets: [],
    bullet_lines: [],
  }));

  return {
    friend_id: null,
    base_friend_id: null,
    name_id: '',
    code: '',
    universe: '',
    name: '',
    is_rebirth: false,
    role: '',
    image_url: '',
    stats: { hp: 0, agility: 0, yang_atk: 0, yin_atk: 0, yang_def: 0, yin_def: 0 },
    unit_tags: [],
    switch_effect: '',
    ability: [],
    skills: [
      { skill_name: 'Skill 1', name: 'Skill 1', cooldown: 3, cd: 3, effects: [] },
      { skill_name: 'Skill 2', name: 'Skill 2', cooldown: 3, cd: 3, effects: [] },
      { skill_name: 'Skill 3', name: 'Skill 3', cooldown: 3, cd: 3, effects: [] },
    ],
    passives: [],
    spellcards: defaultSpellCards,
    spellCards: defaultSpellCards,
  };
};

const normalizePropTarget = (raw) => {
  const upper = String(raw || '').trim().toUpperCase();
  if (['SELF', 'ALLIES', 'ENEMIES', 'TARGET'].includes(upper)) return upper;
  if (upper === 'PARTY') return 'ALLIES';
  return 'TARGET';
};

export const formatBulletPropertyPreview = (prop, sortedEffectDict = []) => {
  if (!prop) return '';
  if (typeof prop === 'string') return prop;
  if (prop.property_text && !prop._dirty) return prop.property_text;

  const code = String(prop.property_code || '').toUpperCase();
  const targetLabel =
    prop.target === 'SELF' ? 'Self' :
    prop.target === 'ALLIES' ? 'Allies' :
    prop.target === 'ENEMIES' ? 'Enemies' : 'Target';

  const staticTemplates = {
    SLICE: `[Slice]: ${prop.value ?? 100}% Agility Scale`,
    HARD: `[Hard]: ${prop.value ?? 100}% DEF Scale`,
    REBOUND: `[Rebound]: Consumes ${prop.value ?? 50}% of max HP`,
    ABSORB: `[Absorb]: Recovers ${prop.value ?? 10}% of max HP`,
    ELASTIC: '[Elastic]: Higher CRIT chance scaling with enemy ATK',
    EXPLOSIVE: '[Explosive]: Higher CRIT chance scaling with enemy DEF',
    PRECISE: '[Precise]: Higher CRIT chance scaling with enemy Agility',
    SPECULAR: '[Specular]: Attacks opposite DEF type',
    PIERCING: '[Piercing]: Ignores DEF modifiers',
    SURE_HIT: '[Sure-Hit]: Always hits',
    INCINERATION: '[Incineration]: Breaks Burn',
    DISCHARGE: '[Discharge]: Breaks Paralyze',
    MELTING: '[Melting]: Breaks Freeze',
    TOXIC: '[Toxic]: Breaks Poison',
    FLASH: '[Flash]: Breaks Blind',
    IMPACT: `[${targetLabel}] Impact (1 turn)`,
    DELAY: `[${targetLabel}] Delay (1 turn)`,
  };

  if (staticTemplates[code]) return staticTemplates[code];

  if (code === 'BARRIER_ANOMALY') {
    const subMap = {
      POISON: 'Poisons',
      PARALYZE: 'Paralyzes',
      BURN: 'Burns',
      FREEZE: 'Freezes',
      BLIND: 'Blinds',
    };
    const subLabel = subMap[String(prop.sub_type || 'POISON').toUpperCase()] || 'Poisons';
    const val = Number(prop.value ?? 0.3).toFixed(2);
    const dur = prop.duration ?? 3;
    return `[${targetLabel}] ${subLabel} ${val} Barrier(s) (${dur} turns)`;
  }

  if (code === 'STATUS_BUFF') {
    const dictItem = sortedEffectDict.find(
      (d) => String(d.effect_code).toUpperCase() === String(prop.effect_code || '').toUpperCase()
    );
    const effName = prop.effect_name || dictItem?.effect_name || prop.effect_text || prop.effect_code || '';
    const sign = prop.direction === 'DOWN' ? '-' : '+';
    const val = Number(prop.value ?? 1).toFixed(1);
    const dur = prop.duration ?? 1;
    return `[${targetLabel}] ${effName} ${sign}${val} (${dur} turns)`;
  }

  return prop.property_text || '';
};

export const normalizeBulletPropertyItem = (prop, sortedEffectDict = []) => {
  if (prop && typeof prop === 'object') {
    const code = String(prop.property_code || (prop.effect_code ? 'STATUS_BUFF' : 'SURE_HIT')).toUpperCase();

    if (code === 'STATUS_BUFF') {
      const matchedEff = matchDictItem(prop.effObj || prop, sortedEffectDict);
      const item = {
        property_code: 'STATUS_BUFF',
        target: normalizePropTarget(matchedEff.target),
        effect_code: matchedEff.effect_code,
        effect_name: matchedEff.effect_text,
        sub_type: null,
        direction: matchedEff.direction === 'DOWN' ? 'DOWN' : 'UP',
        value: Number(matchedEff.value ?? 1),
        duration: Number(matchedEff.duration ?? 1),
        effObj: matchedEff,
      };
      return { ...item, property_text: formatBulletPropertyPreview(item, sortedEffectDict) };
    }

    if (code === 'BARRIER_ANOMALY') {
      const item = {
        property_code: 'BARRIER_ANOMALY',
        target: normalizePropTarget(prop.target),
        effect_code: null,
        sub_type: String(prop.sub_type || 'POISON').toUpperCase(),
        direction: null,
        value: Number(prop.value ?? 0.3),
        duration: Number(prop.duration ?? 3),
      };
      return { ...item, property_text: formatBulletPropertyPreview(item, sortedEffectDict) };
    }

    if (code === 'IMPACT' || code === 'DELAY') {
      const item = {
        property_code: code,
        target: normalizePropTarget(prop.target),
        effect_code: null,
        sub_type: null,
        direction: null,
        value: null,
        duration: 1,
      };
      return { ...item, property_text: formatBulletPropertyPreview(item, sortedEffectDict) };
    }

    if (['SLICE', 'HARD', 'REBOUND', 'ABSORB'].includes(code)) {
      const defaultVals = { SLICE: 100, HARD: 100, REBOUND: 50, ABSORB: 10 };
      const item = {
        property_code: code,
        target: null,
        effect_code: null,
        sub_type: null,
        direction: null,
        value: prop.value !== null && prop.value !== undefined ? Number(prop.value) : defaultVals[code],
        duration: null,
      };
      return { ...item, property_text: formatBulletPropertyPreview(item, sortedEffectDict) };
    }

    const item = {
      property_code: code,
      target: null,
      effect_code: null,
      sub_type: null,
      direction: null,
      value: null,
      duration: null,
    };
    return { ...item, property_text: formatBulletPropertyPreview(item, sortedEffectDict) };
  }

  const str = String(prop || '').trim();
  const lower = str.toLowerCase();

  const tagPrefixes = [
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
  for (const [prefix, code] of tagPrefixes) {
    if (lower.startsWith(prefix)) {
      return normalizeBulletPropertyItem({ property_code: code }, sortedEffectDict);
    }
  }

  const scalePrefixes = [
    ['[slice]', 'SLICE', 100],
    ['[hard]', 'HARD', 100],
    ['[rebound]', 'REBOUND', 50],
    ['[absorb]', 'ABSORB', 10],
  ];
  for (const [prefix, code, defVal] of scalePrefixes) {
    if (lower.startsWith(prefix)) {
      const m = str.match(/\d+(?:\.\d+)?/);
      return normalizeBulletPropertyItem({ property_code: code, value: m ? Number(m[0]) : defVal }, sortedEffectDict);
    }
  }

  if (/\b(impact|delay)\b/i.test(lower) && /^\[\s*(target|self|allies|enemies)\s*\]/i.test(str)) {
    const tMatch = str.match(/^\[\s*(target|self|allies|enemies)\s*\]/i);
    const propCode = /\bdelay\b/i.test(lower) ? 'DELAY' : 'IMPACT';
    return normalizeBulletPropertyItem({ property_code: propCode, target: tMatch?.[1] || 'TARGET' }, sortedEffectDict);
  }

  const anomMatch = str.match(
    /^\[\s*(target|self|allies|enemies)\s*\]\s*(poisons?|paralyzes?|burns?|freezes?|blinds?)\s*([\d.]+)\s*barrier\(?s\)?\s*\(\s*(\d+)\s*turns?\s*\)/i
  );
  if (anomMatch) {
    const rawSub = anomMatch[2].toUpperCase();
    const subType = rawSub.startsWith('POISON') ? 'POISON'
      : rawSub.startsWith('PARALYZE') ? 'PARALYZE'
      : rawSub.startsWith('BURN') ? 'BURN'
      : rawSub.startsWith('FREEZE') ? 'FREEZE' : 'BLIND';

    return normalizeBulletPropertyItem({
      property_code: 'BARRIER_ANOMALY',
      target: anomMatch[1],
      sub_type: subType,
      value: Number(anomMatch[3]),
      duration: Number(anomMatch[4]),
    }, sortedEffectDict);
  }

  const matchedEff = matchDictItem(str, sortedEffectDict);
  return normalizeBulletPropertyItem({ property_code: 'STATUS_BUFF', ...matchedEff }, sortedEffectDict);
};

export const mapApiToState = (rawData, sortedEffectDict = []) => {
  if (!rawData) return getDefaultCharData();

  const data = rawData.data || rawData.friend || rawData.character || rawData;
  const name_id = data.name_id || '';
  let code = data.code || data.universe || data.universe_code || '';
  let name = data.name || data.character_name || '';

  if ((!code || !name) && name_id) {
    const parts = name_id.split('_');
    if (parts.length > 1) {
      code = code || parts[0];
      name = name || parts.slice(1).join(' ');
    } else {
      name = name || name_id;
    }
  }

  const stats = {
    hp: data.stats?.hp ?? 0,
    agility: data.stats?.agility ?? 0,
    yang_atk: data.stats?.yang_atk ?? 0,
    yin_atk: data.stats?.yin_atk ?? 0,
    yang_def: data.stats?.yang_def ?? 0,
    yin_def: data.stats?.yin_def ?? 0,
  };

  const unit_tags = Array.isArray(data.unit_tags) ? data.unit_tags : [];
  const mappedAbility = (Array.isArray(data.ability) ? data.ability : []).map((ab) =>
    parseAbilityItem(ab, sortedEffectDict)
  );
  const passives = (Array.isArray(data.passives) ? data.passives : []).map((pas) =>
    parsePassiveItem(pas, sortedEffectDict)
  );

  const rawSkills = Array.isArray(data.skills) ? data.skills : [];
  const skillCount = Math.max(rawSkills.length, 3);

  const skills = Array.from({ length: skillCount }).map((_, idx) => {
    const sk = rawSkills[idx] || {};
    const rawEffects = Array.isArray(sk.effects) ? sk.effects : [];
    const rawCd = sk.cooldown ?? sk.cd ?? 3;

    let cdVal = 3;
    let isXChangeDetected = Boolean(sk.is_x_change || idx >= 3);
    let xChangeFromVal = sk.x_change_from || sk.x_change_friend_id || '';

    if (typeof rawCd === 'number') {
      cdVal = rawCd;
    } else if (typeof rawCd === 'string') {
      const cdMatch = rawCd.match(/\d+/);
      if (cdMatch) cdVal = parseInt(cdMatch[0], 10);
      if (/x-switch|x-change/i.test(rawCd)) isXChangeDetected = true;
    }

    const defaultName = idx === 3 ? 'X-Change Skill' : `Skill ${idx + 1}`;
    const nameVal = sk.skill_name || sk.name || defaultName;

    return {
      skill_name: nameVal,
      name: nameVal,
      cooldown: cdVal,
      cd: cdVal,
      is_x_change: isXChangeDetected,
      x_change_from: xChangeFromVal,
      effects: rawEffects.flatMap((eff) => parseSkillEffectItems(eff, sortedEffectDict)),
    };
  });

  const rawSpellcards = Array.isArray(data.spellcards) || Array.isArray(data.spellCards)
    ? (data.spellcards || data.spellCards)
    : [];

  const spellcardsList = rawSpellcards.map((sc, scIdx) => {
    const pre_effects = (Array.isArray(sc.pre_effects) ? sc.pre_effects : []).map((eff) =>
      matchDictItem(eff, sortedEffectDict)
    );
    const post_effects = (Array.isArray(sc.post_effects) ? sc.post_effects : []).map((eff) =>
      matchDictItem(eff, sortedEffectDict)
    );

    const rawBullets = Array.isArray(sc.bullet_lines) || Array.isArray(sc.bullets)
      ? (sc.bullet_lines || sc.bullets)
      : [];

    const bulletList = rawBullets.map((line, bIdx) => {
      const parsedStats = parseRawStats(line.raw_stats);
      const power = line.power !== undefined ? line.power : parsedStats.power;
      const accuracy = line.accuracy !== undefined ? line.accuracy : parsedStats.accuracy;
      const crit_rate = line.crit_rate !== undefined ? line.crit_rate : (line.crit !== undefined ? line.crit : parsedStats.crit_rate);
      const bullet_count = line.bullet_count !== undefined ? line.bullet_count : (line.count !== undefined ? line.count : parsedStats.bullet_count);
      const p_cost = line.p_cost !== undefined ? line.p_cost : parsedStats.p_cost;

      const rawProps = Array.isArray(line.properties) ? line.properties : [];
      const properties = rawProps.map((p) => normalizeBulletPropertyItem(p, sortedEffectDict));

      const elementVal = line.element || line.element_code || line.element_type || 'NO_ELEMENT';
      const bulletTypeVal = line.bullet_type || line.bullet_type_code || line.bullet_type_name || line.type || 'NORMAL';

      return {
        id: line.id || bIdx,
        raw_stats: line.raw_stats || formatRawStats({ power, accuracy, crit_rate, bullet_count, p_cost }),
        damage_type: extractDamageType(line, sc),
        power,
        accuracy,
        crit_rate,
        crit: crit_rate,
        bullet_count,
        count: bullet_count,
        p_cost,
        element: elementVal,
        bullet_type: bulletTypeVal,
        type: bulletTypeVal,
        properties,
        killers: Array.isArray(line.killers) ? line.killers : [],
      };
    });
    const cardTitle = sc.card_title || sc.title || sc.name || `Spell Card ${scIdx + 1}`;

    return {
      id: sc.id || scIdx,
      card_title: cardTitle,
      title: cardTitle,
      name: cardTitle,
      target_type: sc.target_type || 'Solo',
      pre_effects,
      post_effects,
      bullet_lines: bulletList,
      bullets: bulletList,
    };
  });

  const normalizedImg = getFriendDisplayUrl(data.image_url, code, name);

  return {
    friend_id: data.friend_id || data.id || null,
    base_friend_id: data.base_friend_id || null,
    name_id,
    code,
    universe: code,
    name,
    is_rebirth: Boolean(data.is_rebirth || /\(Rebirth\)/i.test(name)),
    role: data.role || '',
    rarity_code: data.rarity_code || 'GENERAL',
    image_url: normalizedImg,
    stats,
    unit_tags,
    switch_effect: data.switch_effect || '',
    ability: mappedAbility,
    skills,
    passives,
    spellcards: spellcardsList,
    spellCards: spellcardsList,
  };
};

export const mapStateToApi = (charData, sortedEffectDict = []) => {
  const code = charData.code || charData.universe || '';
  const name = charData.name || '';
  const name_id = charData.name_id || (code && name ? `${code}_${name.replace(/\s+/g, '_')}` : '');
  const spellCardsList = charData.spellCards || charData.spellcards || [];

  const formatEffectObj = (eff) => {
    const matched = matchDictItem(eff, sortedEffectDict);
    const effCode = matched.effect_code;
    const isField = effCode === 'FIELD_EFFECT';
    const isSecretSeal = effCode === 'SECRET_SEAL';
    const isSystemMod = effCode === 'SYSTEM_MODIFIER';
    const isAntiphase = effCode === 'ANTIPHASE';
    const isScaling = SCALING_CODES.has(effCode);
    const finalDuration = matched.is_infinite ? 0 : (matched.duration ?? 1);

    return {
      trigger_type: eff.trigger_type || 'NORMAL',
      effect_code: effCode,
      ui_group: matched.ui_group || '',
      direction: matched.direction || 'UP',
      base_value: matched.base_value ?? 0,
      value: matched.value ?? 1,
      target: isField ? 'FIELD' : matched.target || 'SELF',
      duration: finalDuration,
      is_infinite: matched.is_infinite ? 1 : 0,
      is_recurring: computeIsRecurring(effCode, finalDuration, matched.is_infinite),
      field_stat:
        isField || isSecretSeal
          ? eff.field_stat || 'YANG_ATK'
          : isSystemMod || isAntiphase || isScaling
          ? eff.field_stat || ''
          : '',
      sync_from_stat: matched.sync_from_stat || '',
      sync_to_stat: matched.sync_to_stat || '',
      effect_text: matched.effect_text || '',
    };
  };

  return {
    friend_id: charData.friend_id || null,
    base_friend_id: charData.base_friend_id || null,
    name_id,
    code,
    universe: code,
    name,
    is_rebirth: charData.is_rebirth ? 1 : 0,
    role: charData.role || '',
    rarity_code: charData.rarity_code || 'GENERAL',
    image_url: charData.image_url || '',
    stats: charData.stats,
    unit_tags: charData.unit_tags || [],
    switch_effect: charData.switch_effect || '',
    ability: (charData.ability || []).map(formatAbilityToApi),
    skills: (charData.skills || []).map((sk) => ({
      skill_name: sk.skill_name || sk.name || '',
      cooldown: Number(sk.cooldown ?? sk.cd ?? 0),
      is_x_change: Boolean(sk.is_x_change),
      x_change_from: sk.is_x_change ? (sk.x_change_from || '') : null,
      effects: (sk.effects || []).map(formatEffectObj),
    })),
    passives: (charData.passives || []).map(formatPassiveToApi),
    spellcards: spellCardsList.map((sc) => {
      const bulletsList = sc.bullets || sc.bullet_lines || [];
      return {
        card_title: sc.card_title || sc.title || sc.name || '',
        target_type: sc.target_type || 'Solo',
        pre_effects: (sc.pre_effects || []).map(formatEffectObj),
        post_effects: (sc.post_effects || []).map(formatEffectObj),
        bullet_lines: bulletsList.map((line) => ({
          pwr: Number(line.power ?? line.pwr ?? 0),
          acc: Number(line.accuracy ?? line.acc ?? 100),
          cri: Number(line.crit_rate ?? line.crit ?? line.cri ?? 0),
          bullet_count: Number(line.bullet_count ?? line.count ?? 1),
          boost_cost: Number(line.p_cost ?? line.boost_cost ?? 0),
          damage_type: extractDamageType(line, sc),
          element: line.element || '',
          bullet_type: line.bullet_type || '',
          properties: (line.properties || []).map((p) => {
            if (typeof p === 'string') return p;
            const norm = normalizeBulletPropertyItem(p, sortedEffectDict);
            const { effObj, _dirty, ...cleanProp } = norm;
            return cleanProp;
          }),
          killers: Array.isArray(line.killers) ? line.killers : [],
        })),
      };
    }),
  };
};

// =========================================================================
// CÁC HÀM TIỆN ÍCH TRA CỨU & CHUẨN HÓA NHÂN VẬT DÙNG CHUNG
// =========================================================================

export const resolveFriendMeta = (friend) => {
  if (!friend) return null;
  const id = friend.friend_id ?? friend.id ?? null;
  const name = friend.name || friend.character_name || '';
  const universe = friend.universe || friend.code || '';
  const avatarUrl =
    friend.avatar_url || getFriendDisplayUrl(friend.image_url, universe, name);

  return {
    id,
    friend_id: id,
    name_id: friend.name_id || (universe && name ? `${universe}_${name.replace(/\s+/g, '_')}` : ''),
    name,
    universe,
    role: friend.role || '',
    rarity_code: friend.rarity_code || '',
    avatarUrl,
    raw: friend,
  };
};

export const findFriendByKey = (friendList = [], keyValue, keyType = 'auto') => {
  if (keyValue === undefined || keyValue === null || keyValue === '' || !Array.isArray(friendList)) {
    return null;
  }
  const target = String(keyValue).trim().toLowerCase();

  const found = friendList.find((f) => {
    const fId = String(f.friend_id ?? f.id ?? '').toLowerCase();
    const fNameId = String(f.name_id ?? '').toLowerCase();
    const fName = String(f.name ?? f.character_name ?? '').trim().toLowerCase();
    const fUniverseAndName = f.universe && fName ? `${String(f.universe).toLowerCase()} ${fName}` : '';

    if (keyType === 'id') return fId === target;
    if (keyType === 'name') return fName === target || fUniverseAndName === target;
    return fId === target || fNameId === target || fName === target || fUniverseAndName === target;
  });

  return found ? resolveFriendMeta(found) : null;
};

export const filterFriendsByQuery = (friendList = [], query = '', limit = 25) => {
  if (!Array.isArray(friendList)) return [];
  const term = String(query || '').trim().toLowerCase();
  if (!term) return friendList.slice(0, limit);

  const words = term.split(/\s+/).filter(Boolean);
  const results = [];

  for (let i = 0; i < friendList.length; i++) {
    const f = friendList[i];
    const name = (f.name || f.character_name || '').toLowerCase();
    const universe = (f.universe || f.code || '').toLowerCase();
    const combined = `${name} ${universe}`;

    if (words.every((w) => combined.includes(w))) {
      results.push(f);
      if (results.length >= limit) break;
    }
  }
  return results;
};