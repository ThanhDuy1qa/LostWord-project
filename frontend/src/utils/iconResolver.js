// src/utils/iconResolver.js
const EXT_REGEX = /\.(webp|png|jpg|jpeg|gif|svg)(\?.*)?$/i;

const ensureWebp = (rawPath) => {
  if (!rawPath) return '';
  const trimmed = String(rawPath).trim();
  if (/^https?:\/\//i.test(trimmed) || EXT_REGEX.test(trimmed)) return trimmed;
  return `${trimmed}.webp`;
};

const toPascalStat = (statStr = '') => {
  const map = {
    agility: 'Agility',
    agi: 'Agility',
    'yang atk': 'YangAtk',
    'yang attack': 'YangAtk',
    'yin atk': 'YinAtk',
    'yin attack': 'YinAtk',
    'yang def': 'YangDef',
    'yang defense': 'YangDef',
    'yin def': 'YinDef',
    'yin defense': 'YinDef',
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

export const resolveEffectIcon = ({
  eff = {},
  dictMatch = null,
  context = 'SKILL', // 'SKILL' | 'STORYCARD' | 'SPELLCARD'
}) => {
  const code = String(eff.effect_code || '').toUpperCase().trim();
  const group = String(eff.ui_group || eff.effect_group || dictMatch?.effect_group || '').trim();
  const dir = String(eff.direction || 'UP').toUpperCase();

  if (!code) return { src: '', fallback: '' };

  if (context === 'SKILL') {
    // 1. FIELD EFFECT: ghép Field + Tên chỉ số + Up.webp, fallback về FieldUp.webp
    if (code === 'FIELD_EFFECT') {
      const statCode = String(eff.field_stat || '').toUpperCase();
      if (!statCode || statCode === 'DMG_DEALT' || statCode === 'DMG_TAKEN') {
        return { src: '/image/effect/FieldUp.webp', fallback: '/image/effect/FieldUp.webp' };
      }
      const statPascal = toPascalWord(statCode);
      return {
        src: `/image/effect/Field${statPascal}Up.webp`,
        fallback: '/image/effect/FieldUp.webp',
      };
    }

    // 2. STAT SYNC & ANTIPHASE: ghép động theo 2 chỉ số
    if (code === 'STAT_SYNC' || code === 'ANTIPHASE') {
      const prefix = code === 'ANTIPHASE' ? 'Antiphase' : 'Sync';
      const defaultIcon =
        code === 'ANTIPHASE'
          ? '/image/effect/AntiphaseYangAtkToAgility.webp'
          : '/image/effect/SyncYangAtkToYangAtk.webp';

      if (eff.sync_from_stat && eff.sync_to_stat) {
        const fromPart = toPascalStat(eff.sync_from_stat);
        const toPart = toPascalStat(eff.sync_to_stat);
        return {
          src: `/image/effect/${prefix}${fromPart}To${toPart}.webp`,
          fallback: defaultIcon,
        };
      }
      return { src: defaultIcon, fallback: defaultIcon };
    }

    // 3. RECURRING: Turn <= 1 là hiệu ứng thường, Turn > 1 (không phải vĩnh viễn) là Recurring
    const isRecurring = !eff.is_infinite && Number(eff.duration) > 1;
    if (isRecurring && RECURRING_ICON_MAP[code]) {
      const rawDbIcon = dir === 'DOWN' ? dictMatch?.icon_down_url : dictMatch?.icon_up_url;
      return {
        src: RECURRING_ICON_MAP[code],
        fallback: ensureWebp(rawDbIcon),
      };
    }

    // 4. BULLET / ELEMENT DMG trong Skill (dùng bộ icon riêng ở /image/effect/)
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

  // Mặc định: Story Card & các buff chỉ số thông thường lấy theo DB
  const rawDbIcon = dir === 'DOWN' ? dictMatch?.icon_down_url : dictMatch?.icon_up_url;
  const resolved = ensureWebp(rawDbIcon);
  return { src: resolved, fallback: '' };
};