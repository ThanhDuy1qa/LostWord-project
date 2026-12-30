// src/utils/effectTextParser.js
import { NO_VALUE_CODES, RECURRING_CODES } from '../constants/friendDetailConfig';

const REGEX_CLEAN_BRACKETS = /\[.*?\]/g;
const REGEX_NUMERIC_VAL = /([+-]?\d+(?:\.\d+)?)/;
const REGEX_TURN_MATCH = /\(\s*(\d+)\s*(?:turns?|t|lượt)?\s*\)/i;
const REGEX_STAT_SYNC = /syncs?\s*(?:\+?[\d.]+%?\s*of\s*)?([a-z0-9\s]+?)\s+to\s+([a-z0-9\s]+?)(?:\s*\(|\s*$)/i;

const ALL_BARRIER_TYPES = ['Burn', 'Freeze', 'Paralyze', 'Poison', 'Blind'];

export const computeIsRecurring = (effectCode, duration, isInfinite) => {
  const code = String(effectCode || '').toUpperCase().trim();
  if (!RECURRING_CODES.has(code) || Boolean(isInfinite)) return 0;
  return Number(duration) > 1 ? 1 : 0;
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

const parseValue = (text, effectCode = '') => {
  const upperCode = String(effectCode || '').toUpperCase().trim();
  if (NO_VALUE_CODES.has(upperCode)) return 0;
  if (!text || typeof text !== 'string') return 1;

  const cleanStr = text
    .replace(REGEX_CLEAN_BRACKETS, '')
    .replace(REGEX_TURN_MATCH, '');

  const valMatch = cleanStr.match(REGEX_NUMERIC_VAL);
  if (valMatch) {
    const num = Math.abs(parseFloat(valMatch[1]));
    return isNaN(num) ? 0 : num;
  }
  return 0;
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
  return text
    .toLowerCase()
    .replace(/^on (boost|graze)\s*:\s*/gi, '')
    .replace(/\bsyncs?\b/gi, 'stat sync')
    .replace(REGEX_CLEAN_BRACKETS, ' ')
    .replace(/\(.*?\)/g, ' ')
    .replace(/([a-z])-([a-z])/g, '$1 $2')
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

const parseBarrierList = (text) => {
  if (!text || typeof text !== 'string') return '';
  const normalizedText = text.replace(/\bdark\b/gi, 'Blind');
  const found = ALL_BARRIER_TYPES.filter((b) => new RegExp(`\\b${b}\\b`, 'i').test(normalizedText));
  return found.join(', ');
};

export const inferEffectCode = (rawText, currentCode = '', sortedEffectDict = []) => {
  if (currentCode && String(currentCode).trim() !== '') {
    const exists = sortedEffectDict.some(
      (d) => String(d.effect_code).toUpperCase() === String(currentCode).trim().toUpperCase()
    );
    if (exists) return String(currentCode).trim().toUpperCase();
  }

  const text = String(rawText || '').toLowerCase();
  if (/secret\s*seal|membrane|max\s*barriers.*down|max\s*spirit\s*power.*down/i.test(text)) return 'SECRET_SEAL';
  if (/\[field\]/i.test(text)) return 'FIELD_EFFECT';
  if (/debuffs?.*syncs?|antiphase/i.test(text)) return 'ANTIPHASE';
  if (/syncs?\s*\+?[\d.]+%?/i.test(text)) return 'STAT_SYNC';
  if (/\bresonance\b|per\s+front\s+guard/i.test(text)) return 'RESONANCE';
  if (/\bshowtime\b|per\s+lw\s+live/i.test(text)) return 'SHOWTIME';
  if (/per\s+class\s+in\s+party/i.test(text)) return 'CONCERT';
  if (/\bbuddies\b|\d+(?:\.\d+)?%\s*\+\s*\d+(?:\.\d+)?%\s*per\s+(?:[\w-]+\s+)*yukkuri/i.test(text)) return 'BUDDIES';
  if (/per\s+class\s+in\s+party/i.test(text)) {
  return 'CONCERT';
}
  if (/\bteamwork\b|per\s+(?:[\w-]+\s+)*yukkuri/i.test(text)) return 'TEAMWORK';
  if (/delay\s+spell\s*(?:counter\s*)?cds?|spell\s*cooldown/i.test(text)) return 'SPELL_CD_DELAY';
  if (/\b(solo|all)\s*resist\b/i.test(text)) return 'ALL_RESIST';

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

  if (/\bquick\b/i.test(text)) return 'QUICK';
  if (/\bcharge\b/i.test(text)) return 'CHARGE';

  if (/earth\s*weakness/i.test(text)) return 'WEAKNESS_EARTH';
  if (/fire\s*weakness/i.test(text)) return 'WEAKNESS_FIRE';
  if (/metal\s*weakness/i.test(text)) return 'WEAKNESS_METAL';
  if (/moon\s*weakness/i.test(text)) return 'WEAKNESS_MOON';
  if (/star\s*weakness/i.test(text)) return 'WEAKNESS_STAR';
  if (/sun\s*weakness/i.test(text)) return 'WEAKNESS_SUN';
  if (/water\s*weakness/i.test(text)) return 'WEAKNESS_WATER';
  if (/wood\s*weakness/i.test(text)) return 'WEAKNESS_WOOD';

  const elemDmgMatch = text.match(
    /\b(fire|water|wood|metal|earth|sun|moon|star|no[- ]?element)\s+(?:type\s+)?dmg\b/i
  );
  if (elemDmgMatch) {
    const rawElem = elemDmgMatch[1].toUpperCase();
    return rawElem.startsWith('NO') ? 'NO' : rawElem;
  }

  const bulletDmgMatch = text.match(
    /\b(body|energy|heavy|laser|light|liquid|missile|normal|ofuda|sharp|slash)\s+(?:type\s+)?dmg\b/i
  );
  if (bulletDmgMatch) {
    return bulletDmgMatch[1].toUpperCase();
  }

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
    const isNoValue = NO_VALUE_CODES.has(String(code).toUpperCase());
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
      value: isNoValue ? 0 : (effInput.value ?? effInput.base_value ?? 1),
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
  const direction =
    code === 'ALL_RESIST'
      ? (/\bsolo\s*resist\b/i.test(rawText) ? 'DOWN' : 'UP')
      : parseDirection(rawText);
  const value = parseValue(rawText);
  const duration = parseDuration(rawText);
  const isInfinite = parseIsInfinite(rawText);
  const parsedSync = parseStatSync(rawText);
  const isNoValue = NO_VALUE_CODES.has(code);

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
    value: isNoValue ? 0 : value,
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

export const parseSkillEffectItems = (effInput, sortedEffectDict = []) => {
  if (effInput && typeof effInput === 'object') {
    const matched = matchDictItem(effInput, sortedEffectDict);
    const upperCode = String(matched.effect_code || '').toUpperCase();
    const isField = upperCode === 'FIELD_EFFECT' || upperCode.startsWith('FIELD_');
    const isSecretSeal = upperCode === 'SECRET_SEAL';
    const isSystemMod = upperCode === 'SYSTEM_MODIFIER';
    const isAntiphase = upperCode === 'ANTIPHASE';

    return [{
      ...matched,
      effect_code: isField ? 'FIELD_EFFECT' : matched.effect_code,
      field_stat: isField || isSecretSeal
        ? (effInput.field_stat || 'YANG_ATK')
        : isSystemMod || isAntiphase
        ? (effInput.field_stat || '')
        : '',
      trigger_type: effInput.trigger_type || 'NORMAL',
    }];
  }

  const rawText = String(effInput || '').trim();
  if (!rawText) return [{ ...matchDictItem('', sortedEffectDict), trigger_type: 'NORMAL', base_value: 0 }];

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

    const isSecretSealText =
      fieldMainPart.includes('|') || /secret\s*seal|membrane/i.test(fieldMainPart);

    if (isSecretSealText) {
      const cleanMain = fieldMainPart.replace(/^\[\s*field\s*\]\s*/i, '').trim();
      const segments = cleanMain.split('|').map((s) => s.trim()).filter(Boolean);
      const sealDict = sortedEffectDict.find((d) => String(d.effect_code).toUpperCase() === 'SECRET_SEAL');
      const modDict = sortedEffectDict.find((d) => String(d.effect_code).toUpperCase() === 'SYSTEM_MODIFIER');
      const sealGroup = sealDict?.effect_group || 'FIELD';
      const modGroup = modDict?.effect_group || sealGroup;

      const items = [];

      segments.forEach((seg, segIdx) => {
        const segTarget = parseTarget(seg);
        const segDir = parseDirection(seg);
        const cleanNoBrackets = seg.replace(/\[.*?\]/g, '').trim();
        const numMatch = cleanNoBrackets.match(/([+-]?\d+(?:\.\d+)?)\s*%?/);
        const numVal = numMatch ? Math.abs(parseFloat(numMatch[1])) : 0;

        if (segIdx === 0 && /%/.test(seg)) {
          items.push({
            trigger_type: 'NORMAL',
            effect_code: 'SECRET_SEAL',
            ui_group: sealGroup,
            effect_group: sealGroup,
            direction: segDir,
            base_value: 0,
            value: numVal || 200,
            target: segTarget === 'SELF' ? 'ALLIES' : segTarget,
            duration: fieldDuration,
            is_infinite: 0,
            is_recurring: 0,
            field_stat: detectFieldStat(seg),
            sync_from_stat: '',
            sync_to_stat: '',
            effect_text: cleanNoBrackets,
          });
        } else {
          const statLabel = cleanNoBrackets
            .replace(/([+-]?\d+(?:\.\d+)?)\s*%?\s*(up|down|increase|decrease|reduce|lower|drop)?\s*$/i, '')
            .trim();
          const statCode = statLabel.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'SYSTEM_STAT';

          items.push({
            trigger_type: 'NORMAL',
            effect_code: 'SYSTEM_MODIFIER',
            ui_group: modGroup,
            effect_group: modGroup,
            direction: segDir,
            base_value: 0,
            value: numVal,
            target: segTarget === 'SELF' ? 'ALLIES' : segTarget,
            duration: fieldDuration,
            is_infinite: 0,
            is_recurring: 0,
            field_stat: statCode,
            sync_from_stat: '',
            sync_to_stat: '',
            effect_text: statLabel || cleanNoBrackets,
          });
        }
      });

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

    const alliesSegment = fieldMainPart.match(/allies\s*:\s*\[([^\]]+)\]/i)?.[1] || '';
    const enemiesSegment = fieldMainPart.match(/enemies\s*:\s*\[([^\]]+)\]/i)?.[1] || '';

    const alliesVal = alliesSegment
      ? extractSignedPercent(alliesSegment, 1)
      : extractSignedPercent(fieldMainPart, 1);
    const enemiesVal = enemiesSegment
      ? extractSignedPercent(enemiesSegment, -1)
      : -Math.abs(alliesVal);

    const fieldStat = detectFieldStat(alliesSegment || enemiesSegment || fieldMainPart);
    const fieldDict = sortedEffectDict.find((d) => String(d.effect_code).toUpperCase() === 'FIELD_EFFECT');
    const fieldGroup = fieldDict?.effect_group || 'Field Effect';

    const items = [
      {
        trigger_type: 'NORMAL',
        effect_code: 'FIELD_EFFECT',
        ui_group: fieldGroup,
        effect_group: fieldGroup,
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

  const scalingMatch = rawText.match(
    /^(?:\[\s*([^\]]+)\s*\]\s*)?([a-z0-9\s-]+?)\s+(?:([+-]?\d+(?:\.\d+)?)\s*(%?)\s*\+\s*)?([+-]?\d+(?:\.\d+)?)\s*(%?)\s+(per\s+[^(]+?)(?:\s*\(\s*(\d+)\s*(?:turns?|t|lượt)?\s*\))?$/i
  );
  if (scalingMatch) {
    const rawTarget = scalingMatch[1] || 'Allies';
    const statName = scalingMatch[2].trim();
    const hasBase = scalingMatch[3] !== undefined;
    const baseVal = hasBase ? parseFloat(scalingMatch[3]) : 0;
    const stepVal = parseFloat(scalingMatch[5]) || 0;
    const isPercent = Boolean(scalingMatch[4] || scalingMatch[6]);
    const conditionLabel = scalingMatch[7].trim();
    const durationVal = scalingMatch[8] ? parseInt(scalingMatch[8], 10) : 2;

    const code = inferEffectCode(rawText, '', sortedEffectDict);
    const dictItem = sortedEffectDict.find(
      (d) => String(d.effect_code).toUpperCase() === code
    );
    const group = dictItem?.effect_group || 'Combat Modifier';

    return [
      {
        trigger_type: 'NORMAL',
        effect_code: code,
        ui_group: group,
        effect_group: group,
        direction: 'UP',
        base_value: baseVal,
        value: stepVal,
        target: parseTarget(`[${rawTarget}]`),
        duration: durationVal,
        is_infinite: 0,
        is_recurring: 0,
        field_stat: `${statName}${isPercent ? ' (%)' : ''}`,
        sync_from_stat: '',
        sync_to_stat: '',
        effect_text: conditionLabel,
      },
    ];
  }

  return [{
    ...matchDictItem(rawText, sortedEffectDict),
    trigger_type: 'NORMAL',
    base_value: 0,
  }];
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