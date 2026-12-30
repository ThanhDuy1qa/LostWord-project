import { useState, useEffect, useMemo, useDeferredValue, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { friendService } from '../services/friendService';
import { getFriendDisplayUrl } from '../utils/imageUtils';

// Cache ở mức module để chuyển tab không gọi lại API
let cachedSearchIndex = null;
let pendingIndexPromise = null;
let lastIndexErrorTime = 0;
const ERROR_COOLDOWN_MS = 15000;

export const ELEMENT_OPTIONS = [
  'SUN', 'MOON', 'FIRE', 'WATER', 'WOOD', 'METAL', 'EARTH', 'STAR', 'NO'
];

export const ANOMALY_OPTIONS = [
  'BURN', 'POISON', 'PARALYZE', 'FREEZE', 'BLIND'
];

export const ANOMALY_TARGET_OPTIONS = [
  { value: 'ALL', label: 'Any Target' },
  { value: 'ENEMIES', label: 'All Enemies (AoE)' },
  { value: 'TARGET', label: 'Single Enemy' },
  { value: 'SELF', label: 'Self' },
  { value: 'ALLIES', label: 'Allies' },
];

export const useFriendSearch = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const [rawList, setRawList] = useState(() => cachedSearchIndex || []);
  const [loading, setLoading] = useState(() => !cachedSearchIndex);
  const [error, setError] = useState(null);

  // State bộ lọc (đọc khởi tạo từ URL)
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('q') || '');
  const [selectedRarity, setSelectedRarity] = useState(() => searchParams.get('rarity') || 'ALL');
  const [selectedRole, setSelectedRole] = useState(() => searchParams.get('role') || 'ALL');
  const [rebirthFilter, setRebirthFilter] = useState(() => searchParams.get('rebirth') || 'ALL'); // ALL | NORMAL | REBIRTH

  // Nguyên tố: ALL | LW (Last Word only)
  const [elementScope, setElementScope] = useState(() => searchParams.get('elScope') || 'ALL');
  const [selectedElements, setSelectedElements] = useState(() => {
    const el = searchParams.get('el');
    return el ? el.split(',').filter(Boolean) : [];
  });

  // Anomalies: mảng các key dạng "BURN:ENEMIES" hoặc "BURN:ALL"
  const [selectedAnomalies, setSelectedAnomalies] = useState(() => {
    const an = searchParams.get('anom');
    return an ? an.split(',').filter(Boolean) : [];
  });

  // 3 Slot điều kiện Effects / Abilities (Slot kết hợp AND, item trong Slot kết hợp OR)
  const [effectSlots, setEffectSlots] = useState(() => {
    const s1 = searchParams.get('s1');
    const s2 = searchParams.get('s2');
    const s3 = searchParams.get('s3');
    return [
      s1 ? s1.split(',').filter(Boolean) : [],
      s2 ? s2.split(',').filter(Boolean) : [],
      s3 ? s3.split(',').filter(Boolean) : [],
    ];
  });

  const [sortBy, setSortBy] = useState(() => searchParams.get('sort') || 'DEFAULT');
  const deferredSearchTerm = useDeferredValue(searchTerm);

  // 1. Fetch Search Index (chỉ gọi 1 lần, có cooldown chống 429)
  useEffect(() => {
    if (cachedSearchIndex) {
      setRawList(cachedSearchIndex);
      setLoading(false);
      return;
    }

    if (Date.now() - lastIndexErrorTime < ERROR_COOLDOWN_MS) {
      setLoading(false);
      return;
    }

    let isMounted = true;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    if (!pendingIndexPromise) {
      pendingIndexPromise = friendService
        .getSearchIndex(controller.signal)
        .then((data) => {
          const arr = Array.isArray(data) ? data : [];
          const normalized = arr.map((f) => ({
            ...f,
            display_image_url: getFriendDisplayUrl(f.image_url, f.universe, f.name),
            _effectsSet: new Set(Array.isArray(f.effects) ? f.effects : []),
            _abilitiesSet: new Set(Array.isArray(f.abilities) ? f.abilities : []),
            _anomaliesSet: new Set(Array.isArray(f.anomalies) ? f.anomalies : []),
            _elementsAllSet: new Set(Array.isArray(f.elements_all) ? f.elements_all : []),
            _elementsLwSet: new Set(Array.isArray(f.elements_lw) ? f.elements_lw : []),
            _searchText: String(f.search_text || '').toLowerCase(),
          }));
          cachedSearchIndex = normalized;
          lastIndexErrorTime = 0;
          return normalized;
        })
        .catch((err) => {
          if (!axios.isCancel(err)) {
            lastIndexErrorTime = Date.now();
          }
          throw err;
        })
        .finally(() => {
          pendingIndexPromise = null;
        });
    }

    pendingIndexPromise
      .then((data) => {
        if (isMounted) {
          setRawList(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted && !axios.isCancel(err)) {
          console.error('Lỗi tải dữ liệu tìm kiếm nhân vật:', err);
          setError('Không thể tải dữ liệu lọc nhân vật.');
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Đồng bộ Filter lên URL (chỉ gọi setSearchParams khi URL thực sự thay đổi)
  useEffect(() => {
    const next = new URLSearchParams();
    if (searchTerm.trim()) next.set('q', searchTerm.trim());
    if (selectedRarity !== 'ALL') next.set('rarity', selectedRarity);
    if (selectedRole !== 'ALL') next.set('role', selectedRole);
    if (rebirthFilter !== 'ALL') next.set('rebirth', rebirthFilter);
    if (elementScope !== 'ALL') next.set('elScope', elementScope);
    if (selectedElements.length > 0) next.set('el', selectedElements.join(','));
    if (selectedAnomalies.length > 0) next.set('anom', selectedAnomalies.join(','));
    if (effectSlots[0]?.length > 0) next.set('s1', effectSlots[0].join(','));
    if (effectSlots[1]?.length > 0) next.set('s2', effectSlots[1].join(','));
    if (effectSlots[2]?.length > 0) next.set('s3', effectSlots[2].join(','));
    if (sortBy !== 'DEFAULT') next.set('sort', sortBy);

    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
  }, [
    searchTerm,
    selectedRarity,
    selectedRole,
    rebirthFilter,
    elementScope,
    selectedElements,
    selectedAnomalies,
    effectSlots,
    sortBy,
    searchParams,
    setSearchParams,
  ]);

  // 3. Tự động lấy danh sách Rarity, Role, Effect/Ability có thật trong Database
  const filterOptions = useMemo(() => {
    const rarities = new Set();
    const roles = new Set();
    const effectCodes = new Set();
    const abilityCodes = new Set();

    for (const f of rawList) {
      if (f.rarity_code) rarities.add(f.rarity_code);
      if (f.role) roles.add(f.role);
      if (Array.isArray(f.effects)) {
        for (const e of f.effects) {
          // Chỉ lấy mã gốc (bỏ các hậu tố :UP, :ALLIES để UI gọn)
          if (!e.includes(':')) effectCodes.add(e);
        }
      }
      if (Array.isArray(f.abilities)) {
        for (const a of f.abilities) abilityCodes.add(a);
      }
    }

    return {
      rarities: Array.from(rarities).sort(),
      roles: Array.from(roles).sort(),
      effectCodes: Array.from(effectCodes).sort(),
      abilityCodes: Array.from(abilityCodes).sort(),
    };
  }, [rawList]);

  // 4. Các hàm thao tác filter
  const toggleElement = useCallback((el) => {
    const upper = String(el).toUpperCase();
    setSelectedElements((prev) =>
      prev.includes(upper) ? prev.filter((item) => item !== upper) : [...prev, upper]
    );
  }, []);

  const toggleAnomaly = useCallback((type, target = 'ALL') => {
    const key = `${type.toUpperCase()}:${target.toUpperCase()}`;
    setSelectedAnomalies((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  }, []);

  const removeAnomaly = useCallback((key) => {
    setSelectedAnomalies((prev) => prev.filter((item) => item !== key));
  }, []);

  const toggleEffectInSlot = useCallback((slotIndex, code) => {
    const upper = String(code).toUpperCase();
    setEffectSlots((prev) => {
      const updated = prev.map((items) => [...items]);
      const current = updated[slotIndex] || [];
      if (current.includes(upper)) {
        updated[slotIndex] = current.filter((c) => c !== upper);
      } else {
        updated[slotIndex] = [...current, upper];
      }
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
    setSelectedRarity('ALL');
    setSelectedRole('ALL');
    setRebirthFilter('ALL');
    setElementScope('ALL');
    setSelectedElements([]);
    setSelectedAnomalies([]);
    setEffectSlots([[], [], []]);
    setSortBy('DEFAULT');
  }, []);

  // 5. Thực hiện lọc toàn bộ danh sách (0ms trên RAM)
  const filteredFriends = useMemo(() => {
    if (rawList.length === 0) return [];

    const words = deferredSearchTerm.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const activeSlots = effectSlots.filter((slot) => slot.length > 0);

    const results = rawList.filter((f) => {
      // Text search trên toàn bộ detail (name, universe, tag, spell title, killer, condition...)
      if (words.length > 0 && !words.every((w) => f._searchText.includes(w))) {
        return false;
      }

      if (selectedRarity !== 'ALL' && f.rarity_code !== selectedRarity) return false;
      if (selectedRole !== 'ALL' && f.role !== selectedRole) return false;

      if (rebirthFilter === 'NORMAL' && Number(f.is_rebirth) === 1) return false;
      if (rebirthFilter === 'REBIRTH' && Number(f.is_rebirth) !== 1) return false;

      // Filter Nguyên tố (AND: phải có đủ các nguyên tố đã chọn)
      if (selectedElements.length > 0) {
        const elSet = elementScope === 'LW' ? f._elementsLwSet : f._elementsAllSet;
        if (!selectedElements.every((el) => elSet.has(el))) return false;
      }

      // Filter Anomalies (AND: phải thỏa mãn từng anomaly + target đã chọn)
      if (selectedAnomalies.length > 0) {
        const matchAllAnoms = selectedAnomalies.every((req) => {
          const [reqType, reqTarget = 'ALL'] = req.split(':');
          if (reqTarget !== 'ALL') {
            return f._anomaliesSet.has(`${reqType}:${reqTarget}`);
          }
          // Nếu target === 'ALL', khớp bất kỳ target nào của loại anomaly đó
          for (const entry of f._anomaliesSet) {
            if (entry.startsWith(`${reqType}:`)) return true;
          }
          return false;
        });
        if (!matchAllAnoms) return false;
      }

      // Filter 3 Slot Effect / Ability (AND giữa các Slot, OR trong cùng 1 Slot)
      if (activeSlots.length > 0) {
        const matchAllSlots = activeSlots.every((slotCodes) =>
          slotCodes.some((code) => f._effectsSet.has(code) || f._abilitiesSet.has(code))
        );
        if (!matchAllSlots) return false;
      }

      return true;
    });

    if (sortBy === 'NAME_ASC') {
      return [...results].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    }
    if (sortBy === 'NAME_DESC') {
      return [...results].sort((a, b) => String(b.name || '').localeCompare(String(a.name || '')));
    }
    if (sortBy === 'ID_DESC') {
      return [...results].sort((a, b) => Number(b.friend_id || 0) - Number(a.friend_id || 0));
    }

    return results;
  }, [
    rawList,
    deferredSearchTerm,
    selectedRarity,
    selectedRole,
    rebirthFilter,
    elementScope,
    selectedElements,
    selectedAnomalies,
    effectSlots,
    sortBy,
  ]);

  const activeFilterCount =
    (selectedRarity !== 'ALL' ? 1 : 0) +
    (selectedRole !== 'ALL' ? 1 : 0) +
    (rebirthFilter !== 'ALL' ? 1 : 0) +
    selectedElements.length +
    selectedAnomalies.length +
    effectSlots.flat().length;

  return {
    filteredFriends,
    totalCount: rawList.length,
    searchTerm,
    setSearchTerm,
    selectedRarity,
    setSelectedRarity,
    selectedRole,
    setSelectedRole,
    rebirthFilter,
    setRebirthFilter,
    elementScope,
    setElementScope,
    selectedElements,
    toggleElement,
    selectedAnomalies,
    toggleAnomaly,
    removeAnomaly,
    effectSlots,
    toggleEffectInSlot,
    clearSlot,
    sortBy,
    setSortBy,
    resetFilters,
    activeFilterCount,
    filterOptions,
    loading,
    error,
  };
};