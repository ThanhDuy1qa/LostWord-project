import { STAT_ITEMS_TWO_COLS, PROPERTY_ICONS } from '../constants/friendDetailConfig';
import { stripRebirthSuffix } from './friendSlug';
import { resolveEffectIcon, ensureWebp } from './iconResolver';
import { toCloudImageUrl } from './imageUtils';

export const formatLabel = (raw = '') =>
  String(raw)
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

export const formatNumberClean = (val) => {
  const num = Number(val);
  if (Number.isNaN(num)) return val;
  return Number.isInteger(num) ? String(num) : String(parseFloat(num.toFixed(2)));
};

export const normalizeEffectDisplayItem = (item) => {
  if (!item) return { text: '', is_active: true, class_lock: '' };
  if (typeof item === 'string') return { text: item, is_active: true, class_lock: '' };
  return {
    text: String(item.text || ''),
    is_active: item.is_active !== false,
    class_lock: String(item.class_lock || ''),
  };
};

/**
 * Chuẩn hóa tên/slug nhân vật để so khớp chính xác bất kể dùng '-' hay '_'
 */
export const normalizeFriendSlugKey = (raw = '') => {
  const cleaned = stripRebirthSuffix(decodeURIComponent(String(raw || '')))
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return cleaned;
};

/**
 * Tìm cặp Normal & Rebirth từ friendList hỗ trợ cả slug '-' và '_'
 */
export const resolveFriendPairSafe = (friendList = [], universe = '', nameOrSlug = '') => {
  if (!Array.isArray(friendList) || !nameOrSlug) {
    return { normalFriend: null, rebirthFriend: null };
  }

  const targetUni = decodeURIComponent(String(universe || '')).trim().toLowerCase();
  const targetKey = normalizeFriendSlugKey(nameOrSlug);

  const matches = friendList.filter((item) => {
    const itemUni = String(item.universe || item.code || '').trim().toLowerCase();
    const itemKey = normalizeFriendSlugKey(item.name || '');
    return (!targetUni || itemUni === targetUni) && itemKey === targetKey;
  });

  if (matches.length === 0) return { normalFriend: null, rebirthFriend: null };

  const isRebirthItem = (f) =>
    Boolean(f.is_rebirth) ||
    /\(rebirth\)|\brebirth\b/i.test(String(f.name || '')) ||
    String(f.rarity_code || '').toUpperCase().includes('REBIRTH');

  const rebirthFriend = matches.find(isRebirthItem) || null;
  const normalFriend = matches.find((f) => !isRebirthItem(f)) || null;

  return { normalFriend, rebirthFriend };
};

/**
 * Tạo đường dẫn chuẩn /friend/:universe/:name-slug (dùng dấu gạch ngang '-')
 */
export const buildFriendRouteUrl = (
  friendObj,
  { fallbackUniverse = '', fallbackSlug = '' } = {}
) => {
  if (!friendObj) return '';
  const uni = encodeURIComponent(friendObj.universe || friendObj.code || fallbackUniverse || '');
  const cleanName = stripRebirthSuffix(friendObj.name || '');
  const slug = cleanName
    ? encodeURIComponent(cleanName.trim().replace(/[\s_]+/g, '-'))
    : fallbackSlug;

  if (uni && slug) {
    return `/friend/${uni}/${slug}`;
  }
  const fid = friendObj.friend_id || friendObj.id;
  return fid ? `/friend/${fid}` : '';
};

export const resolveBulletIconUrl = (bulletType) => {
  const code = String(bulletType || 'NORMAL').toUpperCase().trim();
  const pascalName =
    code
      .split('_')
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join('') || 'Normal';

  return toCloudImageUrl(`/image/bullet/${pascalName}.png`);
};
export const getPropertyIconUrl = (item = {}, effectMap, effectDict = []) => {
  if (item.icon_url) return ensureWebp(item.icon_url);
  const code = String(item.property_code || 'SURE_HIT').toUpperCase();

  if (code === 'BARRIER_ANOMALY') {
    const subType = String(item.sub_type || 'POISON').toUpperCase();
    const dictMatch = effectMap?.get(`ANOMALY_${subType}`);
    if (dictMatch?.icon_up_url) return ensureWebp(dictMatch.icon_up_url);
    return toCloudImageUrl(`/image/effect/${subType.charAt(0) + subType.slice(1).toLowerCase()}.webp`);
  }

  if (code === 'STATUS_BUFF') {
    const effData = item.effObj || item;
    const effCode = String(effData.effect_code || '').toUpperCase();
    const dictMatch = effectMap?.get(effCode);
    return resolveEffectIcon({ eff: effData, dictMatch, dictList: effectDict, context: 'SKILL' }).src;
  }

  return PROPERTY_ICONS[code] ? toCloudImageUrl(PROPERTY_ICONS[code]) : '';
};

