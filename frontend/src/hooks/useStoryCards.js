import { useState, useEffect, useMemo, useDeferredValue, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { storyCardService } from '../services/storyCardService';
import { friendService } from '../services/friendService';
import { getStoryCardImageUrl, toCloudImageUrl } from '../utils/imageUtils';
import { resolveFriendMeta } from '../utils/friendParsers';

export const EFFECT_GROUP_ORDER = [
  'Bullet',
  'Element',
  'Status Buff',
  'Status Debuff',
  'General Status',
  'Element Guard',
  'Bullet Guard',
];

const BULLET_CODES = new Set([
  'BODY', 'ENERGY', 'HEAVY', 'LASER', 'LIGHT', 'LIQUID',
  'MISSILE', 'NORMAL', 'OFUDA', 'SHARP', 'SLASH'
]);

const ELEMENT_CODES = new Set([
  'EARTH', 'FIRE', 'METAL', 'MOON', 'NO', 'STAR', 'SUN', 'WATER', 'WOOD'
]);

const GENERAL_STATUS_CODES = new Set([
  'SPIRIT_POWER_UP',
  'SPIRIT_POWER_RATE_UP',
  'BARRIER_RECOVERY',
  'HP_RECOVERY',
]);

const BASE_EFFECT_CONFIG = {
  ACC: { groupUp: 'Status Buff', groupDown: 'Status Debuff', targetsUp: ['SELF', 'PARTY'], targetsDown: ['TARGET', 'ENEMY'] },
  AGI: { groupUp: 'Status Buff', groupDown: 'Status Debuff', targetsUp: ['SELF', 'PARTY'], targetsDown: ['TARGET', 'ENEMY'] },
  EVA: { groupUp: 'Status Buff', groupDown: 'Status Debuff', targetsUp: ['SELF', 'PARTY'], targetsDown: ['TARGET', 'ENEMY'] },
  CRIT_ACC: { groupUp: 'Status Buff', groupDown: 'Status Debuff', targetsUp: ['SELF', 'PARTY'], targetsDown: ['TARGET', 'ENEMY'] },
  CRIT_ATK: { groupUp: 'Status Buff', groupDown: 'Status Debuff', targetsUp: ['SELF', 'PARTY'], targetsDown: ['TARGET', 'ENEMY'] },
  CRIT_DEF: { groupUp: 'Status Buff', groupDown: 'Status Debuff', targetsUp: [], targetsDown: ['TARGET', 'ENEMY'] },
  CRIT_EVA: { groupUp: 'Status Buff', groupDown: 'Status Debuff', targetsUp: ['SELF', 'PARTY'], targetsDown: ['TARGET', 'ENEMY'] },
  YANG_ATK: { groupUp: 'Status Buff', groupDown: 'Status Debuff', targetsUp: ['SELF', 'PARTY'], targetsDown: ['TARGET', 'ENEMY'] },
  YANG_DEF: { groupUp: 'Status Buff', groupDown: 'Status Debuff', targetsUp: ['SELF', 'PARTY'], targetsDown: ['TARGET', 'ENEMY'] },
  YING_ATK: { groupUp: 'Status Buff', groupDown: 'Status Debuff', targetsUp: ['SELF', 'PARTY'], targetsDown: ['TARGET', 'ENEMY'] },
  YIN_ATK: { groupUp: 'Status Buff', groupDown: 'Status Debuff', targetsUp: ['SELF', 'PARTY'], targetsDown: ['TARGET', 'ENEMY'] },
  YING_DEF: { groupUp: 'Status Buff', groupDown: 'Status Debuff', targetsUp: ['SELF', 'PARTY'], targetsDown: ['TARGET', 'ENEMY'] },
  YIN_DEF: { groupUp: 'Status Buff', groupDown: 'Status Debuff', targetsUp: ['SELF', 'PARTY'], targetsDown: ['TARGET', 'ENEMY'] },
  FOCUS: { groupUp: 'Status Buff', groupDown: 'Status Debuff', targetsUp: [], targetsDown: [] },
  SPIRIT_POWER_UP: { groupUp: 'General Status', groupDown: 'General Status', targetsUp: ['SELF', 'PARTY'], targetsDown: [] },
  SPIRIT_POWER_RATE_UP: { groupUp: 'General Status', groupDown: 'General Status', targetsUp: [], targetsDown: [] },
  BARRIER_RECOVERY: { groupUp: 'General Status', groupDown: 'General Status', targetsUp: ['SELF', 'PARTY'], targetsDown: [] },
  HP_RECOVERY: { groupUp: 'General Status', groupDown: 'General Status', targetsUp: ['SELF', 'PARTY'], targetsDown: [] },
};

const stripRankSuffix = (code = '') =>
  String(code).trim().toUpperCase().replace(/_II$/i, '');

const getEffectMetaByCodeAndDir = (rawCode, dir) => {
  const upperCode = String(rawCode || '').trim().toUpperCase();
  const baseCode = stripRankSuffix(upperCode);
  const isDown = dir === 'DOWN';

  if (BULLET_CODES.has(baseCode)) {
    return { group: isDown ? 'Bullet Guard' : 'Bullet', availableTargets: [] };
  }
  if (ELEMENT_CODES.has(baseCode)) {
    return { group: isDown ? 'Element Guard' : 'Element', availableTargets: [] };
  }

  const cfg = BASE_EFFECT_CONFIG[baseCode];
  if (cfg) {
    return {
      group: isDown ? cfg.groupDown : cfg.groupUp,
      availableTargets: isDown ? cfg.targetsDown : cfg.targetsUp,
    };
  }

  if (GENERAL_STATUS_CODES.has(baseCode)) {
    return { group: 'General Status', availableTargets: [] };
  }

  return { group: isDown ? 'Status Debuff' : 'Status Buff', availableTargets: [] };
};

const normalizeCanonicalTarget = (rawTarget) => {
  const t = String(rawTarget || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (!t) return null;
  if (t === 'SELF') return 'SELF';
  if (t === 'PARTY' || t === 'ALLIES' || t === 'ALL_ALLIES') return 'PARTY';
  if (t === 'TARGET' || t === 'SINGLE' || t === 'SINGLE_ENEMY') return 'TARGET';
  if (t === 'ENEMY' || t === 'ALL_ENEMIES' || t === 'AOE') return 'ENEMY';
  return t;
};

const normalizeEffectIcon = (rawUrl) => {
  if (!rawUrl) return '';
  let url = String(rawUrl).replace(/^\/?public/, '');
  if (!url.startsWith('/') && !url.startsWith('http')) url = `/${url}`;
  const withExt = /\.(webp|png|jpg|jpeg|svg)$/i.test(url) ? url : `${url}.webp`;
  return toCloudImageUrl(withExt);
};

export const buildEffectFilterKey = (baseKey, target = 'ALL') => {
  const [code = '', dir = 'UP'] = String(baseKey).split(':');
  const cleanTarget = target && target !== 'ALL' ? target : 'ALL';
  return cleanTarget === 'ALL' ? `${code}:${dir}` : `${code}:${dir}:${cleanTarget}`;
};

export const parseEffectFilterKey = (key = '') => {
  const [code = '', dir = 'ALL', target = 'ALL'] = String(key).split(':');
  return {
    code,
    dir: dir || 'ALL',
    target: target || 'ALL',
    baseKey: `${code}:${dir || 'UP'}`
  };
};

export const isEffectCharLocked = (eff) => {
  if (!eff) return false;
  if (String(eff.role_lock || '').trim().toUpperCase() === 'CHAR') return true;
  const charLock = eff.character_lock ?? eff.locked_friend_id ?? eff.friend_id;
  return charLock !== undefined && charLock !== null && String(charLock).trim() !== '' && String(charLock) !== '0';
};

const getCardStatValue = (card, statKey) => {
  if (!statKey || statKey === 'NONE') return 0;
  const sData = card.stats?.data || card.stats || card;
  if (card.stats?.is_random || sData?.stat1_type || sData?.stat2_type) {
    if (String(sData.stat1_type || '').toLowerCase() === statKey) {
      return Number(sData.stat1_max || sData.stat1_min || 0);
    }
    if (String(sData.stat2_type || '').toLowerCase() === statKey) {
      return Number(sData.stat2_max || sData.stat2_min || 0);
    }
    return 0;
  }
  return Number(sData?.[statKey] || 0);
};

const matchesTargetFilter = (effTargetRaw, selectedTarget) => {
  if (!selectedTarget || selectedTarget === 'ALL') return true;
  const normalized = normalizeCanonicalTarget(effTargetRaw);
  return normalized === selectedTarget;
};

const splitCardEffectPools = (card) => {
  const all = Array.isArray(card.effects) ? card.effects : [];
  const explicitBase = all.filter((e) => !e.is_luck && !e.is_ex && !e.luck_group);
  const explicitLuck = all.filter((e) => e.is_luck || e.is_ex || Number(e.luck_group) > 0);

  let baseEffects = explicitBase;
  let luckOptionEntries = [];

  if (explicitBase.length === 0 && explicitLuck.length === 0 && all.length > 0) {
    if (card.type?.toLowerCase() === 'luck' || card.is_luck) {
      baseEffects = [all[0]];
      const remaining = all.slice(1);
      for (let i = 0; i < remaining.length; i += 2) {
        luckOptionEntries.push({
          groupId: Math.floor(i / 2) + 1,
          pair: remaining.slice(i, i + 2)
        });
      }
    } else {
      baseEffects = all;
    }
  } else if (explicitLuck.length > 0) {
    const groupMap = new Map();
    let hasExplicitGroups = false;

    explicitLuck.forEach((eff) => {
      const groupKey = eff.luck_group || eff.option_num;
      if (groupKey) {
        hasExplicitGroups = true;
        if (!groupMap.has(groupKey)) groupMap.set(groupKey, []);
        groupMap.get(groupKey).push(eff);
      }
    });

    if (hasExplicitGroups) {
      groupMap.forEach((pair, groupId) => {
        luckOptionEntries.push({ groupId, pair });
      });
    } else {
      for (let i = 0; i < explicitLuck.length; i += 2) {
        luckOptionEntries.push({
          groupId: Math.floor(i / 2) + 1,
          pair: explicitLuck.slice(i, i + 2)
        });
      }
    }
  }

  return { baseEffects, luckOptionEntries };
};

export const useStoryCards = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const [cards, setCards] = useState([]);
  const [friends, setFriends] = useState([]);
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('q') || '');

  const [effectSlots, setEffectSlots] = useState(() => {
    const s1 = searchParams.get('s1');
    const s2 = searchParams.get('s2');
    const s3 = searchParams.get('s3');
    if (s1 || s2 || s3) {
      return [
        s1 ? s1.split(',').filter(Boolean) : [],
        s2 ? s2.split(',').filter(Boolean) : [],
        s3 ? s3.split(',').filter(Boolean) : [],
      ];
    }
    const legacy = searchParams.get('effects');
    if (legacy) {
      const items = legacy.split(',').filter(Boolean);
      return [
        items[0] ? [items[0]] : [],
        items[1] ? [items[1]] : [],
        items[2] ? [items[2]] : [],
      ];
    }
    return [[], [], []];
  });

  const [selectedRarity, setSelectedRarity] = useState(() => searchParams.get('rarity') || 'ALL');
  const [includeNormal, setIncludeNormal] = useState(() => searchParams.get('normal') !== '0');
  const [includeLuck, setIncludeLuck] = useState(() => searchParams.get('luck') !== '0');
  const [includeCharLock, setIncludeCharLock] = useState(() => searchParams.get('charLock') === '1');

  const [sortByValue, setSortByValue] = useState(() => searchParams.get('sVal') !== '0');
  const [sortByTurn, setSortByTurn] = useState(() => searchParams.get('sTurn') === '1');
  const [sortStat, setSortStat] = useState(() => searchParams.get('sStat') || 'NONE');
  const [baseSort, setBaseSort] = useState(() => searchParams.get('sort') || 'ID_DESC');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const deferredSearchTerm = useDeferredValue(searchTerm);

  const selectedEffects = useMemo(() => effectSlots.flat(), [effectSlots]);

  const activeEffectGroups = useMemo(
    () => effectSlots.filter((group) => Array.isArray(group) && group.length > 0),
    [effectSlots]
  );

  const friendLookupMap = useMemo(() => {
    const map = new Map();
    friends.forEach((f) => {
      const meta = resolveFriendMeta(f);
      if (!meta) return;
      if (meta.id !== null && meta.id !== undefined) {
        map.set(String(meta.id).toLowerCase(), meta);
      }
      if (meta.name_id) {
        map.set(String(meta.name_id).toLowerCase(), meta);
      }
      if (meta.name) {
        map.set(String(meta.name).trim().toLowerCase(), meta);
        if (meta.universe) {
          map.set(`${String(meta.universe).toLowerCase()} ${String(meta.name).toLowerCase()}`, meta);
        }
      }
    });
    return map;
  }, [friends]);

  useEffect(() => {
    if (!includeCharLock) {
      setEffectSlots((prev) =>
        prev.map((slotItems) =>
          slotItems.filter((key) => !parseEffectFilterKey(key).code.toUpperCase().endsWith('_II'))
        )
      );
    }
  }, [includeCharLock]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (searchTerm.trim()) next.set('q', searchTerm.trim());
    if (effectSlots[0]?.length > 0) next.set('s1', effectSlots[0].join(','));
    if (effectSlots[1]?.length > 0) next.set('s2', effectSlots[1].join(','));
    if (effectSlots[2]?.length > 0) next.set('s3', effectSlots[2].join(','));
    if (selectedRarity !== 'ALL') next.set('rarity', selectedRarity);
    if (!includeNormal) next.set('normal', '0');
    if (!includeLuck) next.set('luck', '0');
    if (includeCharLock) next.set('charLock', '1');

    if (!sortByValue) next.set('sVal', '0');
    if (sortByTurn) next.set('sTurn', '1');
    if (sortStat !== 'NONE') next.set('sStat', sortStat);
    if (baseSort !== 'ID_DESC') next.set('sort', baseSort);

    setSearchParams(next, { replace: true });
  }, [
    searchTerm,
    effectSlots,
    selectedRarity,
    includeNormal,
    includeLuck,
    includeCharLock,
    sortByValue,
    sortByTurn,
    sortStat,
    baseSort,
    setSearchParams
  ]);

  useEffect(() => {
    const controller = new AbortController();

    const fetchCardsAndFriends = async () => {
      try {
        setLoading(true);
        setError(null);
        const [cardsRes, friendsRes] = await Promise.allSettled([
          storyCardService.getAll(controller.signal),
          friendService.getAll(controller.signal),
        ]);

        if (friendsRes.status === 'fulfilled' && Array.isArray(friendsRes.value)) {
          setFriends(friendsRes.value);
        }

        if (cardsRes.status === 'fulfilled') {
          const resData = cardsRes.value;
          const rawList = Array.isArray(resData)
            ? resData
            : (Array.isArray(resData?.data) ? resData.data : []);

          const initialCards = rawList.map((card) => ({
            ...card,
            display_image_url: getStoryCardImageUrl(card.image_url)
          }));

          setCards(initialCards);
          setLoading(false);

          const cardsMissingStats = initialCards.filter(
            (c) =>
              !c.stats &&
              c.hp === undefined &&
              c.yang_atk === undefined &&
              c.yin_atk === undefined
          );

          if (cardsMissingStats.length > 0 && typeof storyCardService.getStats === 'function') {
            const BATCH_SIZE = 25;
            const statsById = new Map();

            for (let i = 0; i < cardsMissingStats.length; i += BATCH_SIZE) {
              if (controller.signal.aborted) break;
              const batch = cardsMissingStats.slice(i, i + BATCH_SIZE);
              const batchResults = await Promise.allSettled(
                batch.map((c) => storyCardService.getStats(c.storycard_id, controller.signal))
              );

              batchResults.forEach((res, idx) => {
                if (res.status === 'fulfilled' && res.value) {
                  statsById.set(batch[idx].storycard_id, res.value);
                }
              });

              if (!controller.signal.aborted && statsById.size > 0) {
                setCards((prev) =>
                  prev.map((item) =>
                    statsById.has(item.storycard_id)
                      ? { ...item, stats: statsById.get(item.storycard_id) }
                      : item
                  )
                );
              }
            }
          }
        } else if (!axios.isCancel(cardsRes.reason)) {
          console.error('Lỗi lấy dữ liệu Story Card:', cardsRes.reason);
          setError('Không thể tải danh sách Story Card.');
          setCards([]);
          setLoading(false);
        }
      } catch (err) {
        if (!axios.isCancel(err)) {
          setLoading(false);
        }
      }
    };

    fetchCardsAndFriends();
    return () => controller.abort();
  }, []);

  const filterOptions = useMemo(() => {
    const effectMap = new Map();

    cards.forEach((card) => {
      if (Array.isArray(card.effects)) {
        card.effects.forEach((eff) => {
          if (!eff.effect_code) return;

          const upperCode = String(eff.effect_code).trim().toUpperCase();
          const rawGroup = String(eff.effect_group || '').toLowerCase();
          if (upperCode === 'TAG_RESIST' || rawGroup === 'tag modifier') return;

          const isRankII = upperCode.endsWith('_II');
          if (isRankII && !includeCharLock) return;

          const dir = String(eff.direction || 'UP').toUpperCase() === 'DOWN' ? 'DOWN' : 'UP';
          const filterKey = `${eff.effect_code}:${dir}`;
          const baseName = eff.effect_name || eff.effect_code;
          const meta = getEffectMetaByCodeAndDir(eff.effect_code, dir);

          const rawIcon =
            dir === 'DOWN'
              ? (eff.icon_down_url || eff.icon_up_url)
              : (eff.icon_up_url || eff.icon_down_url);

          if (!effectMap.has(filterKey)) {
            effectMap.set(filterKey, {
              key: filterKey,
              code: eff.effect_code,
              dir,
              name: baseName,
              group: meta.group,
              isRankII,
              icon: normalizeEffectIcon(rawIcon),
              availableTargets: meta.availableTargets,
            });
          } else {
            const existing = effectMap.get(filterKey);
            if (rawIcon && !existing.icon) {
              existing.icon = normalizeEffectIcon(rawIcon);
            }
          }
        });
      }
    });

    const buckets = {};
    EFFECT_GROUP_ORDER.forEach((grp) => {
      buckets[grp] = [];
    });

    effectMap.forEach((item) => {
      if (!buckets[item.group]) buckets[item.group] = [];
      buckets[item.group].push(item);
    });

    const sortEffectItems = (a, b) => {
      if (a.isRankII !== b.isRankII) return a.isRankII ? 1 : -1;
      return a.name.localeCompare(b.name);
    };

    const groupedEffects = {};
    EFFECT_GROUP_ORDER.forEach((grp) => {
      if (buckets[grp] && buckets[grp].length > 0) {
        buckets[grp].sort(sortEffectItems);
        groupedEffects[grp] = buckets[grp];
      }
    });

    return { effectMap, groupedEffects };
  }, [cards, includeCharLock]);

  const toggleEffectInSlot = useCallback((slotIndex, baseKey, target = 'ALL') => {
    const parsed = parseEffectFilterKey(baseKey);
    const nextKey = buildEffectFilterKey(parsed.baseKey, target);

    setEffectSlots((prev) => {
      const isUsedInOtherSlot = prev.some(
        (items, idx) =>
          idx !== slotIndex &&
          items.some((k) => parseEffectFilterKey(k).baseKey === parsed.baseKey)
      );
      if (isUsedInOtherSlot) return prev;

      const updated = prev.map((items) => [...items]);
      const currentList = updated[slotIndex] || [];
      const existsInThisSlot = currentList.some(
        (k) => parseEffectFilterKey(k).baseKey === parsed.baseKey
      );

      if (existsInThisSlot) {
        updated[slotIndex] = currentList.filter(
          (k) => parseEffectFilterKey(k).baseKey !== parsed.baseKey
        );
      } else {
        updated[slotIndex] = [...currentList, nextKey];
      }
      return updated;
    });
  }, []);

  const setEffectTargetInSlot = useCallback((slotIndex, baseKey, newTarget) => {
    const cleanBase = parseEffectFilterKey(baseKey).baseKey;
    const nextKey = buildEffectFilterKey(cleanBase, newTarget);

    setEffectSlots((prev) => {
      const updated = prev.map((items) => [...items]);
      updated[slotIndex] = (updated[slotIndex] || []).map((k) =>
        parseEffectFilterKey(k).baseKey === cleanBase ? nextKey : k
      );
      return updated;
    });
  }, []);

  const removeEffectFromSlot = useCallback((slotIndex, fullKey) => {
    setEffectSlots((prev) => {
      const updated = prev.map((items) => [...items]);
      updated[slotIndex] = (updated[slotIndex] || []).filter((k) => k !== fullKey);
      return updated;
    });
  }, []);

  const clearSlot = useCallback((slotIndex) => {
    setEffectSlots((prev) => {
      const updated = prev.map((items) => [...items]);
      updated[slotIndex] = [];
      return updated;
    });
  }, []);

  const resetFilters = useCallback(() => {
    setSearchTerm('');
    setEffectSlots([[], [], []]);
    setSelectedRarity('ALL');
    setIncludeNormal(true);
    setIncludeLuck(true);
    setIncludeCharLock(false);
    setSortByValue(true);
    setSortByTurn(false);
    setSortStat('NONE');
    setBaseSort('ID_DESC');
  }, []);

  const activeFilterCount =
    selectedEffects.length +
    (selectedRarity !== 'ALL' ? 1 : 0) +
    (!includeNormal ? 1 : 0) +
    (!includeLuck ? 1 : 0) +
    (includeCharLock ? 1 : 0);

  const isCustomSortActive = !sortByValue || sortByTurn || sortStat !== 'NONE' || baseSort !== 'ID_DESC';

  const filteredCards = useMemo(() => {
    if (!Array.isArray(cards) || cards.length === 0) return [];

    const term = deferredSearchTerm.trim().toLowerCase();
    const expandedResults = [];

    const isSingleEffectMatch = (e, reqKey) => {
      const { code: reqCode, dir: reqDir, target: reqTarget } = parseEffectFilterKey(reqKey);
      const isRankII = reqCode.toUpperCase().endsWith('_II');

      if (e.effect_code !== reqCode) return false;
      if (isRankII && !includeCharLock) return false;
      if (!includeCharLock && isEffectCharLocked(e)) {
        return false;
      }
      if (reqDir !== 'ALL') {
        const eDir = String(e.direction || 'UP').toUpperCase() === 'DOWN' ? 'DOWN' : 'UP';
        if (eDir !== reqDir) return false;
      }
      if (!matchesTargetFilter(e.target, reqTarget)) {
        return false;
      }
      return true;
    };

    const satisfiesAllActiveSlots = (effectPool) =>
      activeEffectGroups.every((slotOrList) =>
        slotOrList.some((reqKey) =>
          effectPool.some((e) => isSingleEffectMatch(e, reqKey))
        )
      );

    cards.forEach((card) => {
      if (term) {
        const cardName = (card.name || card.card_title || card.title || '').toLowerCase();
        if (!cardName.includes(term)) return;
      }

      if (selectedRarity !== 'ALL' && Number(card.rarity) !== Number(selectedRarity)) {
        return;
      }

      const cardEffects = Array.isArray(card.effects) ? card.effects : [];
      const hasCharLock = cardEffects.some(isEffectCharLocked);
      const isLuckCard = Boolean(card.is_luck);

      if (!includeCharLock && hasCharLock) return;

      if (!includeNormal && !includeLuck) {
        if (!includeCharLock || !hasCharLock) return;
      } else {
        if (isLuckCard && !includeLuck) return;
        if (!isLuckCard && !includeNormal) return;
      }

      const { baseEffects, luckOptionEntries } = splitCardEffectPools(card);

      if (activeEffectGroups.length === 0) {
        expandedResults.push({
          ...card,
          displayKey: `${card.storycard_id}`,
          focusedLuckOption: null,
          activeEffectsForSort: baseEffects.length > 0 ? baseEffects : cardEffects
        });
        return;
      }

      if (!isLuckCard || luckOptionEntries.length === 0) {
        if (satisfiesAllActiveSlots(baseEffects)) {
          expandedResults.push({
            ...card,
            displayKey: `${card.storycard_id}`,
            focusedLuckOption: null,
            activeEffectsForSort: baseEffects
          });
        }
        return;
      }

      const matchingOptions = luckOptionEntries.filter(({ pair }) => {
        const combinedPool = [...baseEffects, ...pair];
        return satisfiesAllActiveSlots(combinedPool);
      });

      if (matchingOptions.length > 0) {
        matchingOptions.forEach((opt) => {
          expandedResults.push({
            ...card,
            displayKey: `${card.storycard_id}-luck-${opt.groupId}`,
            focusedLuckOption: opt,
            activeEffectsForSort: [...baseEffects, ...opt.pair]
          });
        });
      } else if (satisfiesAllActiveSlots(baseEffects)) {
        expandedResults.push({
          ...card,
          displayKey: `${card.storycard_id}-base`,
          focusedLuckOption: null,
          activeEffectsForSort: baseEffects
        });
      }
    });

    const getMatchedEffectTotal = (item) => {
      const list = Array.isArray(item.activeEffectsForSort) ? item.activeEffectsForSort : [];
      let total = 0;

      if (selectedEffects.length > 0) {
        selectedEffects.forEach((reqKey) => {
          const { code: reqCode, dir: reqDir, target: reqTarget } = parseEffectFilterKey(reqKey);
          list.forEach((e) => {
            if (e.effect_code !== reqCode) return;
            if (!includeCharLock && isEffectCharLocked(e)) return;
            if (reqDir !== 'ALL') {
              const eDir = String(e.direction || 'UP').toUpperCase() === 'DOWN' ? 'DOWN' : 'UP';
              if (eDir !== reqDir) return;
            }
            if (!matchesTargetFilter(e.target, reqTarget)) return;
            total += Math.abs(Number(e.value) || 0);
          });
        });
      } else {
        list.forEach((e) => {
          if (!includeCharLock && isEffectCharLocked(e)) return;
          total += Math.abs(Number(e.value) || 0);
        });
      }

      return total;
    };

    const getMatchedMaxTurn = (item) => {
      const list = Array.isArray(item.activeEffectsForSort) ? item.activeEffectsForSort : [];
      let maxTurn = 0;

      list.forEach((e) => {
        if (!includeCharLock && isEffectCharLocked(e)) return;

        if (selectedEffects.length > 0) {
          const matchedReq = selectedEffects.some((reqKey) => {
            const { code: reqCode, dir: reqDir, target: reqTarget } = parseEffectFilterKey(reqKey);
            if (e.effect_code !== reqCode) return false;
            if (reqDir !== 'ALL') {
              const eDir = String(e.direction || 'UP').toUpperCase() === 'DOWN' ? 'DOWN' : 'UP';
              if (eDir !== reqDir) return false;
            }
            if (!matchesTargetFilter(e.target, reqTarget)) return false;
            return true;
          });
          if (!matchedReq) return;
        }

        const dur = Number(e.duration) || 0;
        if (dur > maxTurn) maxTurn = dur;
      });

      return maxTurn;
    };

    const compareBase = (a, b) => {
      const idDiffDesc = Number(b.storycard_id || 0) - Number(a.storycard_id || 0);
      const groupDiff =
        Number(a.focusedLuckOption?.groupId || 0) - Number(b.focusedLuckOption?.groupId || 0);

      switch (baseSort) {
        case 'ID_ASC':
          return (Number(a.storycard_id || 0) - Number(b.storycard_id || 0)) || groupDiff;
        case 'RARITY_DESC':
          return (Number(b.rarity || 0) - Number(a.rarity || 0)) || idDiffDesc || groupDiff;
        case 'NAME_ASC':
          return String(a.name || '').localeCompare(String(b.name || '')) || groupDiff;
        case 'ID_DESC':
        default:
          return idDiffDesc || groupDiff;
      }
    };

    const sorted = [...expandedResults];
    sorted.sort((a, b) => {
      if (sortByValue && selectedEffects.length > 0) {
        const valDiff = getMatchedEffectTotal(b) - getMatchedEffectTotal(a);
        if (valDiff !== 0) return valDiff;
      }

      if (sortByTurn) {
        const turnA = getMatchedMaxTurn(a);
        const turnB = getMatchedMaxTurn(b);
        if (turnA <= 0 && turnB > 0) return 1;
        if (turnB <= 0 && turnA > 0) return -1;
        if (turnB !== turnA) return turnB - turnA;
      }

      if (sortStat !== 'NONE') {
        const statA = getCardStatValue(a, sortStat);
        const statB = getCardStatValue(b, sortStat);
        if (statA <= 0 && statB > 0) return 1;
        if (statB <= 0 && statA > 0) return -1;
        if (statB !== statA) return statB - statA;
      }

      return compareBase(a, b);
    });

    return sorted;
  }, [
    cards,
    deferredSearchTerm,
    activeEffectGroups,
    selectedEffects,
    selectedRarity,
    includeNormal,
    includeLuck,
    includeCharLock,
    sortByValue,
    sortByTurn,
    sortStat,
    baseSort
  ]);

  return {
    filteredCards,
    friendLookupMap,
    searchTerm,
    setSearchTerm,
    effectSlots,
    activeEffectGroups,
    selectedEffects,
    toggleEffectInSlot,
    setEffectTargetInSlot,
    removeEffectFromSlot,
    clearSlot,
    selectedRarity,
    setSelectedRarity,
    includeNormal,
    setIncludeNormal,
    includeLuck,
    setIncludeLuck,
    includeCharLock,
    setIncludeCharLock,
    sortByValue,
    setSortByValue,
    sortByTurn,
    setSortByTurn,
    sortStat,
    setSortStat,
    baseSort,
    setBaseSort,
    isCustomSortActive,
    resetFilters,
    activeFilterCount,
    filterOptions,
    loading,
    error
  };
};