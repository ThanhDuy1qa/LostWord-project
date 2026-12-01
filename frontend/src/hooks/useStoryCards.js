import { useState, useEffect, useMemo, useDeferredValue, useCallback } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config/api';

export const useStoryCards = () => {
  const [cards, setCards] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedEffects, setSelectedEffects] = useState([]); // Mảng effect_code đang chọn lọc
  const [selectedRarity, setSelectedRarity] = useState('ALL'); // ALL | 5 | 4 | 3
  const [selectedType, setSelectedType] = useState('ALL'); // ALL | Attack | Defense | ...
  const [selectedTarget, setSelectedTarget] = useState('ALL'); // ALL | SELF | PARTY | ENEMY
  const [onlyLuck, setOnlyLuck] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const deferredSearchTerm = useDeferredValue(searchTerm);

  useEffect(() => {
    const controller = new AbortController();

    const fetchCards = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await axios.get(`${API_BASE_URL}/storycards`, {
          signal: controller.signal
        });

        const data = Array.isArray(res.data)
          ? res.data
          : (Array.isArray(res.data?.data) ? res.data.data : []);

        setCards(data);
      } catch (err) {
        if (axios.isCancel(err)) return;
        console.error('Lỗi lấy dữ liệu Story Card:', err);
        setError('Không thể tải danh sách Story Card.');
        setCards([]);
      } finally {
        setLoading(false);
      }
    };

    fetchCards();
    return () => controller.abort();
  }, []);

  // 🌟 Tự động gom nhóm danh sách Hiệu ứng và Type từ dữ liệu thực tế
  const filterOptions = useMemo(() => {
    const effectMap = new Map();
    const typeSet = new Set();

    cards.forEach((card) => {
      if (card.type) typeSet.add(card.type.trim());
      if (Array.isArray(card.effects)) {
        card.effects.forEach((eff) => {
          if (!eff.effect_code) return;
          if (!effectMap.has(eff.effect_code)) {
            effectMap.set(eff.effect_code, {
              code: eff.effect_code,
              name: eff.effect_name || eff.effect_code,
              group: eff.effect_group || 'Khác',
              icon: eff.icon_up_url || eff.icon_down_url || ''
            });
          }
        });
      }
    });

    // Nhóm hiệu ứng theo effect_group
    const groupedEffects = {};
    effectMap.forEach((item) => {
      if (!groupedEffects[item.group]) groupedEffects[item.group] = [];
      groupedEffects[item.group].push(item);
    });

    Object.values(groupedEffects).forEach((arr) =>
      arr.sort((a, b) => a.name.localeCompare(b.name))
    );

    return {
      groupedEffects,
      types: Array.from(typeSet).sort()
    };
  }, [cards]);

  // Bật / tắt chọn 1 hiệu ứng trong bộ lọc
  const toggleEffectFilter = useCallback((effectCode) => {
    setSelectedEffects((prev) =>
      prev.includes(effectCode)
        ? prev.filter((c) => c !== effectCode)
        : [...prev, effectCode]
    );
  }, []);

  // Xóa toàn bộ bộ lọc
  const resetFilters = useCallback(() => {
    setSearchTerm('');
    setSelectedEffects([]);
    setSelectedRarity('ALL');
    setSelectedType('ALL');
    setSelectedTarget('ALL');
    setOnlyLuck(false);
  }, []);

  const activeFilterCount =
    selectedEffects.length +
    (selectedRarity !== 'ALL' ? 1 : 0) +
    (selectedType !== 'ALL' ? 1 : 0) +
    (selectedTarget !== 'ALL' ? 1 : 0) +
    (onlyLuck ? 1 : 0);

  // 🌟 Lọc danh sách Story Cards kết hợp tất cả điều kiện
  const filteredCards = useMemo(() => {
    if (!Array.isArray(cards) || cards.length === 0) return [];

    const term = deferredSearchTerm.trim().toLowerCase();

    return cards.filter((card) => {
      // 1. Lọc theo tên
      if (term) {
        const cardName = (card.name || card.card_title || card.title || '').toLowerCase();
        if (!cardName.includes(term)) return false;
      }

      // 2. Lọc theo Rarity
      if (selectedRarity !== 'ALL' && Number(card.rarity) !== Number(selectedRarity)) {
        return false;
      }

      // 3. Lọc theo Type
      if (selectedType !== 'ALL' && (card.type || '').trim() !== selectedType) {
        return false;
      }

      // 4. Lọc theo Luck Card
      if (onlyLuck && !card.is_luck) {
        return false;
      }

      const cardEffects = Array.isArray(card.effects) ? card.effects : [];

      // 5. Lọc theo Target (SELF / PARTY / ENEMY)
      if (selectedTarget !== 'ALL') {
        const hasTarget = cardEffects.some(
          (e) => (e.target || '').toUpperCase() === selectedTarget
        );
        if (!hasTarget) return false;
      }

      // 6. Lọc theo Hiệu ứng (Phải chứa TẤT CẢ hiệu ứng đang chọn - AND)
      if (selectedEffects.length > 0) {
        const hasAllEffects = selectedEffects.every((reqCode) =>
          cardEffects.some((e) => e.effect_code === reqCode)
        );
        if (!hasAllEffects) return false;
      }

      return true;
    });
  }, [
    cards,
    deferredSearchTerm,
    selectedEffects,
    selectedRarity,
    selectedType,
    selectedTarget,
    onlyLuck
  ]);

  return {
    filteredCards,
    searchTerm,
    setSearchTerm,
    selectedEffects,
    toggleEffectFilter,
    selectedRarity,
    setSelectedRarity,
    selectedType,
    setSelectedType,
    selectedTarget,
    setSelectedTarget,
    onlyLuck,
    setOnlyLuck,
    resetFilters,
    activeFilterCount,
    filterOptions,
    loading,
    error
  };
};