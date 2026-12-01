import { useState, useEffect, useMemo, useDeferredValue, useCallback } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config/api';

export const useManageCharacters = () => {
  const [characters, setCharacters] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL'); // ALL | NO_DETAILS | MISSING_IMAGE | INCOMPLETE
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  // 🌟 Trì hoãn từ khóa tìm kiếm giúp thao tác gõ mượt mà (React 18+)
  const deferredSearchTerm = useDeferredValue(searchTerm);

  // 🌟 Bổ sung AbortController dọn dẹp request khi rời trang
  useEffect(() => {
    const controller = new AbortController();

    const fetchCharacters = async () => {
      try {
        setLoading(true);
        const response = await axios.get(`${API_BASE_URL}/friends`, {
          signal: controller.signal
        });
        setCharacters(Array.isArray(response.data) ? response.data : []);
      } catch (error) {
        if (axios.isCancel(error)) return;
        setMessage('❌ Không thể tải danh sách nhân vật.');
      } finally {
        setLoading(false);
      }
    };

    fetchCharacters();
    return () => controller.abort();
  }, []);

  // Hàm hiển thị thông báo và tự động ẩn sau 3 giây
  const showNotification = useCallback((msg) => {
    setMessage(msg);
    const timer = setTimeout(() => setMessage(''), 3000);
    return () => clearTimeout(timer);
  }, []);

  // 🌟 Xóa nhân vật và cập nhật trực tiếp local state (Không gọi lại API nạp lại danh sách)
  const handleDelete = useCallback(async (id, name) => {
    if (!window.confirm(`⚠️ Bạn có chắc chắn muốn xóa nhân vật "${name}" không? Hành động này không thể hoàn tác.`)) return;
    
    try {
      await axios.delete(`${API_BASE_URL}/friends/${id}`);
      setCharacters(prev => prev.filter(char => char.friend_id !== id));
      showNotification(`✅ Đã xóa nhân vật "${name}" thành công.`);
    } catch (error) {
      showNotification('❌ Có lỗi xảy ra khi xóa nhân vật.');
    }
  }, [showNotification]);

  const handleOrderChangeLocal = useCallback((id, newOrder) => {
    setCharacters(prev => prev.map(char => 
      char.friend_id === id ? { ...char, sort_order: isNaN(newOrder) ? '' : newOrder } : char
    ));
  }, []);

  const handleOrderBlur = useCallback(async (id, newOrder) => {
    const parsedOrder = parseInt(newOrder, 10);
    const finalOrder = isNaN(parsedOrder) ? 999 : parsedOrder;
    try {
      await axios.patch(`${API_BASE_URL}/friends/${id}/order`, { sort_order: finalOrder }); 
    } catch (error) {
      showNotification('❌ Không thể lưu thứ tự!');
    }
  }, [showNotification]);

  // 🌟 Memoize logic lọc nâng cao (Hỗ trợ tìm đa từ khóa rời rạc)
  const filteredCharacters = useMemo(() => {
    if (!Array.isArray(characters) || characters.length === 0) return [];

    const term = deferredSearchTerm.trim().toLowerCase();
    const searchWords = term ? term.split(/\s+/).filter(Boolean) : [];

    return characters.filter(char => {
      // 1. Kiểm tra từ khóa tìm kiếm
      let matchesSearch = true;
      if (searchWords.length > 0) {
        const name = (char.name || '').toLowerCase();
        const universe = (char.universe || '').toLowerCase();
        const combined = `${name} ${universe}`;
        matchesSearch = searchWords.every(word => combined.includes(word));
      }

      // 2. Kiểm tra bộ lọc trạng thái
      const missingImg = !char.image_url || char.image_url.trim() === '';
      const missingUniverse = !char.universe || char.universe.trim() === '';
      const missingRole = !char.role || char.role.trim() === '';
      const missingDetails = !char.has_details;
      const incomplete = missingImg || missingUniverse || missingRole || missingDetails;

      let matchesFilter = true;
      if (filterStatus === 'NO_DETAILS') matchesFilter = missingDetails;
      else if (filterStatus === 'MISSING_IMAGE') matchesFilter = missingImg;
      else if (filterStatus === 'INCOMPLETE') matchesFilter = incomplete;

      return matchesSearch && matchesFilter;
    });
  }, [characters, deferredSearchTerm, filterStatus]);

  return {
    searchTerm, setSearchTerm,
    filterStatus, setFilterStatus,
    loading, message, filteredCharacters,
    handleDelete, handleOrderChangeLocal, handleOrderBlur
  };
};