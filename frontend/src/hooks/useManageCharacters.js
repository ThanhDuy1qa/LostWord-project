import { useState, useEffect, useMemo, useDeferredValue, useCallback } from 'react';
import axios from 'axios';
import { friendService } from '../services/friendService';
import { getFriendDisplayUrl } from '../utils/imageUtils';

const jsonModules = import.meta.glob('/src/data/data_characters/*.json', { eager: true });

// 1. Chuẩn hóa Universe: đồng bộ A10& <-> A10amp, giữ nguyên chữ số và dấu chấm (VD: A10.5)
const normUniverse = (u) => {
  return String(u || '')
    .trim()
    .toLowerCase()
    .replace(/&/g, 'amp')
    .replace(/[^a-z0-9.]/g, '');
};

// 2. Phân tích trực tiếp từ tên file JSON (VD: A6_Cirno_rebirth.json)
const JSON_CHAR_LIST = Object.keys(jsonModules).map((path) => {
  const fileName = path.split('/').pop().replace(/\.json$/i, '');
  const parts = fileName.split('_');

  const rawUniverse = parts[0] || '';
  const nameParts = parts.slice(1);
  let isRebirth = false;

  if (nameParts.length > 0 && nameParts[nameParts.length - 1].toLowerCase() === 'rebirth') {
    isRebirth = true;
    nameParts.pop();
  }

  const shortName = nameParts.join(' ');
  const displayName = isRebirth ? `${shortName} (Rebirth)` : shortName;

  return {
    key: fileName,
    universe: rawUniverse.replace(/amp$/i, '&'),
    normU: normUniverse(rawUniverse),
    name: displayName,
    cleanWords: shortName.toLowerCase().split(/\s+/).filter(Boolean),
    isRebirth,
  };
});

export const useManageCharacters = () => {
  const [characters, setCharacters] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL'); // ALL | NO_DETAILS | MISSING_IMAGE | INCOMPLETE
  const [missingRebirthFilter, setMissingRebirthFilter] = useState('ALL'); // ALL | NORMAL | REBIRTH
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const deferredSearchTerm = useDeferredValue(searchTerm);

  useEffect(() => {
    const controller = new AbortController();

    const fetchCharacters = async () => {
      try {
        setLoading(true);
        const data = await friendService.getAll(controller.signal);
        setCharacters(Array.isArray(data) ? data : []);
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

  // 3. Đối chiếu danh sách file JSON với dữ liệu bảng friend trong DB
  const missingInDbCharacters = useMemo(() => {
    if (!characters.length) return [];

    const dbByUniverse = new Map();

    characters.forEach((c) => {
      const u = normUniverse(c.universe || c.code);
      const rawName = String(c.name || '').toLowerCase();
      const isRebirth =
        Number(c.is_rebirth) === 1 ||
        c.is_rebirth === true ||
        /\(rebirth\)|\brebirth\b/i.test(rawName);

      const cleanDbWords = rawName
        .replace(/\(rebirth\)|\brebirth\b/gi, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);

      if (!dbByUniverse.has(u)) dbByUniverse.set(u, []);
      dbByUniverse.get(u).push({ words: cleanDbWords, isRebirth });
    });

    return JSON_CHAR_LIST.filter((item) => {
      // Lọc theo lựa chọn Rebirth / Bản thường
      if (missingRebirthFilter === 'REBIRTH' && !item.isRebirth) return false;
      if (missingRebirthFilter === 'NORMAL' && item.isRebirth) return false;

      const candidates = dbByUniverse.get(item.normU);
      if (!candidates) return true;

      // Khớp nếu cùng trạng thái Rebirth và mọi từ trong tên file JSON đều nằm trong tên DB
      const exists = candidates.some(
        (dbChar) =>
          dbChar.isRebirth === item.isRebirth &&
          item.cleanWords.every((w) => dbChar.words.includes(w))
      );

      return !exists;
    });
  }, [characters, missingRebirthFilter]);

  const showNotification = useCallback((msg) => {
    setMessage(msg);
    const timer = setTimeout(() => setMessage(''), 3000);
    return () => clearTimeout(timer);
  }, []);

  const handleDelete = useCallback(async (id, name) => {
    if (!window.confirm(`⚠️ Bạn có chắc chắn muốn xóa nhân vật "${name}" không? Hành động này không thể hoàn tác.`)) return;

    try {
      await friendService.delete(id);
      setCharacters((prev) => prev.filter((char) => char.friend_id !== id));
      showNotification(`✅ Đã xóa nhân vật "${name}" thành công.`);
    } catch (error) {
      showNotification('❌ Có lỗi xảy ra khi xóa nhân vật.');
    }
  }, [showNotification]);

  const handleOrderChangeLocal = useCallback((id, newOrder) => {
    setCharacters((prev) =>
      prev.map((char) =>
        char.friend_id === id ? { ...char, sort_order: isNaN(newOrder) ? '' : newOrder } : char
      )
    );
  }, []);

  const handleOrderBlur = useCallback(async (id, newOrder) => {
    const parsedOrder = parseInt(newOrder, 10);
    const finalOrder = isNaN(parsedOrder) ? 999 : parsedOrder;
    try {
      await friendService.updateOrder(id, finalOrder);
    } catch (error) {
      showNotification('❌ Không thể lưu thứ tự!');
    }
  }, [showNotification]);

  const filteredCharacters = useMemo(() => {
    if (!Array.isArray(characters) || characters.length === 0) return [];

    const term = deferredSearchTerm.trim().toLowerCase();
    const searchWords = term ? term.split(/\s+/).filter(Boolean) : [];

    return characters
      .filter((char) => {
        let matchesSearch = true;
        if (searchWords.length > 0) {
          const name = (char.name || '').toLowerCase();
          const universe = (char.universe || '').toLowerCase();
          const combined = `${name} ${universe}`;
          matchesSearch = searchWords.every((word) => combined.includes(word));
        }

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
      })
      .map((char) => ({
        ...char,
        display_image_url: getFriendDisplayUrl(char.image_url, char.universe, char.name),
      }));
  }, [characters, deferredSearchTerm, filterStatus]);

  return {
    searchTerm,
    setSearchTerm,
    filterStatus,
    setFilterStatus,
    missingRebirthFilter,
    setMissingRebirthFilter,
    loading,
    message,
    filteredCharacters,
    missingInDbCharacters,
    handleDelete,
    handleOrderChangeLocal,
    handleOrderBlur,
  };
};