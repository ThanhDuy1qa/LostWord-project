import { useState, useEffect, useMemo, useCallback, useDeferredValue } from 'react';
import axios from 'axios';
import { storyCardService } from '../services/storyCardService';
import { getStoryCardImageUrl } from '../utils/imageUtils';

export const useManageStoryCards = () => {
  const [cards, setCards] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState('order'); // order | id | name
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const deferredSearchTerm = useDeferredValue(searchTerm);

  useEffect(() => {
    const controller = new AbortController();

    const fetchCards = async () => {
      try {
        setLoading(true);
        const data = await storyCardService.getAll(controller.signal);
        setCards(Array.isArray(data) ? data : []);
      } catch (error) {
        if (axios.isCancel(error)) return;
        setMessage('❌ Không thể tải danh sách Story Card.');
      } finally {
        setLoading(false);
      }
    };

    fetchCards();
    return () => controller.abort();
  }, []);

  const showNotification = useCallback((msg) => {
    setMessage(msg);
    const timer = setTimeout(() => setMessage(''), 3000);
    return () => clearTimeout(timer);
  }, []);

  const handleDelete = useCallback(async (id, name) => {
    if (!window.confirm(`⚠️ Bạn có chắc chắn muốn xóa Story Card "${name}" không?`)) return;
    try {
      await storyCardService.delete(id);
      setCards(prev => prev.filter(card => card.storycard_id !== id));
      showNotification(`✅ Đã xóa thẻ "${name}" thành công.`);
    } catch (error) {
      showNotification('❌ Có lỗi xảy ra khi xóa thẻ.');
    }
  }, [showNotification]);

  const handleOrderChangeLocal = useCallback((id, newOrder) => {
    setCards(prev => prev.map(card => 
      card.storycard_id === id ? { ...card, sort_order: isNaN(newOrder) ? '' : newOrder } : card
    ));
  }, []);

  const handleOrderBlur = useCallback(async (id, newOrder) => {
    const parsedOrder = newOrder === '' ? 999 : (Number(newOrder) ?? 999);
    try {
      await storyCardService.updateOrder(id, parsedOrder);
    } catch (error) {
      showNotification('❌ Không thể lưu thứ tự!');
    }
  }, [showNotification]);

  const filteredCards = useMemo(() => {
    if (!Array.isArray(cards) || cards.length === 0) return [];

    const term = deferredSearchTerm.trim().toLowerCase();

    const filtered = cards.filter(card => 
      (card.name || '').toLowerCase().includes(term) ||
      (card.type || '').toLowerCase().includes(term)
    );

    filtered.sort((a, b) => {
      if (sortOption === 'id') {
        return a.storycard_id - b.storycard_id;
      } else if (sortOption === 'name') {
        return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' });
      } else { 
        const orderA = a.sort_order ?? 999;
        const orderB = b.sort_order ?? 999;
        if (orderA === orderB) {
          return a.storycard_id - b.storycard_id; 
        }
        return orderA - orderB; 
      }
    });

    return filtered.map(card => ({
      ...card,
      display_image_url: getStoryCardImageUrl(card.image_url)
    }));
  }, [cards, deferredSearchTerm, sortOption]);

  return {
    searchTerm, setSearchTerm, 
    sortOption, setSortOption, 
    loading, message, 
    filteredCards,
    handleDelete, handleOrderChangeLocal, handleOrderBlur
  };
};