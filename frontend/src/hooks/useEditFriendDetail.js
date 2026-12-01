import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import axios from 'axios';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { API_BASE_URL } from '../config/api';

const REGEX_RAW_STATS = /PWR\s+([\d.]+)\s+ACC\s+([\d.]+)%?\s+CRI\s+([\d.]+)%?\s+x(\d+)(?:\s+(\d+))?/i;
const REGEX_CLEAN_BRACKETS = /\[.*?\]/g;
const REGEX_NUMERIC_VAL = /([+-]?\d+(?:\.\d+)?)/;
const REGEX_TURN_MATCH = /\(\s*(\d+)\s*(?:turns?|t|lượt)?\s*\)/i;
const REGEX_STAT_SYNC = /syncs?\s*(?:\+?[\d.]+%?\s*of\s*)?([a-z0-9\s]+?)\s+to\s+([a-z0-9\s]+?)(?:\s*\(|\s*$)/i;

const ALL_BARRIER_TYPES = ['Burn', 'Freeze', 'Paralyze', 'Poison', 'Blind'];

const RECURRING_CODES = new Set([
  'BARRIER_ADD',
  'HP_RECOVERY',
  'SPIRIT_POWER_UP',
  'UNBIND',
]);

const computeIsRecurring = (effectCode, duration, isInfinite) => {
  const code = String(effectCode || '').toUpperCase().trim();
  if (!RECURRING_CODES.has(code) || Boolean(isInfinite)) return 0;
  return Number(duration) > 1 ? 1 : 0;
};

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

const parseTarget = (text) => {
  if (!text || typeof text !== 'string') return 'SELF';
  const lower = text.toLowerCase();
  if (/\[\s*(self|own)\s*\]/i.test(lower) || /\b(self|own)\b/i.test(lower)) return 'SELF';
  if (/\[\s*(allies|party|own\/allies|allies\/own)\s*\]/i.test(lower) || /\b(allies|party)\b/i.test(lower)) return 'ALLIES';
  if (/\[\s*(enemies|enemy)\s*\]/i.test(lower) || /\b(enemies|enemy)\b/i.test(lower)) return 'ENEMIES';
  if (/\[\s*(target|single)\s*\]/i.test(lower)) return 'TARGET';
  if (/\[\s*field\s*\]/i.test(lower)) return 'FIELD';
  return 'SELF';
};

const parseValue = (text) => {
  if (!text || typeof text !== 'string') return 1;
  const cleanStr = text.replace(REGEX_CLEAN_BRACKETS, '');
  const valMatch = cleanStr.match(REGEX_NUMERIC_VAL);
  if (valMatch) {
    const num = Math.abs(parseFloat(valMatch[1]));
    return isNaN(num) ? 1 : num;
  }
  return 1;
};

const parseIsInfinite = (text) => {
  if (!text || typeof text !== 'string') return false;
  const lower = text.toLowerCase();
  return lower.includes('infinite') || lower.includes('permanent');
};

const parseDuration = (text) => {
  if (!text || typeof text !== 'string') return 0;
  if (parseIsInfinite(text)) return 0;
  const turnMatch = text.match(REGEX_TURN_MATCH);
  return turnMatch ? parseInt(turnMatch[1], 10) : 0;
};

const parseDirection = (text) => {
  if (!text || typeof text !== 'string') return 'UP';
  const lower = text.toLowerCase();
  if (/down|decrease|lower|drop|reduce|giảm|-/i.test(lower)) return 'DOWN';
  return 'UP';
};

const normalizeEffectText = (text) => {
  if (!text) return '';
  return text.toLowerCase()
    .replace(/^on (boost|graze)\s*:\s*/gi, '')
    .replace(/\bsyncs?\b/gi, 'stat sync')
    .replace(REGEX_CLEAN_BRACKETS, ' ')
    .replace(/\(.*?\)/g, ' ')
    .replace(/\+/g, ' up ')
    .replace(/-/g, ' down ')
    .replace(/[\d.%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const checkDictMatch = (cleanText, item) => {
  const dictName = (item.effect_name || item.name || '').toLowerCase().trim();
  const dictCode = (item.effect_code || '').toLowerCase().trim();

  if (!dictName && !dictCode) return false;
  const rawText = cleanText.toLowerCase();

  if (dictCode && rawText.includes(dictCode)) return true;

  const normInput = normalizeEffectText(cleanText);
  const dictVariants = dictName.split('/').map((v) => v.trim());

  for (const variant of dictVariants) {
    const normVariant = normalizeEffectText(variant);
    if (normVariant && normInput.includes(normVariant)) return true;
    const keywords = normVariant.split(' ').filter((w) => w.length > 0);
    if (keywords.length > 0 && keywords.every((kw) => normInput.includes(kw))) return true;
  }

  return false;
};

const parseStatSync = (text) => {
  if (!text || typeof text !== 'string') return { from_stat: '', to_stat: '' };
  const match = text.match(REGEX_STAT_SYNC);
  return match ? { from_stat: match[1].trim(), to_stat: match[2].trim() } : { from_stat: '', to_stat: '' };
};

export const inferEffectCode = (rawText, currentCode = '', sortedEffectDict = []) => {
  if (currentCode && String(currentCode).trim() !== '') {
    const exists = sortedEffectDict.some(
      (d) => String(d.effect_code).toUpperCase() === String(currentCode).trim().toUpperCase()
    );
    if (exists) return String(currentCode).trim().toUpperCase();
  }

  const text = String(rawText || '').toLowerCase();
  if (/\[field\]/i.test(text)) return 'FIELD_EFFECT';
  if (/debuffs?.*syncs?|antiphase/i.test(text)) return 'ANTIPHASE';
  if (/syncs?\s*\+?[\d.]+%?/i.test(text)) return 'STAT_SYNC';
  if (/\bbuddies\b/i.test(text)) return 'BUDDIES';
  if (/\bresonance\b/i.test(text)) return 'RESONANCE';
  if (/\bshowtime\b/i.test(text)) return 'SHOWTIME';
  if (/\bteamwork\b/i.test(text)) return 'TEAMWORK';

  if (/reduces?\s+[\d.]+%.*dmg|dmg\s*reduction|incoming\s*dmg\s*reduction|dmg\s*taken/i.test(text)) return 'DMG_REDUCTION';
  if (/reduces?\s+skill\s*cds?|skill\s*cd\s*reduction|cooldown\s*reduction/i.test(text)) return 'SKILL_CD_REDUCTION';
  if (/stage\s*exp/i.test(text)) return 'STAGE_EXP_UP';
  if (/friendship/i.test(text)) return 'FRIENDSHIP_UP';
  if (/restore.*hp|heal.*hp|restores.*hp|hp recovery|hồi hp/i.test(text)) return 'HP_RECOVERY';
  if (/cleanse.*(?:barrier|anomal)|barrier\s*status\s*heal/i.test(text)) return 'BARRIER_STATUS_HEAL';
  if (/unbind|remove.*bind|removes?.*debuff|clears?.*(?:bind|debuff)|xóa debuff/i.test(text)) return 'UNBIND';
  if (/dmg from unfavourable/i.test(text)) return 'DMG_FROM_UNFAVOURABLE';
  if (/dmg from favourable/i.test(text)) return 'DMG_FROM_FAVOURABLE';
  if (/dmg to resisted/i.test(text)) return 'DMG_TO_RESISTED';
  if (/dmg to effective/i.test(text)) return 'DMG_TO_EFFECTIVE';
  if (/resisted|resistence|resist/i.test(text)) return 'DMG_RES';
  if (/effective/i.test(text)) return 'DMG_EFFECTIVE';
  if (/spirit power rate|power scale/i.test(text)) return 'SPIRIT_POWER_RATE_UP';
  if (/spirit power|p up|sp up|p recovery/i.test(text)) return 'SPIRIT_POWER_UP';
  if (/barrier add|adds?\s+[\d.]+\s*barrier/i.test(text)) return 'BARRIER_ADD';
  if (/barrier recovery/i.test(text)) return 'BARRIER_RECOVERY';
  if (/barrier status heal/i.test(text)) return 'BARRIER_STATUS_HEAL';

  if (/crit atk ii/i.test(text)) return 'CRIT_ATK_II';
  if (/crit atk/i.test(text)) return 'CRIT_ATK';
  if (/crit def ii/i.test(text)) return 'CRIT_DEF_II';
  if (/crit def/i.test(text)) return 'CRIT_DEF';
  if (/crit accuracy ii|crit acc ii/i.test(text)) return 'CRIT_ACC_II';
  if (/crit accuracy|crit acc/i.test(text)) return 'CRIT_ACC';

  if (/yin atk ii/i.test(text)) return 'YIN_ATK_II';
  if (/yin atk|ying atk/i.test(text)) return 'YING_ATK';
  if (/yin def ii/i.test(text)) return 'YIN_DEF_II';
  if (/yin def|ying def/i.test(text)) return 'YING_DEF';
  if (/yang atk ii/i.test(text)) return 'YANG_ATK_II';
  if (/yang atk/i.test(text)) return 'YANG_ATK';
  if (/yang def ii/i.test(text)) return 'YANG_DEF_II';
  if (/yang def/i.test(text)) return 'YANG_DEF';
  if (/agility ii|agi ii/i.test(text)) return 'AGI_II';
  if (/agility|agi/i.test(text)) return 'AGI';
  if (/accuracy ii|acc ii/i.test(text)) return 'ACC_II';
  if (/accuracy|acc/i.test(text)) return 'ACC';
  if (/crit evasion ii|crit eva ii/i.test(text)) return 'CRIT_EVA_II';
  if (/crit evasion|crit eva/i.test(text)) return 'CRIT_EVA';
  if (/evasion ii|eva ii/i.test(text)) return 'EVA_II';
  if (/evasion|eva/i.test(text)) return 'EVA';
  if (/focus/i.test(text)) return 'FOCUS';

  if (/burn/i.test(text)) return 'ANOMALY_BURN';
  if (/freeze/i.test(text)) return 'ANOMALY_FREEZE';
  if (/paralyze/i.test(text)) return 'ANOMALY_PARALYZE';
  if (/poison/i.test(text)) return 'ANOMALY_POISON';
  if (/blind|dark/i.test(text)) return 'ANOMALY_BLIND';

  const dictItem = sortedEffectDict.find((d) => checkDictMatch(text, d));
  if (dictItem?.effect_code) return String(dictItem.effect_code).toUpperCase();

  return 'DMG_UP';
};

export const matchDictItem = (effInput, sortedEffectDict = []) => {
  const baseDefault = {
    trigger_type: 'NORMAL',
    effect_code: 'DMG_UP',
    ui_group: 'Combat Modifier',
    effect_group: 'Combat Modifier',
    direction: 'UP',
    base_value: 0,
    value: 1,
    target: 'SELF',
    duration: 1,
    is_infinite: 0,
    is_recurring: 0,
    field_stat: '',
    sync_from_stat: '',
    sync_to_stat: '',
    effect_text: '',
  };

  if (!effInput) return baseDefault;

  if (typeof effInput === 'object' && effInput !== null) {
    const rawText = effInput.effect_text || effInput.extra_text || effInput.effect_name || '';
    const code = inferEffectCode(rawText, effInput.effect_code, sortedEffectDict);
    const dictItem = sortedEffectDict.find(
      (d) => String(d.effect_code).toUpperCase() === String(code).toUpperCase()
    );
    const group =
      effInput.ui_group || effInput.effect_group || dictItem?.effect_group || dictItem?.ui_group || 'Status Buff';
    const finalDuration = effInput.duration ?? 1;
    const finalInfinite = effInput.is_infinite ? 1 : 0;

    return {
      ...effInput,
      trigger_type: effInput.trigger_type || 'NORMAL',
      effect_code: code,
      ui_group: group,
      effect_group: group,
      target: effInput.target || 'SELF',
      direction: effInput.direction || 'UP',
      base_value: effInput.base_value ?? 0,
      value: effInput.value ?? effInput.base_value ?? 1,
      duration: finalDuration,
      is_infinite: finalInfinite,
      is_recurring: computeIsRecurring(code, finalDuration, finalInfinite),
      field_stat: effInput.field_stat || '',
      sync_from_stat: effInput.sync_from_stat || effInput.from_stat || '',
      sync_to_stat: effInput.sync_to_stat || effInput.to_stat || '',
      effect_text: rawText || dictItem?.effect_name || '',
    };
  }

  const rawText = String(effInput).trim();
  if (!rawText) return baseDefault;

  const code = inferEffectCode(rawText, '', sortedEffectDict);
  const target = parseTarget(rawText);
  const direction = parseDirection(rawText);
  const value = parseValue(rawText);
  const duration = parseDuration(rawText);
  const isInfinite = parseIsInfinite(rawText);
  const parsedSync = parseStatSync(rawText);

  const dictItem = sortedEffectDict.find(
    (d) => String(d.effect_code).toUpperCase() === String(code).toUpperCase()
  );

  return {
    trigger_type: 'NORMAL',
    effect_code: code,
    ui_group: dictItem?.effect_group || 'Status Buff',
    effect_group: dictItem?.effect_group || 'Status Buff',
    direction,
    base_value: 0,
    value,
    target,
    duration,
    is_infinite: isInfinite ? 1 : 0,
    is_recurring: computeIsRecurring(code, duration, isInfinite),
    field_stat: '',
    sync_from_stat: parsedSync.from_stat || '',
    sync_to_stat: parsedSync.to_stat || '',
    effect_text: rawText,
  };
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

const detectFieldStat = (text) => {
  const s = String(text || '').toLowerCase();
  if (/yang atk/i.test(s)) return 'YANG_ATK';
  if (/yin atk/i.test(s)) return 'YIN_ATK';
  if (/yang def/i.test(s)) return 'YANG_DEF';
  if (/yin def/i.test(s)) return 'YIN_DEF';
  if (/crit atk/i.test(s)) return 'CRIT_ATK';
  if (/crit def/i.test(s)) return 'CRIT_DEF';
  if (/crit acc/i.test(s)) return 'CRIT_ACC';
  if (/crit eva/i.test(s)) return 'CRIT_EVA';
  if (/accuracy|\bacc\b/i.test(s)) return 'ACC';
  if (/evasion|\beva\b/i.test(s)) return 'EVA';
  if (/dmg taken|damage taken/i.test(s)) return 'DMG_TAKEN';
  if (/fire/i.test(s)) return 'FIRE_DMG';
  if (/water/i.test(s)) return 'WATER_DMG';
  if (/wood/i.test(s)) return 'WOOD_DMG';
  if (/metal/i.test(s)) return 'METAL_DMG';
  if (/earth/i.test(s)) return 'EARTH_DMG';
  if (/sun/i.test(s)) return 'SUN_DMG';
  if (/moon/i.test(s)) return 'MOON_DMG';
  if (/star/i.test(s)) return 'STAR_DMG';
  if (/no[- ]?element/i.test(s)) return 'NO_ELEMENT_DMG';
  if (/bullet|laser|normal|slash|heavy|energy|missile|body|liquid|light|sharp/i.test(s)) return 'BULLET_DMG';
  return 'DMG_DEALT';
};

const extractSignedPercent = (segment, defaultSign = 1) => {
  if (!segment) return 0;
  const numMatch = segment.match(/([+-]?\d+(?:\.\d+)?)\s*%/);
  if (!numMatch) return 0;
  const rawNum = parseFloat(numMatch[1]);
  if (numMatch[1].startsWith('-')) return -Math.abs(rawNum);
  if (numMatch[1].startsWith('+')) return Math.abs(rawNum);
  if (/\b(down|decrease|reduce|lower|drop)\b/i.test(segment)) return -Math.abs(rawNum);
  if (/\b(up|increase|boost|raise)\b/i.test(segment)) return Math.abs(rawNum);
  return defaultSign * Math.abs(rawNum);
};

export const parseSkillEffectItems = (effInput, sortedEffectDict = []) => {
  if (effInput && typeof effInput === 'object') {
    const matched = matchDictItem(effInput, sortedEffectDict);
    const upperCode = String(matched.effect_code || '').toUpperCase();
    const isField = upperCode.startsWith('FIELD');
    const isAntiphase = upperCode === 'ANTIPHASE';

    return [{
      ...matched,
      effect_code: isField ? 'FIELD_EFFECT' : matched.effect_code,
      field_stat: isField
        ? (effInput.field_stat || 'YANG_ATK')
        : isAntiphase
        ? (effInput.field_stat || 'Yang ATK')
        : '',
      trigger_type: effInput.trigger_type || 'NORMAL',
    }];
  }

  const rawText = String(effInput || '').trim();
  if (!rawText) return [{ ...matchDictItem('', sortedEffectDict), trigger_type: 'NORMAL', base_value: 0 }];

  // 1. Parser riêng cho [Field] + Break
  if (/^\[\s*field\s*\]/i.test(rawText)) {
    const outerTurnMatch = rawText.match(/\(\s*(\d+)\s*(?:turns?|t|lượt)?\s*\)\s*$/i);
    const fieldDuration = outerTurnMatch ? parseInt(outerTurnMatch[1], 10) : 3;
    const withoutOuterTurn = outerTurnMatch
      ? rawText.slice(0, outerTurnMatch.index).trim()
      : rawText;

    const breakSplitIdx = withoutOuterTurn.search(/\b(?:on\s+)?break\s*:/i);
    const fieldMainPart = breakSplitIdx !== -1
      ? withoutOuterTurn.slice(0, breakSplitIdx).trim()
      : withoutOuterTurn;
    const breakRawPart = breakSplitIdx !== -1
      ? withoutOuterTurn.slice(breakSplitIdx).replace(/^(?:on\s+)?break\s*:\s*/i, '').trim()
      : '';

    const alliesSegment = fieldMainPart.match(/allies\s*:\s*\[([^\]]+)\]/i)?.[1] || '';
    const enemiesSegment = fieldMainPart.match(/enemies\s*:\s*\[([^\]]+)\]/i)?.[1] || '';

    const alliesVal = alliesSegment
      ? extractSignedPercent(alliesSegment, 1)
      : extractSignedPercent(fieldMainPart, 1);
    const enemiesVal = enemiesSegment
      ? extractSignedPercent(enemiesSegment, -1)
      : -Math.abs(alliesVal);

    const fieldStat = detectFieldStat(alliesSegment || enemiesSegment || fieldMainPart);

    const items = [
      {
        trigger_type: 'NORMAL',
        effect_code: 'FIELD_EFFECT',
        ui_group: 'Field Effect',
        effect_group: 'Field Effect',
        direction: 'UP',
        base_value: enemiesVal,
        value: alliesVal,
        target: 'FIELD',
        duration: fieldDuration,
        is_infinite: 0,
        is_recurring: 0,
        field_stat: fieldStat,
        sync_from_stat: '',
        sync_to_stat: '',
        effect_text: '',
      },
    ];

    if (breakRawPart) {
      const breakChunks = breakRawPart
        .split(/,\s*(?=\[)|;\s*/)
        .map((c) => c.trim())
        .filter(Boolean);

      breakChunks.forEach((chunk) => {
        const breakMatched = matchDictItem(chunk, sortedEffectDict);
        items.push({
          ...breakMatched,
          trigger_type: 'FIELD_BREAK',
          base_value: 0,
        });
      });
    }

    return items;
  }

  // 2. Parser riêng cho Antiphase: "[Enemies] Debuffs 50% of Yang Attack [Allies] Syncs +50% of Yang Attack to Agility ( 3 turns)"
  if (/debuffs?.*syncs?/i.test(rawText)) {
    const normStat = (s = '') => {
      const low = s.trim().toLowerCase();
      if (/yang\s*atk|yang\s*attack/i.test(low)) return 'Yang ATK';
      if (/yin\s*atk|yin\s*attack/i.test(low)) return 'Yin ATK';
      if (/yang\s*def|yang\s*defense/i.test(low)) return 'Yang DEF';
      if (/yin\s*def|yin\s*defense/i.test(low)) return 'Yin DEF';
      if (/agility|\bagi\b/i.test(low)) return 'Agility';
      return s.trim();
    };

    const debuffMatch = rawText.match(
      /debuffs?\s*([+-]?\d+(?:\.\d+)?)%?\s*(?:of\s*)?([a-z\s]+?)(?=\[|syncs?|$)/i
    );
    const syncMatch = rawText.match(
      /syncs?\s*\+?(\d+(?:\.\d+)?)%?\s*(?:of\s*)?([a-z\s]+?)\s+to\s+([a-z\s]+?)(?:\s*\(|\s*$)/i
    );

    return [
      {
        trigger_type: 'NORMAL',
        effect_code: 'ANTIPHASE',
        ui_group: 'Combat Modifier',
        effect_group: 'Combat Modifier',
        direction: 'UP',
        base_value: debuffMatch ? -Math.abs(parseFloat(debuffMatch[1])) : -50,
        value: syncMatch ? parseFloat(syncMatch[1]) : 50,
        target: 'ALLIES',
        duration: parseDuration(rawText) || 3,
        is_infinite: 0,
        is_recurring: 0,
        field_stat: debuffMatch ? normStat(debuffMatch[2]) : 'Yang ATK',
        sync_from_stat: syncMatch ? normStat(syncMatch[2]) : 'Yang ATK',
        sync_to_stat: syncMatch ? normStat(syncMatch[3]) : 'Agility',
        effect_text: rawText,
      },
    ];
  }

  return [{
    ...matchDictItem(rawText, sortedEffectDict),
    trigger_type: 'NORMAL',
    base_value: 0,
  }];
};

// =========================================================================
// PARSER RIÊNG CHO BẢNG ĐỘNG friendability
// =========================================================================
const parseBarrierList = (text) => {
  if (!text || typeof text !== 'string') return '';
  const normalizedText = text.replace(/\bdark\b/gi, 'Blind');
  const found = ALL_BARRIER_TYPES.filter((b) => new RegExp(`\\b${b}\\b`, 'i').test(normalizedText));
  return found.join(', ');
};

export const parseAbilityItem = (abInput, sortedEffectDict = []) => {
  if (abInput && typeof abInput === 'object') {
    const code = String(abInput.effect_code || 'DMG_TO_EFFECTIVE').toUpperCase();
    const dictItem = sortedEffectDict.find((d) => String(d.effect_code).toUpperCase() === code);
    const defaultGroup = code.startsWith('BARRIER_')
      ? 'Passive Barrier'
      : code.startsWith('DMG_TO_') || code.startsWith('DMG_FROM_')
      ? 'Elemental DMG Modifier'
      : 'Status Buff';

    return {
      trigger_type: abInput.trigger_type || 'PASSIVE',
      target: abInput.target || 'SELF',
      effect_code: code,
      ui_group: abInput.ui_group || dictItem?.effect_group || defaultGroup,
      direction: abInput.direction === 'DOWN' ? 'DOWN' : 'UP',
      value: abInput.value !== undefined ? Number(abInput.value) : 0,
      duration: abInput.duration !== undefined ? Number(abInput.duration) : 0,
      barrier_types: parseBarrierList(abInput.barrier_types || ''),
    };
  }

  const raw = String(abInput || '').trim();
  const lower = raw.toLowerCase();

  let trigger_type = 'PASSIVE';
  if (/on boost/i.test(lower)) trigger_type = 'ON_BOOST';
  else if (/on graze/i.test(lower)) trigger_type = 'ON_GRAZE';

  if (/dmg from unfavourable/i.test(lower)) {
    return {
      trigger_type: 'PASSIVE',
      target: 'SELF',
      effect_code: 'DMG_FROM_UNFAVOURABLE',
      ui_group: 'Elemental DMG Modifier',
      direction: parseDirection(raw),
      value: parseValue(raw),
      duration: 0,
      barrier_types: '',
    };
  }
  if (/dmg from favourable/i.test(lower)) {
    return {
      trigger_type: 'PASSIVE',
      target: 'SELF',
      effect_code: 'DMG_FROM_FAVOURABLE',
      ui_group: 'Elemental DMG Modifier',
      direction: parseDirection(raw),
      value: parseValue(raw),
      duration: 0,
      barrier_types: '',
    };
  }
  if (/dmg to effective/i.test(lower)) {
    return {
      trigger_type: 'PASSIVE',
      target: 'SELF',
      effect_code: 'DMG_TO_EFFECTIVE',
      ui_group: 'Elemental DMG Modifier',
      direction: parseDirection(raw),
      value: parseValue(raw),
      duration: 0,
      barrier_types: '',
    };
  }
  if (/dmg to resisted/i.test(lower)) {
    return {
      trigger_type: 'PASSIVE',
      target: 'SELF',
      effect_code: 'DMG_TO_RESISTED',
      ui_group: 'Elemental DMG Modifier',
      direction: parseDirection(raw),
      value: parseValue(raw),
      duration: 0,
      barrier_types: '',
    };
  }

  const barriers = parseBarrierList(raw);
  if (/each layer boosts\s*atk/i.test(lower)) {
    return {
      trigger_type: 'PASSIVE',
      target: 'SELF',
      effect_code: 'BARRIER_BOOST_ATK',
      ui_group: 'Passive Barrier',
      direction: 'UP',
      value: 1,
      duration: 0,
      barrier_types: barriers,
    };
  }
  if (/each layer boosts\s*def/i.test(lower)) {
    return {
      trigger_type: 'PASSIVE',
      target: 'SELF',
      effect_code: 'BARRIER_BOOST_DEF',
      ui_group: 'Passive Barrier',
      direction: 'UP',
      value: 1,
      duration: 0,
      barrier_types: barriers,
    };
  }
  if (/each layer boosts\s*support/i.test(lower)) {
    return {
      trigger_type: 'PASSIVE',
      target: 'SELF',
      effect_code: 'BARRIER_BOOST_SUPPORT',
      ui_group: 'Passive Barrier',
      direction: 'UP',
      value: 1,
      duration: 0,
      barrier_types: barriers,
    };
  }
  if (/converts into.*?hp/i.test(lower)) {
    return {
      trigger_type: 'PASSIVE',
      target: 'SELF',
      effect_code: 'BARRIER_CONVERT_HP',
      ui_group: 'Passive Barrier',
      direction: 'UP',
      value: parseValue(raw),
      duration: 0,
      barrier_types: barriers,
    };
  }
  if (/converts into.*?spirit power/i.test(lower)) {
    return {
      trigger_type: 'PASSIVE',
      target: 'SELF',
      effect_code: 'BARRIER_CONVERT_P',
      ui_group: 'Passive Barrier',
      direction: 'UP',
      value: parseValue(raw),
      duration: 0,
      barrier_types: barriers,
    };
  }
  if (/reflects?/i.test(lower)) {
    return {
      trigger_type: 'PASSIVE',
      target: 'SELF',
      effect_code: 'BARRIER_REFLECT',
      ui_group: 'Passive Barrier',
      direction: 'UP',
      value: 0,
      duration: 0,
      barrier_types: barriers,
    };
  }
  if (/void/i.test(lower)) {
    return {
      trigger_type: 'PASSIVE',
      target: 'SELF',
      effect_code: 'BARRIER_VOID',
      ui_group: 'Passive Barrier',
      direction: 'UP',
      value: 0,
      duration: 0,
      barrier_types: barriers,
    };
  }
  
  const cleanEffectPart = raw.replace(/^on (boost|graze)\s*:\s*/i, '');
  const code = inferEffectCode(cleanEffectPart, '', sortedEffectDict);
  const dictItem = sortedEffectDict.find((d) => String(d.effect_code).toUpperCase() === code);

  return {
    trigger_type,
    target: parseTarget(cleanEffectPart),
    effect_code: code,
    ui_group: dictItem?.effect_group || 'Status Buff',
    direction: parseDirection(cleanEffectPart),
    value: parseValue(cleanEffectPart),
    duration: trigger_type === 'PASSIVE' ? 0 : (parseDuration(cleanEffectPart) || 1),
    barrier_types: '',
  };
};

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

// =========================================================================
// PARSER & FORMATTER CHO BẢNG ĐỘNG friendpassive
// =========================================================================
export const parsePassiveItem = (pasInput, sortedEffectDict = []) => {
  if (pasInput && typeof pasInput === 'object') {
    const rawCode = String(pasInput.effect_code || 'DMG_REDUCTION').toUpperCase();
    const code = rawCode === 'DMG_RES' ? 'DMG_REDUCTION' : rawCode;
    const dictItem = sortedEffectDict.find((d) => String(d.effect_code).toUpperCase() === code);

    return {
      trigger_type: pasInput.trigger_type || 'PASSIVE',
      target: pasInput.target || 'SELF',
      effect_code: code,
      ui_group: pasInput.ui_group || dictItem?.effect_group || 'Combat Modifier',
      direction: pasInput.direction === 'DOWN' ? 'DOWN' : 'UP',
      value: pasInput.value !== undefined ? Number(pasInput.value) : 0,
      duration: pasInput.duration !== undefined ? Number(pasInput.duration) : 0,
      chance: pasInput.chance !== undefined ? Number(pasInput.chance) : 100,
      condition_text: pasInput.condition_text || '',
      hp_condition: pasInput.hp_condition || '',
    };
  }

  let raw = String(pasInput || '').trim();
  if (!raw) {
    return {
      trigger_type: 'WHEN_ATTACKED',
      target: 'SELF',
      effect_code: 'DMG_REDUCTION',
      ui_group: 'Combat Modifier',
      direction: 'DOWN',
      value: 0,
      duration: 0,
      chance: 100,
      condition_text: '',
      hp_condition: '',
    };
  }

  let chance = 100;
  const chanceMatch = raw.match(/\[\s*(\d+(?:\.\d+)?)\s*%\s*chance\s*\]/i);
  if (chanceMatch) {
    chance = parseFloat(chanceMatch[1]) || 100;
    raw = raw.replace(chanceMatch[0], '').trim();
  }

  let trigger_type = 'PASSIVE';
  if (/^when attacked\s*:/i.test(raw)) trigger_type = 'WHEN_ATTACKED';
  else if (/^after being hit\s*:/i.test(raw)) trigger_type = 'AFTER_BEING_HIT';
  else if (/^at turn start\s*:/i.test(raw)) trigger_type = 'TURN_START';
  else if (/^start of wave\s*:/i.test(raw)) trigger_type = 'START_OF_WAVE';

  let body = raw.replace(/^(when attacked|after being hit|at turn start|start of wave)\s*:\s*/i, '').trim();

  let hp_condition = '';
  const hpCondMatch = body.match(
    /(?:\(\s*)?(?:when|if)\s+(?:own\s+|self\s+)?hp\s*(<=|>=|<|>|==|=)\s*(\d+(?:\.\d+)?)\s*%?(?:\s*\))?/i
  );
  if (hpCondMatch) {
    const op = hpCondMatch[1] === '==' ? '=' : hpCondMatch[1];
    hp_condition = `${op} ${hpCondMatch[2]}%`;
    body = body.replace(hpCondMatch[0], ' ').replace(/\s+/g, ' ').trim();
  }

  if (/stage\s*exp/i.test(body)) {
    return {
      trigger_type: 'PASSIVE',
      target: 'SELF',
      effect_code: 'STAGE_EXP_UP',
      ui_group: 'Stage / Misc',
      direction: 'UP',
      value: parseValue(body),
      duration: 0,
      chance,
      condition_text: '',
      hp_condition,
    };
  }
  if (/friendship/i.test(body)) {
    return {
      trigger_type: 'PASSIVE',
      target: 'SELF',
      effect_code: 'FRIENDSHIP_UP',
      ui_group: 'Stage / Misc',
      direction: 'UP',
      value: parseValue(body),
      duration: 0,
      chance,
      condition_text: '',
      hp_condition,
    };
  }

  const dmgReduceMatch = body.match(
    /reduces?\s+([\d.]+)%\s+(?:of\s+)?(?:(?:\[([^\]]+)\]|([a-z0-9\s-]+?))\s+)?dmg(?:\s+from\s+(?:\[([^\]]+)\]|([a-z0-9\s-]+)))?/i
  );
  if (dmgReduceMatch) {
    const val = parseFloat(dmgReduceMatch[1]) || 0;
    const rawCond = (
      dmgReduceMatch[2] ||
      dmgReduceMatch[3] ||
      dmgReduceMatch[4] ||
      dmgReduceMatch[5] ||
      ''
    ).trim();
    const condition_text = /^any$/i.test(rawCond) ? '' : rawCond;
    const dictItem = sortedEffectDict.find((d) => String(d.effect_code).toUpperCase() === 'DMG_REDUCTION');

    return {
      trigger_type: trigger_type === 'PASSIVE' ? 'WHEN_ATTACKED' : trigger_type,
      target: 'SELF',
      effect_code: 'DMG_REDUCTION',
      ui_group: dictItem?.effect_group || 'Combat Modifier',
      direction: 'DOWN',
      value: val,
      duration: parseDuration(body),
      chance,
      condition_text,
      hp_condition,
    };
  }

  const isWaveAnomaly =
    trigger_type === 'START_OF_WAVE' &&
    /(burns?|freezes?|paralyzes?|poisons?|blinds?|darks?)\s+[\d.]+\s*barrier/i.test(body);

  const code = inferEffectCode(body, '', sortedEffectDict);
  const dictItem = sortedEffectDict.find((d) => String(d.effect_code).toUpperCase() === code);
  const direction = isWaveAnomaly || /adds?\s+[\d.]+\s*barrier|removes?\s+[\d.]+\s*bind/i.test(body)
    ? 'UP'
    : parseDirection(body);

  return {
    trigger_type,
    target: isWaveAnomaly ? 'ENEMIES' : parseTarget(body),
    effect_code: code,
    ui_group: dictItem?.effect_group || 'Status Buff',
    direction,
    value: parseValue(body),
    duration: parseDuration(body),
    chance,
    condition_text: '',
    hp_condition,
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
      const properties = rawProps.map((p) =>
        typeof p === 'string' ? p : p.property_text || p.effect_text || ''
      );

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
    image_url: data.image_url || '',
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
    const isField = matched.effect_code === 'FIELD_EFFECT';
    const isAntiphase = matched.effect_code === 'ANTIPHASE';
    const finalDuration = matched.is_infinite ? 0 : (matched.duration ?? 1);

    return {
      trigger_type: eff.trigger_type || 'NORMAL',
      effect_code: matched.effect_code,
      ui_group: matched.ui_group || '',
      direction: matched.direction || 'UP',
      base_value: matched.base_value ?? 0,
      value: matched.value ?? 1,
      target: isField ? 'FIELD' : matched.target || 'SELF',
      duration: finalDuration,
      is_infinite: matched.is_infinite ? 1 : 0,
      is_recurring: computeIsRecurring(matched.effect_code, finalDuration, matched.is_infinite),
      field_stat: isField
        ? eff.field_stat || 'YANG_ATK'
        : isAntiphase
        ? eff.field_stat || 'Yang ATK'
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
          raw_stats: formatRawStats(line),
          damage_type: extractDamageType(line, sc),
          element: line.element || '',
          bullet_type: line.bullet_type || '',
          properties: (line.properties || []).map((p) => {
            if (typeof p === 'string') return p;
            if (p?.effObj) return p.effObj.effect_text || p.effObj.effect_code || '';
            return p?.property_text || p?.effect_text || '';
          }),
          killers: Array.isArray(line.killers) ? line.killers : [],
        })),
      };
    }),
  };
};

