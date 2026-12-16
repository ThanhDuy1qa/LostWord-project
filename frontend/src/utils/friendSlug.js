// src/utils/friendSlug.js

export const stripRebirthSuffix = (name = '') =>
  String(name)
    .replace(/\s*\(\s*rebirth\s*\)/gi, '')
    .replace(/\s+rebirth\b/gi, '')
    .trim();

export const toNameSlug = (name = '') =>
  stripRebirthSuffix(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');

/**
 * Tạo URL dạng /friend/{universe}/{nameSlug}
 * Ví dụ: universe = "H5#", name = "Yuuka Kazami" -> "/friend/H5%23/Yuuka-Kazami"
 */
export const buildFriendDetailPath = (friend) => {
  if (!friend) return '/friends';
  const rawUniverse = String(friend.universe || friend.code || 'L1').replace(/\s+/g, '');
  const universePart = encodeURIComponent(rawUniverse);
  const namePart = encodeURIComponent(toNameSlug(friend.name || 'character'));
  return `/friend/${universePart}/${namePart}`;
};

export const findFriendCounterparts = (list = [], universeParam = '', nameSlugParam = '') => {
  if (!Array.isArray(list) || list.length === 0) {
    return { normalFriend: null, rebirthFriend: null };
  }

  let targetUni = '';
  let targetSlug = '';
  try {
    targetUni = decodeURIComponent(String(universeParam || '')).replace(/\s+/g, '').toLowerCase();
    targetSlug = toNameSlug(decodeURIComponent(String(nameSlugParam || ''))).toLowerCase();
  } catch {
    targetUni = String(universeParam || '').replace(/\s+/g, '').toLowerCase();
    targetSlug = toNameSlug(String(nameSlugParam || '')).toLowerCase();
  }

  const matches = list.filter((f) => {
    const fUni = String(f.universe || f.code || '').replace(/\s+/g, '').toLowerCase();
    const fSlug = toNameSlug(f.name || '').toLowerCase();
    return fUni === targetUni && fSlug === targetSlug;
  });

  const normalFriend =
    matches.find((f) => Number(f.is_rebirth) !== 1 && !f.is_rebirth) || null;
  const rebirthFriend =
    matches.find((f) => Number(f.is_rebirth) === 1 || f.is_rebirth === true) || null;

  return { normalFriend, rebirthFriend };
};