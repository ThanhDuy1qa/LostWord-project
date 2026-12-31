import { useState, useEffect } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { storyCardService } from '../services/storyCardService';
import { friendService } from '../services/friendService';
import { getStoryCardImageUrl } from '../utils/imageUtils';

let cachedFriendsDetail = null;
const bestUsersCache = new Map();
const MAX_BEST_USERS_CACHE = 100;

export const clearStoryCardDetailCache = () => {
  cachedFriendsDetail = null;
  bestUsersCache.clear();
};

const isCanceledError = (err) =>
  err?.name === 'CanceledError' ||
  err?.name === 'AbortError' ||
  err?.code === 'ERR_CANCELED';

const hasAnyCharLockEffect = (list = []) =>
  Array.isArray(list) &&
  list.some(
    (eff) =>
      String(eff?.role_lock || '').trim().toUpperCase() === 'CHAR' ||
      (eff?.character_lock !== undefined &&
        eff?.character_lock !== null &&
        String(eff.character_lock).trim() !== '' &&
        String(eff.character_lock) !== '0')
  );

const setBestUsersCache = (key, value) => {
  if (bestUsersCache.size >= MAX_BEST_USERS_CACHE) {
    const oldestKey = bestUsersCache.keys().next().value;
    if (oldestKey !== undefined) bestUsersCache.delete(oldestKey);
  }
  bestUsersCache.set(key, value);
};