const parseBulletMeta = (b = {}) => ({
  dmgType: (b.damage_type || b.damageType || 'YANG').toString().toUpperCase().includes('YIN')
    ? 'YIN'
    : 'YANG',
  element: (b.element || b.element_code || b.element_type || 'NO_ELEMENT')
    .toString()
    .toUpperCase()
    .replace(/\s+/g, '_'),
  bulletType: (b.bullet_type || b.type || 'NORMAL').toString().toUpperCase(),
  pwr: Number(b.power ?? b.pwr ?? 0),
  acc: Number(b.accuracy ?? b.acc ?? 80),
  cri: Number(b.crit_rate ?? b.crit ?? b.cri ?? 0),
  count: Number(b.bullet_count ?? b.count ?? 1),
  pCost: Number(b.p_cost ?? b.boost_cost ?? 0),
  killers: Array.isArray(b.killers)
    ? b.killers.map((k) => String(k).trim()).filter(Boolean)
    : typeof b.killers === 'string' && b.killers.trim()
    ? b.killers.split(',').map((k) => k.trim()).filter(Boolean)
    : [],
  props: Array.isArray(b.properties) ? b.properties : [],
});

/**
 * Tính toán chi tiết từng thay đổi trên mỗi Bullet Line khi Rebirth
 */
const computeBulletLineDiffs = (beforeBullets = [], afterBullets = []) => {
  const maxLines = Math.max(beforeBullets.length, afterBullets.length);
  const lineHighlights = [];

  for (let i = 0; i < maxLines; i++) {
    const bOld = beforeBullets[i];
    const bNew = afterBullets[i];

    if (!bOld && bNew) {
      lineHighlights.push({
        lineIndex: i,
        status: 'ADDED',
        badges: ['NEW BULLET LINE'],
      });
      continue;
    }

    if (bOld && !bNew) {
      lineHighlights.push({
        lineIndex: i,
        status: 'REMOVED',
        badges: ['REMOVED LINE'],
      });
      continue;
    }

    const oldM = parseBulletMeta(bOld);
    const newM = parseBulletMeta(bNew);
    const badges = [];

    if (oldM.dmgType !== newM.dmgType) {
      badges.push(`Type: ${oldM.dmgType} to ${newM.dmgType}`);
    }
    if (oldM.element !== newM.element) {
      badges.push(`Element: ${oldM.element.replace('_', ' ')} to ${newM.element.replace('_', ' ')}`);
    }
    if (oldM.bulletType !== newM.bulletType) {
      badges.push(`Bullet: ${oldM.bulletType} to ${newM.bulletType}`);
    }
    if (newM.pwr !== oldM.pwr) {
      const diff = newM.pwr - oldM.pwr;
      badges.push(`PWR ${diff > 0 ? `+${diff}` : diff} (${oldM.pwr} to ${newM.pwr})`);
    }
    if (newM.acc !== oldM.acc) {
      const diff = newM.acc - oldM.acc;
      badges.push(`ACC ${diff > 0 ? `+${diff}%` : `${diff}%`}`);
    }
    if (newM.cri !== oldM.cri) {
      const diff = newM.cri - oldM.cri;
      badges.push(`CRI ${diff > 0 ? `+${diff}%` : `${diff}%`}`);
    }
    if (newM.count !== oldM.count) {
      badges.push(`Count x${oldM.count} to x${newM.count}`);
    }
    if (newM.pCost !== oldM.pCost) {
      badges.push(`Boost ${oldM.pCost}P to ${newM.pCost}P`);
    }

    const addedKillers = newM.killers.filter((k) => !oldM.killers.includes(k));
    if (addedKillers.length > 0) {
      badges.push(`+Killer: ${addedKillers.join(', ')}`);
    }

    if (JSON.stringify(oldM.props) !== JSON.stringify(newM.props)) {
      const deltaProps = newM.props.length - oldM.props.length;
      badges.push(
        deltaProps > 0
          ? `+${deltaProps} Bullet Property`
          : 'Bullet Properties Upgraded'
      );
    }

    lineHighlights.push({
      lineIndex: i,
      status: badges.length > 0 ? 'MODIFIED' : 'UNCHANGED',
      badges,
    });
  }

  return lineHighlights;
};

