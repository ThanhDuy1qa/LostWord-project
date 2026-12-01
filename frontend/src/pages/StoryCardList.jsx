import React, { useState, useEffect, useRef } from 'react';
import StoryCardItem from '../components/StoryCardItem';
import { useStoryCards } from '../hooks/useStoryCards';

const ITEMS_PER_BATCH = 60;

const StoryCardList = () => {
  const {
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
  } = useStoryCards();

  const [viewMode, setViewMode] = useState('grid');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_BATCH);
  const loadMoreRef = useRef(null);

  // 🌟 Tự động chuyển sang chế độ xem chi tiết hiệu ứng khi tìm kiếm hoặc lọc
  useEffect(() => {
    if (searchTerm.trim() !== '' || activeFilterCount > 0) {
      setViewMode('detailed');
    }
  }, [searchTerm, activeFilterCount]);

  useEffect(() => {
    setVisibleCount(ITEMS_PER_BATCH);
  }, [searchTerm, selectedEffects, selectedRarity, selectedType, selectedTarget, onlyLuck, viewMode]);

  useEffect(() => {
    const loadMore = () => {
      setVisibleCount((prev) =>
        prev < filteredCards.length ? prev + ITEMS_PER_BATCH : prev
      );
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

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0D0C0B] text-[#E6DEC8] flex justify-center items-center font-serif font-semibold">
        Loading Story Cards...
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#0D0C0B] text-[#D4756A] flex justify-center items-center font-serif">
        {error}
      </div>
    );
  }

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
            Showing {displayedCards.length} / {filteredCards.length} cards
          </p>
        </div>

        {/* Toolbar: Search + Icon Buttons */}
        <div className="bg-[#141210] border border-[#3B332A] rounded-xl p-3.5 space-y-3 shadow-lg">
          <div className="flex flex-row gap-2.5 items-center justify-between">
            
            {/* Search Input */}
            <div className="relative flex-1">
              <svg
                className="w-4 h-4 text-[#7D7260] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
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
                className="w-full bg-[#1C1A17] border border-[#453C31] focus:border-[#C8A464] text-[#EDE6D6] placeholder-[#7D7260] text-sm rounded-lg pl-10 pr-9 py-2 outline-none transition-colors"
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

            {/* Action Icon Buttons */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Filter Toggle Icon Button */}
              <button
                type="button"
                onClick={() => setIsFilterOpen((prev) => !prev)}
                title="Effect Filters"
                aria-label="Effect Filters"
                className={`relative p-2.5 rounded-lg border transition-colors flex items-center justify-center ${
                  isFilterOpen || activeFilterCount > 0
                    ? 'bg-[#292217] text-[#E6C78A] border-[#C8A464]'
                    : 'bg-[#1C1A17] text-[#DFD5C0] border-[#453C31] hover:bg-[#26221D]'
                }`}
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                </svg>
                {activeFilterCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 bg-[#C8A464] text-[#0D0C0B] font-sans tabular-nums font-bold w-4 h-4 rounded-full text-[10px] flex items-center justify-center shadow">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {/* Reset Filters Icon Button */}
              {(activeFilterCount > 0 || searchTerm) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  title="Reset All Filters"
                  aria-label="Reset All Filters"
                  className="p-2.5 rounded-lg text-[#D4756A] hover:bg-[#241816] border border-[#4A2E2B] transition-colors flex items-center justify-center"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                </button>
              )}

              {/* View Mode Switcher: Grid Icon vs Detailed Effects List Icon */}
              <div className="flex rounded-lg overflow-hidden border border-[#453C31] bg-[#1C1A17]">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Grid View"
                  aria-label="Grid View"
                  className={`p-2.5 transition-colors flex items-center justify-center ${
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
                  className={`p-2.5 transition-colors flex items-center justify-center ${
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

          {/* EXPANDABLE FILTER PANEL (English) */}
          {isFilterOpen && (
            <div className="pt-3 border-t border-[#2B251E] space-y-4">
              
              {/* Row 1: Rarity, Target, Type, Special */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {/* Rarity */}
                <div className="space-y-1">
                  <label className="text-[#9E917A] font-serif uppercase tracking-wider text-[11px]">Rarity</label>
                  <div className="flex gap-1.5">
                    {['ALL', '5', '4', '3'].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setSelectedRarity(r)}
                        className={`flex-1 py-1.5 rounded border font-sans tabular-nums transition-colors ${
                          selectedRarity === r
                            ? 'bg-[#292217] text-[#E6C78A] border-[#C8A464] font-bold'
                            : 'bg-[#1C1A17] text-[#A89A82] border-[#383027] hover:text-[#EDE6D6]'
                        }`}
                      >
                        {r === 'ALL' ? 'All' : `${r}★`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Target */}
                <div className="space-y-1">
                  <label className="text-[#9E917A] font-serif uppercase tracking-wider text-[11px]">Target</label>
                  <div className="flex gap-1.5">
                    {['ALL', 'SELF', 'PARTY', 'ENEMY'].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setSelectedTarget(t)}
                        className={`flex-1 py-1.5 rounded border transition-colors ${
                          selectedTarget === t
                            ? 'bg-[#292217] text-[#E6C78A] border-[#C8A464] font-bold'
                            : 'bg-[#1C1A17] text-[#A89A82] border-[#383027] hover:text-[#EDE6D6]'
                        }`}
                      >
                        {t === 'ALL' ? 'All' : t}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Type */}
                <div className="space-y-1">
                  <label className="text-[#9E917A] font-serif uppercase tracking-wider text-[11px]">Type</label>
                  <select
                    value={selectedType}
                    onChange={(e) => setSelectedType(e.target.value)}
                    className="w-full bg-[#1C1A17] border border-[#383027] focus:border-[#C8A464] text-[#EDE6D6] rounded px-2.5 py-1.5 outline-none"
                  >
                    <option value="ALL">All Types</option>
                    {filterOptions.types.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                {/* Special */}
                <div className="space-y-1">
                  <label className="text-[#9E917A] font-serif uppercase tracking-wider text-[11px]">Special</label>
                  <button
                    type="button"
                    onClick={() => setOnlyLuck((prev) => !prev)}
                    className={`w-full py-1.5 rounded border font-serif transition-colors ${
                      onlyLuck
                        ? 'bg-[#292217] text-[#E6C78A] border-[#C8A464] font-bold'
                        : 'bg-[#1C1A17] text-[#A89A82] border-[#383027] hover:text-[#EDE6D6]'
                    }`}
                  >
                    {onlyLuck ? '✓ Luck Cards Only' : 'Luck Cards Only'}
                  </button>
                </div>
              </div>

              {/* Row 2: Multi-Select Effects */}
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {Object.entries(filterOptions.groupedEffects).map(([groupName, items]) => (
                  <div key={groupName} className="space-y-1.5">
                    <div className="text-[11px] font-serif font-bold uppercase tracking-wider text-[#C8A464]">
                      {groupName === 'Khác' ? 'Other' : groupName}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map((eff) => {
                        const isSelected = selectedEffects.includes(eff.code);
                        return (
                          <button
                            key={eff.code}
                            type="button"
                            onClick={() => toggleEffectFilter(eff.code)}
                            className={`px-2.5 py-1 rounded text-xs border transition-colors ${
                              isSelected
                                ? 'bg-[#C8A464] text-[#0D0C0B] border-[#E6C78A] font-bold'
                                : 'bg-[#1C1A17] text-[#DFD5C0] border-[#383027] hover:border-[#8C734B]'
                            }`}
                          >
                            {eff.name}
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
        {viewMode === 'detailed' ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {displayedCards.map((card, index) => (
              <StoryCardItem
                key={card.storycard_id}
                card={card}
                viewMode="detailed"
                selectedEffects={selectedEffects}
                eager={index < 20}
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {displayedCards.map((card, index) => (
              <StoryCardItem
                key={card.storycard_id}
                card={card}
                viewMode="grid"
                selectedEffects={selectedEffects}
                eager={index < 30}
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
      </div>
    </div>
  );
};

export default StoryCardList;