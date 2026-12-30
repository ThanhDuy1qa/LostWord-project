import React, { useState, useEffect, useRef, useMemo, startTransition } from 'react';
import StoryCardItem from '../components/StoryCardItem';
import {
  useStoryCards,
  parseEffectFilterKey
} from '../hooks/useStoryCards';

const ITEMS_PER_BATCH = 36;

const SORT_STAT_OPTIONS = [
  { value: 'NONE', label: 'Stat: None' },
  { value: 'yang_atk', label: 'Stat: Yang ATK' },
  { value: 'yin_atk', label: 'Stat: Yin ATK' },
  { value: 'yang_def', label: 'Stat: Yang DEF' },
  { value: 'yin_def', label: 'Stat: Yin DEF' },
  { value: 'hp', label: 'Stat: HP' },
  { value: 'agility', label: 'Stat: Agility' },
];

const BASE_SORT_OPTIONS = [
  { value: 'ID_DESC', label: 'Newest (ID ↓)' },
  { value: 'ID_ASC', label: 'Oldest (ID ↑)' },
  { value: 'RARITY_DESC', label: 'Rarity (5★ → 3★)' },
  { value: 'NAME_ASC', label: 'Name (A → Z)' },
];

const StoryCardList = () => {
  const {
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
  } = useStoryCards();

  const [viewMode, setViewMode] = useState('grid');
  // Vị trí slot đang mở bảng lưới chọn nhiều hiệu ứng OR (0, 1, 2 hoặc null)
  const [activeSlotPicker, setActiveSlotPicker] = useState(null);
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_BATCH);
  const loadMoreRef = useRef(null);

  const selectedEffectCodes = useMemo(
    () => selectedEffects.map((k) => parseEffectFilterKey(k).code),
    [selectedEffects]
  );

  // Tự động chuyển sang chế độ xem chi tiết khi tìm kiếm, lọc hoặc sắp xếp theo Stat/Turn
  useEffect(() => {
    if (
      searchTerm.trim() !== '' ||
      activeFilterCount > 0 ||
      sortByTurn ||
      sortStat !== 'NONE'
    ) {
      setViewMode('detailed');
    }
  }, [searchTerm, activeFilterCount, sortByTurn, sortStat]);

  useEffect(() => {
    setVisibleCount(ITEMS_PER_BATCH);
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
    viewMode
  ]);

  useEffect(() => {
    const loadMore = () => {
      startTransition(() => {
        setVisibleCount((prev) =>
          prev < filteredCards.length ? prev + ITEMS_PER_BATCH : prev
        );
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: '1200px' }
    );

    const currentTarget = loadMoreRef.current;
    if (currentTarget) observer.observe(currentTarget);

    const handleScroll = () => {
      if (
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 1000
      ) {
        loadMore();
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      if (currentTarget) observer.unobserve(currentTarget);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [filteredCards.length]);

  const displayedCards = filteredCards.slice(0, visibleCount);
  const hasMore = visibleCount < filteredCards.length;

  return (
    <div className="min-h-screen bg-[#0D0C0B] text-[#EDE6D6] p-4 sm:p-6">
      <div className="max-w-[1440px] mx-auto space-y-5">
        
        {/* Page Header */}
        <div className="text-center space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#E6C78A] font-serif uppercase tracking-widest">
            Story Cards
          </h1>
          <p className="text-xs text-[#9E917A] font-sans tabular-nums">
            {loading
              ? 'Loading...'
              : `Showing ${displayedCards.length} / ${filteredCards.length} entries`}
          </p>
        </div>

        {/* Toolbar */}
        <div className="bg-[#141210] border border-[#453C31] rounded-xl p-3.5 sm:p-4 space-y-3.5 shadow-xl">
          
          {/* Row 1: Search Card Name + Sort + Reset + View Mode */}
          <div className="flex flex-wrap gap-2.5 items-center justify-between">
            <div className="relative flex-1 min-w-[220px]">
              <svg
                className="w-4 h-4 text-[#9E917A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
              </svg>
              <input
                type="text"
                placeholder="Search Story Card by name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-[#1C1A17] border border-[#4D4337] focus:border-[#C8A464] text-[#EDE6D6] placeholder-[#8A7E6B] text-sm rounded-lg pl-10 pr-9 py-2 outline-none transition-colors"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  title="Clear search"
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-[#9E917A] hover:text-[#EDE6D6]"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1.5 bg-[#1B1814] border border-[#453C31] rounded-lg px-2.5 py-1.5 text-xs">
                <span className="text-[#B5A58A] font-serif font-semibold text-[11px] uppercase tracking-wider px-1">
                  Sort:
                </span>

                <button
                  type="button"
                  onClick={() => setSortByValue((prev) => !prev)}
                  title="Ưu tiên tổng % / cấp độ cao nhất theo lựa chọn"
                  className={`px-2.5 py-1 rounded border transition-colors ${
                    sortByValue
                      ? 'bg-[#2E261A] text-[#E6C78A] border-[#C8A464] font-semibold'
                      : 'bg-[#141210] text-[#9E917A] border-[#383027] hover:text-[#EDE6D6] hover:border-[#594B38]'
                  }`}
                >
                  Highest %
                </button>

                <button
                  type="button"
                  onClick={() => setSortByTurn((prev) => !prev)}
                  title="Ưu tiên số lượt (Turn) dài nhất (không có turn để dưới)"
                  className={`px-2.5 py-1 rounded border transition-colors ${
                    sortByTurn
                      ? 'bg-[#2E261A] text-[#E6C78A] border-[#C8A464] font-semibold'
                      : 'bg-[#141210] text-[#9E917A] border-[#383027] hover:text-[#EDE6D6] hover:border-[#594B38]'
                  }`}
                >
                  Turn ↓
                </button>

                <select
                  value={sortStat}
                  onChange={(e) => setSortStat(e.target.value)}
                  title="Sắp xếp theo Stat cao nhất (không có để dưới)"
                  aria-label="Sort by Stat"
                  className={`rounded border px-2.5 py-1 outline-none cursor-pointer transition-colors ${
                    sortStat !== 'NONE'
                      ? 'bg-[#2E261A] text-[#E6C78A] border-[#C8A464] font-semibold'
                      : 'bg-[#141210] text-[#DFD5C0] border-[#383027] hover:border-[#594B38]'
                  }`}
                >
                  {SORT_STAT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="bg-[#181512] text-[#EDE6D6]">
                      {opt.label}
                    </option>
                  ))}
                </select>

                <select
                  value={baseSort}
                  onChange={(e) => setBaseSort(e.target.value)}
                  title="Thứ tự mặc định phụ"
                  aria-label="Base Sort Order"
                  className="bg-[#141210] border border-[#383027] hover:border-[#594B38] focus:border-[#C8A464] text-[#DFD5C0] rounded px-2.5 py-1 outline-none cursor-pointer"
                >
                  {BASE_SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="bg-[#181512] text-[#EDE6D6]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {(activeFilterCount > 0 || searchTerm || isCustomSortActive) && (
                <button
                  type="button"
                  onClick={() => {
                    resetFilters();
                    setActiveSlotPicker(null);
                  }}
                  title="Reset All Filters & Sort"
                  className="px-2.5 py-2 rounded-lg text-xs font-medium text-[#DFD5C0] bg-[#1C1A17] hover:bg-[#29241E] border border-[#4D4337] hover:border-[#8C734B] transition-colors flex items-center gap-1.5"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  <span className="hidden sm:inline">Reset</span>
                </button>
              )}

              <div className="flex rounded-lg overflow-hidden border border-[#4D4337] bg-[#1C1A17]">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Grid View"
                  aria-label="Grid View"
                  className={`p-2 transition-colors flex items-center justify-center ${
                    viewMode === 'grid'
                      ? 'bg-[#C8A464] text-[#0D0C0B]'
                      : 'text-[#A89A82] hover:text-[#EDE6D6]'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('detailed')}
                  title="Detailed View (With Effects)"
                  aria-label="Detailed View (With Effects)"
                  className={`p-2 transition-colors flex items-center justify-center ${
                    viewMode === 'detailed'
                      ? 'bg-[#C8A464] text-[#0D0C0B]'
                      : 'text-[#A89A82] hover:text-[#EDE6D6]'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          {/* Row 2: Rarity & Card Type Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#29231C] text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {/* Rarity */}
              <div className="flex items-center rounded-md overflow-hidden border border-[#453C31] bg-[#1C1A17]">
                {['ALL', '5', '4', '3'].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedRarity(r)}
                    className={`px-2.5 py-1 font-sans tabular-nums transition-colors ${
                      selectedRarity === r
                        ? 'bg-[#C8A464] text-[#0D0C0B] font-bold'
                        : 'text-[#DFD5C0] hover:bg-[#29241E]'
                    }`}
                  >
                    {r === 'ALL' ? 'All ★' : `${r}★`}
                  </button>
                ))}
              </div>

              {/* Card Types */}
              <div className="flex items-center rounded-md overflow-hidden border border-[#453C31] bg-[#1C1A17]">
                <button
                  type="button"
                  onClick={() => setIncludeNormal((prev) => !prev)}
                  className={`px-2.5 py-1 font-serif transition-colors ${
                    includeNormal
                      ? 'bg-[#2E261A] text-[#E6C78A] font-semibold'
                      : 'text-[#7D7261] hover:text-[#DFD5C0]'
                  }`}
                >
                  Normal
                </button>
                <button
                  type="button"
                  onClick={() => setIncludeLuck((prev) => !prev)}
                  className={`px-2.5 py-1 font-serif border-x border-[#453C31] transition-colors ${
                    includeLuck
                      ? 'bg-[#2E261A] text-[#E6C78A] font-semibold'
                      : 'text-[#7D7261] hover:text-[#DFD5C0]'
                  }`}
                >
                  Luck
                </button>
                <button
                  type="button"
                  onClick={() => setIncludeCharLock((prev) => !prev)}
                  className={`px-2.5 py-1 font-serif transition-colors ${
                    includeCharLock
                      ? 'bg-[#2E261A] text-[#E6C78A] font-semibold'
                      : 'text-[#7D7261] hover:text-[#DFD5C0]'
                  }`}
                >
                  Char Lock
                </button>
              </div>
            </div>
          </div>

          {/* Row 3: PROMINENT EFFECT FILTER SLOTS CONTAINER */}
          <div className="bg-[#1A1611] border border-[#6E5836] rounded-xl p-3 space-y-2.5 shadow-inner">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <svg
                  className="w-4 h-4 text-[#C8A464] shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2.2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
                  />
                </svg>
                <span className="text-xs font-serif font-bold uppercase tracking-wider text-[#E6C78A]">
                  Effect Conditions
                </span>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full font-sans font-bold tabular-nums ${
                    activeEffectGroups.length > 0
                      ? 'bg-[#C8A464] text-[#0D0C0B]'
                      : 'bg-[#262018] text-[#A89A82] border border-[#453C31]'
                  }`}
                >
                  {activeEffectGroups.length}/3 Active
                </span>
              </div>

              <span className="text-[11px] text-[#B5A58A]">
                Slots combine with <strong className="text-[#E6C78A]">AND</strong> • Items inside each slot match <strong className="text-[#E6C78A]">OR</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
              {effectSlots.map((slotItems, idx) => {
                const isPickingThisSlot = activeSlotPicker === idx;
                const hasItems = slotItems.length > 0;

                if (!hasItems) {
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setActiveSlotPicker((prev) => (prev === idx ? null : idx))
                      }
                      className={`min-h-[48px] px-3.5 py-2.5 rounded-lg border text-xs flex items-center justify-between transition-all ${
                        isPickingThisSlot
                          ? 'bg-[#2E2519] border-[#E6C78A] text-[#E6C78A] font-semibold ring-2 ring-[#C8A464]/35'
                          : 'bg-[#141210] border-[#594932] border-dashed text-[#DFD5C0] hover:bg-[#211C15] hover:border-[#C8A464]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 font-medium">
                        <span className="w-5 h-5 rounded-full bg-[#2E261A] border border-[#8C734B] text-[#E6C78A] flex items-center justify-center font-bold text-xs">
                          +
                        </span>
                        <span>Condition {idx + 1}</span>
                      </span>
                      <span className="text-[11px] font-semibold text-[#C8A464]">
                        {isPickingThisSlot ? 'Selecting...' : 'Select Effect'}
                      </span>
                    </button>
                  );
                }

                return (
                  <div
                    key={idx}
                    className={`min-h-[48px] p-2.5 rounded-lg border flex flex-col justify-between gap-2 text-xs transition-all ${
                      isPickingThisSlot
                        ? 'bg-[#2E2417] border-[#E6C78A] ring-2 ring-[#C8A464]/45 shadow-lg'
                        : 'bg-[#231D14] border-[#C8A464] shadow-[0_0_15px_rgba(200,164,100,0.12)]'
                    }`}
                  >
                    {/* Header của Slot */}
                    <div className="flex items-center justify-between gap-1 border-b border-[#3D3224] pb-1.5">
                      <span className="text-[11px] font-serif font-bold uppercase tracking-wider text-[#E6C78A] flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#C8A464]" />
                        Condition {idx + 1} {slotItems.length > 1 ? `(${slotItems.length} OR)` : ''}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveSlotPicker((prev) => (prev === idx ? null : idx))
                          }
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                            isPickingThisSlot
                              ? 'bg-[#C8A464] text-[#0D0C0B] border-[#E6C78A]'
                              : 'bg-[#2E261A] text-[#E6C78A] border-[#8C734B] hover:border-[#E6C78A]'
                          }`}
                        >
                          {isPickingThisSlot ? 'Done' : '+ OR'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            clearSlot(idx);
                            if (isPickingThisSlot) setActiveSlotPicker(null);
                          }}
                          title="Clear condition"
                          className="text-[#B5A58A] hover:text-white px-1 text-xs font-bold"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {/* Danh sách các hiệu ứng OR bên trong Slot */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {slotItems.map((fullKey, itemIdx) => {
                        const parsed = parseEffectFilterKey(fullKey);
                        const effObj = filterOptions.effectMap?.get(parsed.baseKey);
                        const realTargets = effObj?.availableTargets || [];
                        const hasMultiTarget = realTargets.length >= 2;

                        return (
                          <React.Fragment key={fullKey}>
                            {itemIdx > 0 && (
                              <span className="text-[10px] font-bold text-[#C8A464] uppercase">
                                or
                              </span>
                            )}
                            <div className="bg-[#30271B] text-[#F2DFB6] border border-[#E6C78A]/80 pl-2 pr-1 py-0.5 rounded flex items-center gap-1 font-semibold shadow-sm">
                              {effObj?.icon && (
                                <img
                                  src={effObj.icon}
                                  alt=""
                                  className="w-3.5 h-3.5 object-contain shrink-0"
                                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                />
                              )}
                              <span>{effObj?.name || parsed.code}</span>

                              {/* Chọn Target 1 chạm */}
                              {hasMultiTarget && (
                                <div className="flex items-center rounded overflow-hidden border border-[#6E5836] bg-[#161411] ml-0.5">
                                  {['ALL', ...realTargets].map((tg) => {
                                    const active = parsed.target === tg;
                                    const label =
                                      tg === 'ALL'
                                        ? 'All'
                                        : tg === 'SELF'
                                        ? 'Self'
                                        : tg === 'PARTY'
                                        ? 'Party'
                                        : tg === 'TARGET'
                                        ? 'Single'
                                        : tg === 'ENEMY'
                                        ? 'AoE'
                                        : tg;

                                    return (
                                      <button
                                        key={tg}
                                        type="button"
                                        onClick={() =>
                                          setEffectTargetInSlot(idx, parsed.baseKey, tg)
                                        }
                                        className={`px-1.5 py-0.5 text-[9px] font-sans uppercase transition-colors ${
                                          active
                                            ? 'bg-[#C8A464] text-[#0D0C0B] font-bold'
                                            : 'text-[#B5A58A] hover:text-[#EDE6D6]'
                                        }`}
                                      >
                                        {label}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={() => removeEffectFromSlot(idx, fullKey)}
                                title="Remove effect"
                                className="text-[#C8A464] hover:text-white px-1 text-[11px]"
                              >
                                ✕
                              </button>
                            </div>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* MULTI-SELECT EFFECT PICKER GRID (Disable các hiệu ứng đã chọn ở Slot khác) */}
          {activeSlotPicker !== null && (
            <div className="bg-[#1A1713] border-2 border-[#C8A464] rounded-xl p-3.5 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#2E271F]">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-serif font-bold uppercase tracking-wider text-[#E6C78A]">
                    Condition {activeSlotPicker + 1} — Tap effects (OR):
                  </span>
                  {effectSlots[activeSlotPicker]?.length > 0 && (
                    <span className="text-[11px] bg-[#2E261A] text-[#E6C78A] border border-[#8C734B] px-2 py-0.5 rounded-full font-sans tabular-nums font-semibold">
                      {effectSlots[activeSlotPicker].length} selected
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveSlotPicker(null)}
                  className="text-xs font-bold bg-[#C8A464] text-[#0D0C0B] hover:bg-[#E6C78A] px-3 py-1 rounded transition-colors"
                >
                  Done ✓
                </button>
              </div>

              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {Object.entries(filterOptions.groupedEffects).map(([groupName, items]) => (
                  <div key={groupName} className="space-y-1.5">
                    <div className="text-[11px] font-serif font-bold uppercase tracking-wider text-[#C8A464]">
                      {groupName}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map((eff) => {
                        const isSelectedInActiveSlot = (
                          effectSlots[activeSlotPicker] || []
                        ).some((k) => parseEffectFilterKey(k).baseKey === eff.key);

                        const otherSlotIndex = effectSlots.findIndex(
                          (slotList, sIdx) =>
                            sIdx !== activeSlotPicker &&
                            slotList.some((k) => parseEffectFilterKey(k).baseKey === eff.key)
                        );

                        const isDisabled = otherSlotIndex !== -1;

                        return (
                          <button
                            key={eff.key}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => {
                              if (!isDisabled) {
                                toggleEffectInSlot(activeSlotPicker, eff.key, 'ALL');
                              }
                            }}
                            title={
                              isDisabled
                                ? `Already selected in Condition ${otherSlotIndex + 1}`
                                : undefined
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs border transition-colors ${
                              isSelectedInActiveSlot
                                ? 'bg-[#C8A464] text-[#0D0C0B] border-[#E6C78A] font-bold shadow-sm'
                                : isDisabled
                                ? 'bg-[#141210] text-[#5C5346] border-[#26211B] opacity-55 cursor-not-allowed'
                                : 'bg-[#1C1A17] text-[#DFD5C0] border-[#3B332A] hover:border-[#8C734B] hover:text-[#EDE6D6]'
                            }`}
                          >
                            {eff.icon && (
                              <img
                                src={eff.icon}
                                alt=""
                                loading="lazy"
                                className={`w-4 h-4 object-contain shrink-0 ${
                                  isDisabled ? 'grayscale opacity-50' : ''
                                }`}
                                onError={(e) => { e.currentTarget.style.display = 'none'; }}
                              />
                            )}
                            <span>{eff.name}</span>
                            {isDisabled && (
                              <span className="text-[10px] font-sans px-1 py-0.2 rounded bg-[#1F1B16] text-[#7D7261] border border-[#2E271F]">
                                In C{otherSlotIndex + 1}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* STORY CARD LIST */}
        {/* STORY CARD LIST */}
        {error ? (
          <div className="text-center text-[#D49A6A] py-16 font-serif">{error}</div>
        ) : loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {Array.from({ length: 18 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-xl overflow-hidden border border-[#3B332A]/70 bg-[#141210] animate-pulse"
              >
                <div className="aspect-[3/2] bg-[#1C1A17]" />
                <div className="h-4 mx-10 my-2.5 rounded bg-[#262018]" />
                <div className="h-7 mx-3 mb-2.5 rounded bg-[#201B15]" />
              </div>
            ))}
          </div>
        ) : (
          <>
            {viewMode === 'detailed' ? (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {displayedCards.map((card, index) => (
                  <StoryCardItem
                    key={card.displayKey || card.storycard_id}
                    card={card}
                    viewMode="detailed"
                    selectedEffects={selectedEffectCodes}
                    sortStat={sortStat}
                    friendLookupMap={friendLookupMap}
                    eager={index < 8}
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {displayedCards.map((card, index) => (
                  <StoryCardItem
                    key={card.displayKey || card.storycard_id}
                    card={card}
                    viewMode="grid"
                    selectedEffects={selectedEffectCodes}
                    sortStat={sortStat}
                    friendLookupMap={friendLookupMap}
                    eager={index < 12}
                  />
                ))}
              </div>
            )}

            {/* Infinite Scroll Trigger */}
            {hasMore && (
              <div
                ref={loadMoreRef}
                className="h-16 flex justify-center items-center text-xs text-[#9E917A] font-sans tabular-nums"
              >
                Loading more ({displayedCards.length}/{filteredCards.length})...
              </div>
            )}

            {/* Empty State */}
            {filteredCards.length === 0 && (
              <div className="text-center text-[#9E917A] py-12 font-serif text-base">
                No Story Cards found matching your current filters.
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default StoryCardList;