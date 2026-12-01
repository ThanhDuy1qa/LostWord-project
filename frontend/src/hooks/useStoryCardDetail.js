import { useState, useEffect } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import axios from 'axios';
import { getStoryCardImageUrl } from '../utils/storyCardUtils';
import { API_BASE_URL } from '../config/api';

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
  const [loading, setLoading] = useState(!prefetchedCard);

  useEffect(() => {
    let isMounted = true;

    const fetchDetailData = async () => {
      try {
        if (!prefetchedCard) setLoading(true);

        // Dùng Promise.allSettled để 1 API lỗi (500) không làm sập cả trang
        const [cardRes, statsRes, effectsRes, dictRes] = await Promise.allSettled([
          axios.get(`${API_BASE_URL}/storycards/${id}`),
          axios.get(`${API_BASE_URL}/storycards/${id}/stats`),
          axios.get(`${API_BASE_URL}/storycards/${id}/effects`),
          axios.get(`${API_BASE_URL}/storycards/dictionary/effects`)
        ]);

        if (!isMounted) return;

        if (cardRes.status === 'fulfilled' && cardRes.value?.data) {
          setCard({
            ...cardRes.value.data,
            display_image_url: getStoryCardImageUrl(cardRes.value.data.image_url)
          });
        } else if (cardRes.status === 'rejected') {
          console.error('Lỗi API /storycards/:id:', cardRes.reason?.response?.data || cardRes.reason);
        }

        if (statsRes.status === 'fulfilled') {
          setStats(statsRes.value.data);
        } else {
          console.error('Lỗi API /stats:', statsRes.reason?.response?.data || statsRes.reason);
        }

        if (effectsRes.status === 'fulfilled' && Array.isArray(effectsRes.value?.data)) {
          setEffects(effectsRes.value.data);
        } else if (effectsRes.status === 'rejected') {
          console.error('Lỗi API /effects:', effectsRes.reason?.response?.data || effectsRes.reason);
        }

        if (dictRes.status === 'fulfilled') {
          setDictionary(dictRes.value.data);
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
    };
  }, [id, prefetchedCard]);

  return { card, stats, effects, dictionary, loading };
};