const filterNavFriendsList = (list, filterStatus) => {
  if (!Array.isArray(list)) return [];
  if (!filterStatus || filterStatus === 'ALL') return list;

  return list.filter((char) => {
    const missingImg = !char.image_url || char.image_url.trim() === '';
    const missingUniverse = !char.universe || char.universe.trim() === '';
    const missingRole = !char.role || char.role.trim() === '';
    const missingDetails = !char.has_details;
    const incomplete = missingImg || missingUniverse || missingRole || missingDetails;

    if (filterStatus === 'NO_DETAILS') return missingDetails;
    if (filterStatus === 'MISSING_IMAGE') return missingImg;
    if (filterStatus === 'INCOMPLETE') return incomplete;
    return true;
  });
};

export const useEditFriendDetail = (characterIdFromProp = null) => {
  const params = useParams() || {};
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const characterId = characterIdFromProp || params.id || params.name_id || params.characterId || params.friendId;
  const filterParam = searchParams.get('filter') || 'ALL';

  const [charData, setCharData] = useState(getDefaultCharData());
  const [effectDict, setEffectDict] = useState([]);
  const [friendList, setFriendList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [autoNext, setAutoNext] = useState(false);

  const originalCharDataRef = useRef(null);
  const effectDictRef = useRef([]);

  const navFriendList = useMemo(() => {
    return filterNavFriendsList(friendList, filterParam);
  }, [friendList, filterParam]);

  const applyCharacterData = useCallback((data, dictOverride = null) => {
    if (!data) return;
    const dict = dictOverride || effectDictRef.current;
    const mapped = mapApiToState(data, dict);

    setCharData((prev) => ({
      ...mapped,
      image_url: mapped.image_url || prev.image_url || originalCharDataRef.current?.image_url || '',
      friend_id: prev.friend_id || mapped.friend_id,
      base_friend_id: prev.base_friend_id || mapped.base_friend_id,
      is_rebirth: prev.is_rebirth !== undefined ? prev.is_rebirth : mapped.is_rebirth,
    }));
  }, []);

  const loadFriendDetail = useCallback(async (targetId, dict = null, signal = null) => {
    try {
      let charResData = null;
      try {
        const res = await axios.get(`${API_BASE_URL}/friends/${targetId}/details`, { signal });
        charResData = res.data;
      } catch (err1) {
        if (axios.isCancel(err1)) return;
        try {
          const res2 = await axios.get(`${API_BASE_URL}/friends/${targetId}`, { signal });
          charResData = res2.data;
        } catch (err2) {
          if (axios.isCancel(err2)) return;
          console.error('Lỗi khi tải nhân vật từ API:', err2);
        }
      }

      if (charResData) {
        const parsedData = mapApiToState(charResData, dict || effectDictRef.current);
        setCharData(parsedData);
        originalCharDataRef.current = parsedData;
      }
    } catch (err) {
      if (!axios.isCancel(err)) {
        console.error('Lỗi lấy chi tiết nhân vật:', err);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    const fetchData = async () => {
      setLoading(true);
      try {
        const [dictRes, friendsRes] = await Promise.allSettled([
          axios.get(`${API_BASE_URL}/storycards/dictionary/effects`, { signal: controller.signal }),
          axios.get(`${API_BASE_URL}/friends`, { signal: controller.signal }),
        ]);

        let dict = [];
        if (dictRes.status === 'fulfilled' && dictRes.value?.data) {
          dict = [...dictRes.value.data].sort(
            (a, b) => (b.effect_name || '').length - (a.effect_name || '').length
          );
        }

        effectDictRef.current = dict;
        setEffectDict(dict);

        if (friendsRes.status === 'fulfilled' && friendsRes.value?.data) {
          setFriendList(friendsRes.value.data);
        }

        if (characterId) {
          await loadFriendDetail(characterId, dict, controller.signal);
        }
      } catch (err) {
        if (!axios.isCancel(err)) {
          console.error('Lỗi trong quá trình lấy dữ liệu:', err);
          setMessage('Lỗi kết nối khi tải dữ liệu!');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchData();

    return () => {
      controller.abort();
    };
  }, [characterId, loadFriendDetail]);

  const updateCharData = useCallback((field, value) => {
    setCharData((prev) => {
      const updated = { ...prev, [field]: value };
      if (field === 'code') updated.universe = value;
      if (field === 'universe') updated.code = value;
      return updated;
    });
  }, []);

  const getCurrentIndex = useCallback(() => {
    if (!navFriendList.length || !charData) return -1;
    return navFriendList.findIndex(
      (f) =>
        String(f.id) === String(characterId) ||
        String(f.friend_id) === String(characterId) ||
        String(f.friend_id) === String(charData.friend_id) ||
        f.name_id === charData.name_id
    );
  }, [navFriendList, characterId, charData]);

  const goToNextCharacter = useCallback(() => {
    const idx = getCurrentIndex();
    if (idx !== -1 && idx < navFriendList.length - 1) {
      const nextFriend = navFriendList[idx + 1];
      const nextId = nextFriend.id || nextFriend.friend_id || nextFriend.name_id;
      const filterQuery = filterParam && filterParam !== 'ALL' ? `?filter=${filterParam}` : '';
      navigate(`/edit-friend-detail/${nextId}${filterQuery}`);
    }
  }, [getCurrentIndex, navFriendList, filterParam, navigate]);

  const goToPrevCharacter = useCallback(() => {
    const idx = getCurrentIndex();
    if (idx > 0) {
      const prevFriend = navFriendList[idx - 1];
      const prevId = prevFriend.id || prevFriend.friend_id || prevFriend.name_id;
      const filterQuery = filterParam && filterParam !== 'ALL' ? `?filter=${filterParam}` : '';
      navigate(`/edit-friend-detail/${prevId}${filterQuery}`);
    }
  }, [getCurrentIndex, navFriendList, filterParam, navigate]);

  const setFilterMode = useCallback((newFilter) => {
    if (newFilter === 'ALL') {
      searchParams.delete('filter');
    } else {
      searchParams.set('filter', newFilter);
    }
    setSearchParams(searchParams);
  }, [searchParams, setSearchParams]);

  const currentCode = charData.code || charData.universe || '';
  const currentBaseName = (charData.name || '').replace(/\s*\(Rebirth\)/i, '').trim();
  const isCurrentRebirth = Boolean(
    charData.is_rebirth || /\(Rebirth\)/i.test(charData.name || '')
  );

  const normalCounterpart = friendList.find((f) => {
    if (charData.base_friend_id) {
      return String(f.friend_id || f.id) === String(charData.base_friend_id);
    }
    const fCode = f.code || f.universe || '';
    const fName = (f.name || '').replace(/\s*\(Rebirth\)/i, '').trim();
    const fIsRebirth = Boolean(f.is_rebirth || /\(Rebirth\)/i.test(f.name || ''));
    return (fCode === currentCode || fName === currentBaseName) && !fIsRebirth;
  });

  const rebirthCounterpart = friendList.find((f) => {
    if (f.base_friend_id && charData.friend_id) {
      return String(f.base_friend_id) === String(charData.friend_id);
    }
    const fCode = f.code || f.universe || '';
    const fName = (f.name || '').replace(/\s*\(Rebirth\)/i, '').trim();
    const fIsRebirth = Boolean(f.is_rebirth || /\(Rebirth\)/i.test(f.name || ''));
    return (fCode === currentCode || fName === currentBaseName) && fIsRebirth;
  });

  const toggleRebirthMode = async (targetRebirthState) => {
    if (targetRebirthState === isCurrentRebirth) return;

    if (targetRebirthState) {
      if (rebirthCounterpart) {
        const rId = rebirthCounterpart.friend_id || rebirthCounterpart.id;
        await loadFriendDetail(rId, effectDictRef.current);
      } else {
        const cleanName = charData.name ? charData.name.replace(/\s*\(Rebirth\)/i, '').trim() : '';
        setCharData((prev) => ({
          ...prev,
          is_rebirth: true,
          base_friend_id: prev.friend_id || prev.base_friend_id || null,
          image_url: prev.image_url || originalCharDataRef.current?.image_url || '',
          name: `${cleanName} (Rebirth)`,
        }));
      }
    } else {
      if (normalCounterpart) {
        const nId = normalCounterpart.friend_id || normalCounterpart.id;
        await loadFriendDetail(nId, effectDictRef.current);
      } else if (charData.base_friend_id) {
        await loadFriendDetail(charData.base_friend_id, effectDictRef.current);
      } else if (originalCharDataRef.current) {
        setCharData(originalCharDataRef.current);
      } else {
        const cleanName = charData.name ? charData.name.replace(/\s*\(Rebirth\)/i, '').trim() : '';
        setCharData((prev) => ({
          ...prev,
          is_rebirth: false,
          base_friend_id: null,
          name: cleanName,
        }));
      }
    }
  };

  const handleSave = async (options = {}) => {
    let targetId = charData.friend_id || characterId || charData.name_id || charData.code;

    setLoading(true);
    setMessage('');
    try {
      const isRebirthMode = Boolean(charData.is_rebirth || /\(Rebirth\)/i.test(charData.name || ''));
      const existsRebirthInDb = Boolean(rebirthCounterpart);

      if (isRebirthMode && !existsRebirthInDb) {
        const cleanName = charData.name ? charData.name.replace(/\s*\(Rebirth\)/i, '').trim() : '';
        const rebirthFullName = `${cleanName} (Rebirth)`;
        const baseId = charData.base_friend_id || charData.friend_id || characterId;
        const sharedImageUrl = originalCharDataRef.current?.image_url || charData.image_url || '';

        const addRes = await axios.post(`${API_BASE_URL}/friends`, {
          name: rebirthFullName,
          rarity_code: charData.rarity_code || 'GENERAL',
          universe: charData.universe || charData.code || '',
          role: charData.role || 'Attack',
          image_url: sharedImageUrl,
          is_rebirth: 1,
          base_friend_id: baseId,
        });

        if (addRes.data && addRes.data.friend_id) {
          targetId = addRes.data.friend_id;
          setCharData((prev) => ({
            ...prev,
            friend_id: targetId,
            base_friend_id: baseId,
            image_url: sharedImageUrl,
            is_rebirth: true,
            name: rebirthFullName,
          }));
        }
      }

      if (!targetId) {
        setMessage('Không tìm thấy ID / Mã nhân vật để lưu!');
        setLoading(false);
        return;
      }

      const payload = mapStateToApi(charData, effectDictRef.current);
      await axios.put(`${API_BASE_URL}/friends/${targetId}/details`, payload);

      setFriendList((prev) =>
        prev.map((f) =>
          String(f.friend_id || f.id) === String(targetId)
            ? { ...f, has_details: true, name: charData.name, universe: charData.universe }
            : f
        )
      );

      setMessage('✅ Lưu chi tiết nhân vật thành công!');

      if (options.forceGoNext || autoNext) {
        setTimeout(() => goToNextCharacter(), 500);
      }
    } catch (err) {
      console.error('Lỗi khi lưu dữ liệu:', err);
      setMessage('Lỗi khi lưu dữ liệu!');
    } finally {
      setLoading(false);
    }
  };

  return {
    charData,
    setCharData,
    effectDict,
    friendList,
    loading,
    message,
    autoNext,
    setAutoNext,
    filterParam,
    setFilterMode,
    currentIndex: getCurrentIndex(),
    totalFriends: navFriendList.length,
    isCurrentRebirth,
    hasRebirthVersion: Boolean(rebirthCounterpart || isCurrentRebirth),
    toggleRebirthMode,
    goToNextCharacter,
    goToPrevCharacter,
    applyCharacterData,
    loadLocalCharacter: applyCharacterData,
    updateCharData,
    handleSave,
  };
};