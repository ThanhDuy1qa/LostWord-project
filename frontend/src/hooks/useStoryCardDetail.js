import { useState, useEffect } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { storyCardService } from '../services/storyCardService';
import { friendService } from '../services/friendService';
import { getStoryCardImageUrl } from '../utils/imageUtils';

export const useStoryCardDetail = () => {
  const { id } = useParams();
  const location = useLocation();
  const prefetchedCard = location.state?.card || null;

  const [card, setCard] = useState(
    prefetchedCard
      ? { ...prefetchedCard, display_image_url: getStoryCardImageUrl(prefetchedCard.image_url) }
      : null
  );
  const [stats, setStats] = useState(null);
  const [effects, setEffects] = useState(prefetchedCard?.effects || []);
  const [dictionary, setDictionary] = useState([]);
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(!prefetchedCard);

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
    let isMounted = true;
    const controller = new AbortController();

    const fetchDetailData = async () => {
      try {
        if (!prefetchedCard) setLoading(true);

        const [cardRes, statsRes, effectsRes, dictRes, friendsRes] = await Promise.allSettled([
          storyCardService.getById(id, controller.signal),
          storyCardService.getStats(id, controller.signal),
          storyCardService.getEffects(id, controller.signal),
          storyCardService.getEffectDictionary(controller.signal),
          friendService.getAll(controller.signal)
        ]);

        if (!isMounted) return;

        if (cardRes.status === 'fulfilled' && cardRes.value) {
          setCard({
            ...cardRes.value,
            display_image_url: getStoryCardImageUrl(cardRes.value.image_url)
          });
        } else if (cardRes.status === 'rejected') {
          console.error('Lỗi API /storycards/:id:', cardRes.reason?.response?.data || cardRes.reason);
        }

        if (statsRes.status === 'fulfilled') {
          setStats(statsRes.value);
        } else {
          console.error('Lỗi API /stats:', statsRes.reason?.response?.data || statsRes.reason);
        }

        if (effectsRes.status === 'fulfilled' && Array.isArray(effectsRes.value)) {
          setEffects(effectsRes.value);
        } else if (effectsRes.status === 'rejected') {
          console.error('Lỗi API /effects:', effectsRes.reason?.response?.data || effectsRes.reason);
        }

        if (dictRes.status === 'fulfilled') {
          setDictionary(dictRes.value);
        }

        if (friendsRes.status === 'fulfilled' && Array.isArray(friendsRes.value)) {
          setFriends(friendsRes.value);
        }
      } catch (error) {
        console.error('Lỗi không xác định khi tải Story Card:', error);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    if (id) fetchDetailData();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [id, prefetchedCard]);

  useEffect(() => {
    if (!id) return;

    let isMounted = true;
    const controller = new AbortController();

    const fetchBestUsers = async () => {
      try {
        setBestUsersLoading(true);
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
          setBestUsers(Array.isArray(data?.results) ? data.results : []);
        }
      } catch (err) {
        if (isMounted && err.name !== 'CanceledError' && err.name !== 'AbortError') {
          console.error('Lỗi tải danh sách nhân vật phù hợp Story Card:', err?.response?.data || err);
          setBestUsers([]);
        }
      } finally {
        if (isMounted) setBestUsersLoading(false);
      }
    };

    fetchBestUsers();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [id, spellCategory, optMode, debouncedSearch]);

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