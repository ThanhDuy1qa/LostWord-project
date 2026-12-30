// src/utils/iconResolver.js
import { toCloudImageUrl } from './imageUtils';

const EXT_REGEX = /\.(webp|png|jpg|jpeg|gif|svg)(\?.*)?$/i;

export const ensureWebp = (rawPath) => {
  if (!rawPath) return '';
  const trimmed = String(rawPath).trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const withExt = EXT_REGEX.test(trimmed) ? trimmed : `${trimmed}.webp`;
  return toCloudImageUrl(withExt);
};

// Danh sách các nhóm Status / chỉ số cho phép có Permanent (INF)
const PERMANENT_ALLOWED_STAT_REGEX =
  /^(YANG_ATK|YIN_ATK|YANG_DEF|YIN_DEF|AGI|AGILITY|ACC|ACCURACY|EVA|EVASION|CRIT_ATK|CRIT_DEF|CRIT_ACC|CRIT_EVA)(_II|_UP|_DOWN)?$/;

export const canEffectBePermanent = (effectCode = '', group = '') => {
  const code = String(effectCode || '').toUpperCase().trim();
  if (!code) return false;

  const g = String(group || '').toLowerCase();
  // Loại trừ rõ ràng các nhóm không có permanent
  if (
    g.includes('bullet') ||
    g.includes('element') ||
    g.includes('field') ||
    g.includes('seal') ||
    g.includes('sync') ||
    g.includes('scaling')
  ) {
    return false;
  }

  // Cho phép theo mã stat chuẩn (áp dụng cho cả đồng đội và kẻ thù)
  if (PERMANENT_ALLOWED_STAT_REGEX.test(code)) return true;

  // Dự phòng theo tên nhóm hoặc từ khóa stat trong effect_code
  if (g.includes('status') || g.includes('stat')) {
    return /(YANG|YIN|AGI|ACC|EVA|CRIT|DEF|ATK)/.test(code);
  }

  return false;
};

const toPascalStat = (statStr = '', shortAgi = false) => {
  const map = {
    agility: shortAgi ? 'Agi' : 'Agility',
    agi: shortAgi ? 'Agi' : 'Agility',
    'yang atk': 'YangAtk',
    'yang attack': 'YangAtk',
    'yin atk': 'YinAtk',
    'yin attack': 'YinAtk',
    'ying atk': 'YinAtk',
    'ying attack': 'YinAtk',
    'yang def': 'YangDef',
    'yang defense': 'YangDef',
    'yin def': 'YinDef',
    'yin defense': 'YinDef',
    'ying def': 'YinDef',
    'ying defense': 'YinDef',
  };
  const key = String(statStr).trim().toLowerCase().replace(/_/g, ' ');
  return map[key] || String(statStr).replace(/[\s_]+/g, '');
};

const toPascalWord = (code = '') =>
  String(code)
    .toLowerCase()
    .replace(/_dmg$/i, '')
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');

const RECURRING_ICON_MAP = {
  BARRIER_ADD: '/image/effect/RecurringBarrier.webp',
  UNBIND: '/image/effect/RecurringBindClear.webp',
  HP_RECOVERY: '/image/effect/RecurringHeal.webp',
  SPIRIT_POWER_UP: '/image/effect/RecurringSpiritPower.webp',
};

const SYSTEM_STAT_ICON_MAP = {
  MAX_BARRIERS: '/image/effect/BarrierAdd.webp',
  BARRIER: '/image/effect/BarrierAdd.webp',
  MAX_SPIRIT_POWER: '/image/effect/SpiritPowerUp.webp',
  SPIRIT_POWER: '/image/effect/SpiritPowerUp.webp',
  MAX_HP: '/image/effect/HpRecovery.webp',
  HP: '/image/effect/HpRecovery.webp',
};

// Chỉ tự động chuyển sang hậu tố Inf khi effect thuộc nhóm Status được phép Permanent
const applyInfiniteVariant = (iconObj, isInfinite) => {
  if (!isInfinite || !iconObj?.src) return iconObj;
  if (/Inf\.(webp|png)$/i.test(iconObj.src)) return iconObj;

  const infSrc = iconObj.src.replace(/\.(webp|png)$/i, 'Inf.$1');
  return {
    src: infSrc,
    fallback: iconObj.fallback || iconObj.src,
  };
};