export const useStoryCardDetail = () => {
  const { id } = useParams();
  const location = useLocation();
  const prefetchedCard = location.state?.card || null;
  const matchesCurrentCard = Boolean(
    prefetchedCard && String(prefetchedCard.storycard_id) === String(id)
  );
  const hasFullPrefetch = Boolean(
    matchesCurrentCard &&
      'stats' in prefetchedCard &&
      Array.isArray(prefetchedCard.effects)
  );

  const [card, setCard] = useState(() =>
    matchesCurrentCard
      ? {
          ...prefetchedCard,
          display_image_url:
            prefetchedCard.display_image_url ||
            getStoryCardImageUrl(prefetchedCard.image_url),
        }
      : null
  );
  const [stats, setStats] = useState(() =>
    hasFullPrefetch ? prefetchedCard.stats : null
  );
  const [effects, setEffects] = useState(() =>
    hasFullPrefetch ? prefetchedCard.effects : []
  );
  const [dictionary] = useState([]);
  const [friends, setFriends] = useState(() => cachedFriendsDetail || []);
  const [loading, setLoading] = useState(() => !hasFullPrefetch);
  const [detailReadyId, setDetailReadyId] = useState(() =>
    hasFullPrefetch ? String(id) : null
  );

  // State danh sách nhân vật có Spell Card (LW / AoE / ST) hưởng lợi nhất
  const [bestUsers, setBestUsers] = useState([]);
  const [bestUsersLoading, setBestUsersLoading] = useState(false);
  const [spellCategory, setSpellCategory] = useState('ALL');
  const [optMode, setOptMode] = useState('ZERO_BUFF');
  const [friendSearch, setFriendSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(friendSearch.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [friendSearch]);

  useEffect(() => {
    if (!id) return;

    let isMounted = true;
    const controller = new AbortController();
    const currentId = String(id);

    const loadFriendsIfNeeded = async (effectList) => {
      if (!hasAnyCharLockEffect(effectList)) return;
      if (cachedFriendsDetail) {
        if (isMounted) setFriends(cachedFriendsDetail);
        return;
      }

      try {
        const res = await friendService.getAll(controller.signal);
        if (isMounted && Array.isArray(res)) {
          cachedFriendsDetail = res;
          setFriends(res);
        }
      } catch (err) {
        if (isMounted && !isCanceledError(err)) {
          console.warn('Không thể tải danh sách nhân vật phụ trợ:', err);
        }
      }
    };

    const fetchDetailData = async () => {
      const canUseFullPrefetch = Boolean(
        prefetchedCard &&
          String(prefetchedCard.storycard_id) === currentId &&
          'stats' in prefetchedCard &&
          Array.isArray(prefetchedCard.effects)
      );

      if (canUseFullPrefetch) {
        setCard({
          ...prefetchedCard,
          display_image_url:
            prefetchedCard.display_image_url ||
            getStoryCardImageUrl(prefetchedCard.image_url),
        });
        setStats(prefetchedCard.stats);
        setEffects(prefetchedCard.effects);
        setLoading(false);
        setDetailReadyId(currentId);
        loadFriendsIfNeeded(prefetchedCard.effects);
        return;
      }

      setDetailReadyId(null);
      setLoading(true);
      setCard(
        prefetchedCard && String(prefetchedCard.storycard_id) === currentId
          ? {
              ...prefetchedCard,
              display_image_url:
                prefetchedCard.display_image_url ||
                getStoryCardImageUrl(prefetchedCard.image_url),
            }
          : null
      );
      setStats(null);
      setEffects([]);

      try {
        const [cardRes, statsRes, effectsRes] = await Promise.allSettled([
          storyCardService.getById(id, controller.signal),
          storyCardService.getStats(id, controller.signal),
          storyCardService.getEffects(id, controller.signal),
        ]);

        if (!isMounted || controller.signal.aborted) return;

        let cardFound = false;
        if (cardRes.status === 'fulfilled' && cardRes.value) {
          cardFound = true;
          setCard({
            ...cardRes.value,
            display_image_url: getStoryCardImageUrl(cardRes.value.image_url),
          });
        } else if (cardRes.status === 'rejected' && !isCanceledError(cardRes.reason)) {
          console.error('Lỗi API /storycards/:id:', cardRes.reason?.response?.data || cardRes.reason);
        }

        if (statsRes.status === 'fulfilled') {
          setStats(statsRes.value);
        } else if (statsRes.status === 'rejected' && !isCanceledError(statsRes.reason)) {
          console.error('Lỗi API /stats:', statsRes.reason?.response?.data || statsRes.reason);
        }

        let loadedEffects = [];
        if (effectsRes.status === 'fulfilled' && Array.isArray(effectsRes.value)) {
          loadedEffects = effectsRes.value;
          setEffects(loadedEffects);
        } else if (effectsRes.status === 'rejected' && !isCanceledError(effectsRes.reason)) {
          console.error('Lỗi API /effects:', effectsRes.reason?.response?.data || effectsRes.reason);
        }

        setLoading(false);
        if (cardFound) {
          setDetailReadyId(currentId);
          loadFriendsIfNeeded(loadedEffects);
        }
      } catch (error) {
        if (isMounted && !isCanceledError(error)) {
          console.error('Lỗi không xác định khi tải Story Card:', error);
          setLoading(false);
        }
      }
    };

    fetchDetailData();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [id, prefetchedCard]);

  useEffect(() => {
    if (!id || detailReadyId !== String(id)) return;

    const cacheKey = `${id}|${spellCategory}|${optMode}|${debouncedSearch}`;
    if (bestUsersCache.has(cacheKey)) {
      setBestUsers(bestUsersCache.get(cacheKey));
      setBestUsersLoading(false);
      return;
    }

    let isMounted = true;
    const controller = new AbortController();

    setBestUsersLoading(true);
    const timer = setTimeout(async () => {
      try {
        const data = await storyCardService.getBestUsers(
          id,
          {
            type: spellCategory,
            mode: optMode,
            search: debouncedSearch || undefined,
            limit: 24,
          },
          controller.signal
        );

        if (isMounted) {
          const results = Array.isArray(data?.results) ? data.results : [];
          setBestUsersCache(cacheKey, results);
          setBestUsers(results);
        }
      } catch (err) {
        if (isMounted && !isCanceledError(err)) {
          console.error('Lỗi tải danh sách nhân vật phù hợp Story Card:', err?.response?.data || err);
          setBestUsers([]);
        }
      } finally {
        if (isMounted) setBestUsersLoading(false);
      }
    }, 50);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [id, detailReadyId, spellCategory, optMode, debouncedSearch]);

  return {
    card,
    stats,
    effects,
    dictionary,
    friends,
    loading,
    bestUsers,
    bestUsersLoading,
    spellCategory,
    setSpellCategory,
    optMode,
    setOptMode,
    friendSearch,
    setFriendSearch,
  };
};