export const buildRebirthComparison = (normalData, rebirthData) => {
  if (!normalData || !rebirthData) return null;

  const statDiffs = STAT_ITEMS_TWO_COLS.map(({ key, label }) => {
    const before = Number(normalData.stats?.[key] ?? 0);
    const after = Number(rebirthData.stats?.[key] ?? 0);
    return { key, label, before, after, diff: after - before };
  });

  const normSkills = Array.isArray(normalData.skills) ? normalData.skills : [];
  const rebSkills = Array.isArray(rebirthData.skills) ? rebirthData.skills : [];
  const maxSkills = Math.max(normSkills.length, rebSkills.length);
  const skillDiffs = [];

  for (let i = 0; i < maxSkills; i++) {
    const sBefore = normSkills[i] || null;
    const sAfter = rebSkills[i] || null;
    if (!sBefore && !sAfter) continue;

    const beforeSig = JSON.stringify({
      cd: sBefore?.cooldown ?? sBefore?.cd ?? '-',
      eff: sBefore?.effects || [],
    });
    const afterSig = JSON.stringify({
      cd: sAfter?.cooldown ?? sAfter?.cd ?? '-',
      eff: sAfter?.effects || [],
    });

    if (beforeSig !== afterSig) {
      skillDiffs.push({
        index: i + 1,
        before: sBefore,
        after: sAfter,
      });
    }
  }

  const normAbilities = Array.isArray(normalData.ability) ? normalData.ability : [];
  const rebAbilities = Array.isArray(rebirthData.ability) ? rebirthData.ability : [];
  const abilityChanged =
    JSON.stringify(normAbilities) !== JSON.stringify(rebAbilities) ||
    String(normalData.switch_effect || '') !== String(rebirthData.switch_effect || '');

  const normPassives = Array.isArray(normalData.passives) ? normalData.passives : [];
  const rebPassives = Array.isArray(rebirthData.passives) ? rebirthData.passives : [];
  const passiveChanged = JSON.stringify(normPassives) !== JSON.stringify(rebPassives);

  const normScs = Array.isArray(normalData.spellcards) ? normalData.spellcards : [];
  const rebScs = Array.isArray(rebirthData.spellcards) ? rebirthData.spellcards : [];
  const maxSc = Math.max(normScs.length, rebScs.length);
  const spellDiffs = [];

  for (let i = 0; i < maxSc; i++) {
    const scBefore = normScs[i] || null;
    const scAfter = rebScs[i] || null;
    if (!scBefore && !scAfter) continue;

    const beforeBullets = scBefore?.bullets || scBefore?.bullet_lines || [];
    const afterBullets = scAfter?.bullets || scAfter?.bullet_lines || [];

    const beforeSig = JSON.stringify({
      pre: scBefore?.pre_effects || [],
      post: scBefore?.post_effects || [],
      bullets: beforeBullets,
    });
    const afterSig = JSON.stringify({
      pre: scAfter?.pre_effects || [],
      post: scAfter?.post_effects || [],
      bullets: afterBullets,
    });

    if (beforeSig !== afterSig) {
      const lineHighlights = computeBulletLineDiffs(beforeBullets, afterBullets);
      const changedBulletCount = lineHighlights.filter((h) => h.status !== 'UNCHANGED').length;

      spellDiffs.push({
        index: i + 1,
        title: scAfter?.card_title || scAfter?.title || scBefore?.card_title || `Spell Card ${i + 1}`,
        before: scBefore,
        after: scAfter,
        lineHighlights,
        changedBulletCount,
        preChanged:
          JSON.stringify(scBefore?.pre_effects || []) !== JSON.stringify(scAfter?.pre_effects || []),
        postChanged:
          JSON.stringify(scBefore?.post_effects || []) !==
          JSON.stringify(scAfter?.post_effects || []),
      });
    }
  }

  return {
    statDiffs,
    skillDiffs,
    abilityChanged,
    beforeAbilities: normAbilities,
    afterAbilities: rebAbilities,
    beforeSwitch: normalData.switch_effect || '',
    afterSwitch: rebirthData.switch_effect || '',
    passiveChanged,
    beforePassives: normPassives,
    afterPassives: rebPassives,
    spellDiffs,
  };
};