export const resolveSystemStatIcon = (eff = {}, dictList = []) => {
  const rawKey = String(eff.field_stat || eff.effect_text || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_');

  for (const [key, iconPath] of Object.entries(SYSTEM_STAT_ICON_MAP)) {
    if (rawKey.includes(key)) {
      return { src: iconPath, fallback: '/image/effect/BarrierAdd.webp' };
    }
  }

  if (Array.isArray(dictList) && dictList.length > 0) {
    const dir = String(eff.direction || 'DOWN').toUpperCase();
    const matched = dictList.find((d) =>
      rawKey.includes(String(d.effect_code || '').toUpperCase())
    );
    if (matched) {
      const url = dir === 'DOWN' ? matched.icon_down_url : matched.icon_up_url;
      if (url) return { src: ensureWebp(url), fallback: '' };
    }
  }

  return { src: '/image/effect/BarrierAdd.webp', fallback: '' };
};

export const resolveEffectIcon = ({
  eff = {},
  dictMatch = null,
  dictList = [],
  context = 'SKILL',
}) => {
  const code = String(eff.effect_code || '').toUpperCase().trim();
  const group = String(eff.ui_group || eff.effect_group || dictMatch?.effect_group || '').trim();
  const dir = String(eff.direction || 'UP').toUpperCase();
  const allowPerm = canEffectBePermanent(code, group);
  const isInfinite = allowPerm && Boolean(eff.is_infinite || Number(eff.duration) === 0);

  if (!code) return { src: '', fallback: '' };

  // 1. STAT_SYNC & ANTIPHASE (không có permanent)
  if (code === 'ANTIPHASE') {
    const debuffPart = toPascalStat(eff.field_stat, true);
    const fromPart = toPascalStat(eff.sync_from_stat, true);
    const toPart = toPascalStat(eff.sync_to_stat, true);
    const defaultReverse = '/image/effect/ReverseYangAtkToAgi.webp';

    if (debuffPart && toPart && debuffPart !== fromPart) {
      return {
        src: `/image/effect/Reverse${debuffPart}To${toPart}.webp`,
        fallback: fromPart ? `/image/effect/Reverse${fromPart}To${toPart}.webp` : defaultReverse,
      };
    }

    if (fromPart && toPart) {
      return {
        src: `/image/effect/Reverse${fromPart}To${toPart}.webp`,
        fallback: defaultReverse,
      };
    }

    return { src: defaultReverse, fallback: defaultReverse };
  }

  const rawText = String(eff.effect_text || eff.description || '');
  const isStatSync =
    code === 'STAT_SYNC' ||
    code === 'SYNC' ||
    code === 'ACCUMULATE' ||
    code.startsWith('SYNC_') ||
    /\bsyncs?\b/i.test(rawText);

  if (isStatSync) {
    const defaultSync = '/image/effect/AccumulateAgilityToYangAtk.webp';
    let fromRaw = eff.sync_from_stat || eff.from_stat || '';
    let toRaw = eff.sync_to_stat || eff.to_stat || '';

    if ((!fromRaw || !toRaw) && rawText) {
      const m = rawText.match(/syncs?\s+([a-z\s_]+?)\s+to\s+([a-z\s_]+)/i);
      if (m) {
        fromRaw = fromRaw || m[1];
        toRaw = toRaw || m[2];
      }
    }

    if (fromRaw && toRaw) {
      const fromFull = toPascalStat(fromRaw, false);
      const toFull = toPascalStat(toRaw, false);
      const fromShort = toPascalStat(fromRaw, true);
      const toShort = toPascalStat(toRaw, true);
      return {
        src: `/image/effect/Accumulate${fromFull}To${toFull}.webp`,
        fallback: `/image/effect/Accumulate${fromShort}To${toShort}.webp`,
      };
    }
    return { src: defaultSync, fallback: defaultSync };
  }

  // 2. FIELD_EFFECT & SECRET_SEAL (không có permanent)
  if (code === 'FIELD_EFFECT' || code === 'SECRET_SEAL') {
    const prefix = code === 'SECRET_SEAL' ? 'Membrane' : 'Field';
    const statCode = String(
      eff.field_stat || (code === 'SECRET_SEAL' ? 'YIN_ATK' : 'YANG_ATK')
    ).toUpperCase();

    if (code === 'FIELD_EFFECT' && (!statCode || statCode === 'DMG_DEALT' || statCode === 'DMG_TAKEN')) {
      return { src: '/image/effect/FieldUp.webp', fallback: '/image/effect/FieldUp.webp' };
    }

    const statPascal = toPascalWord(statCode);
    return {
      src: `/image/effect/${prefix}${statPascal}Up.webp`,
      fallback: code === 'FIELD_EFFECT' ? '/image/effect/FieldUp.webp' : '',
    };
  }

  // 3. SYSTEM_MODIFIER
  if (code === 'SYSTEM_MODIFIER') {
    return resolveSystemStatIcon(eff, dictList);
  }

  // 4. Các hiệu ứng theo context SKILL / SPELLCARD
  if (context === 'SKILL' || context === 'SPELLCARD') {
    const isRecurring = !isInfinite && Number(eff.duration) > 1;
    if (isRecurring && RECURRING_ICON_MAP[code]) {
      const rawDbIcon = dir === 'DOWN' ? dictMatch?.icon_down_url : dictMatch?.icon_up_url;
      return {
        src: RECURRING_ICON_MAP[code],
        fallback: ensureWebp(rawDbIcon),
      };
    }

    if (group === 'Bullet Modifier') {
      const name = toPascalWord(code);
      const file = dir === 'DOWN' ? `${name}BulletDown.webp` : `${name}BulletUp.webp`;
      return { src: `/image/effect/${file}`, fallback: '' };
    }

    if (group === 'Elemental DMG Modifier' || group === 'Element Modifier') {
      const name = toPascalWord(code);
      const file = dir === 'DOWN' ? `${name}Weakness.webp` : `${name}Up.webp`;
      return { src: `/image/effect/${file}`, fallback: '' };
    }
  }

  // 5. Lấy từ DB và chỉ áp dụng hậu tố Inf nếu thuộc nhóm Status được phép Permanent
  const rawDbIcon = dir === 'DOWN' ? dictMatch?.icon_down_url : dictMatch?.icon_up_url;
  const resolved = ensureWebp(rawDbIcon);

  if (['RESONANCE', 'TEAMWORK', 'SHOWTIME', 'BUDDIES'].includes(code) && !resolved) {
    return { src: `/image/effect/${toPascalWord(code)}.webp`, fallback: '' };
  }

  return applyInfiniteVariant({ src: resolved, fallback: resolved }, isInfinite);
};