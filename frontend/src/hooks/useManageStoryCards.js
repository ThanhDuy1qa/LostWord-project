import { useState, useEffect, useMemo, useCallback, useDeferredValue } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config/api';
import { getStoryCardImageUrl } from '../utils/storyCardUtils';

export const useManageStoryCards = () => {
  const [cards, setCards] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState('order'); // order | id | name
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  // 🌟 Trì hoãn từ khóa tìm kiếm giúp thao tác gõ mượt mà (React 18+)
  const deferredSearchTerm = useDeferredValue(searchTerm);

  // 🌟 Thêm AbortController dọn dẹp request khi component unmount
  useEffect(() => {
    const controller = new AbortController();

    const fetchCards = async () => {
      try {
        setLoading(true);
        const response = await axios.get(`${API_BASE_URL}/storycards`, {
          signal: controller.signal
        });
        setCards(Array.isArray(response.data) ? response.data : []);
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

  // Hàm hiển thị thông báo tự ẩn sau 3s
  const showNotification = useCallback((msg) => {
    setMessage(msg);
    const timer = setTimeout(() => setMessage(''), 3000);
    return () => clearTimeout(timer);
  }, []);

  // 🌟 Xóa thẻ và loại bỏ trực tiếp trên local state (không tải lại toàn bộ API)
  const handleDelete = useCallback(async (id, name) => {
    if (!window.confirm(`⚠️ Bạn có chắc chắn muốn xóa Story Card "${name}" không?`)) return;
    try {
      await axios.delete(`${API_BASE_URL}/storycards/${id}`);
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
      await axios.patch(`${API_BASE_URL}/storycards/${id}/order`, {
        sort_order: parsedOrder 
      });
    } catch (error) {
      showNotification('❌ Không thể lưu thứ tự!');
    }
  }, [showNotification]);

  // 🌟 Memoize logic Lọc, Sắp xếp và Chuẩn hóa URL ảnh
  const filteredCards = useMemo(() => {
    if (!Array.isArray(cards) || cards.length === 0) return [];

    const term = deferredSearchTerm.trim().toLowerCase();

    // 1. Lọc theo từ khóa
    const filtered = cards.filter(card => 
      (card.name || '').toLowerCase().includes(term) ||
      (card.type || '').toLowerCase().includes(term)
    );

    // 2. Sắp xếp mảng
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

    // 3. Chuẩn hóa URL ảnh đại diện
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