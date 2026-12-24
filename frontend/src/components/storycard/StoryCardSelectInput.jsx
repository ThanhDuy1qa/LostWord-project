import React, { useState, useEffect, useRef, useMemo, memo } from 'react';
import { getStoryCardImageUrl } from '../../utils/imageUtils';
import RarityStars from '../RarityStars';

const StoryCardSelectInput = ({
  value = '',
  storyCardList = [],
  recommendedMap = new Map(), // Map storycard_id -> meta (gain_percent, active_effects)
  placeholder = 'Tìm Story Card theo tên...',
  disabled = false,
  onSelect,
  onClear,
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const wrapperRef = useRef(null);

  const selectedCard = useMemo(
    () => storyCardList.find((c) => String(c.storycard_id) === String(value)) || null,
    [storyCardList, value]
  );

  const filteredOptions = useMemo(() => {
    const term = query.trim().toLowerCase();
    const list = term
      ? storyCardList.filter((c) => String(c.name || '').toLowerCase().includes(term))
      : storyCardList;
    return list.slice(0, 30);
  }, [storyCardList, query]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectItem = (card) => {
    if (!card) return;
    onSelect?.(String(card.storycard_id), card);
    setQuery('');
    setIsOpen(false);
  };

  const handleKeyDown = (e) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setIsOpen(true);
      return;
    }
    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((prev) => (prev + 1) % Math.max(filteredOptions.length, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((prev) => (prev - 1 + filteredOptions.length) % Math.max(filteredOptions.length, 1));
    } else if (e.key === 'Enter' && filteredOptions[highlightIdx]) {
      e.preventDefault();
      handleSelectItem(filteredOptions[highlightIdx]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setQuery('');
    }
  };

  return (
    <div ref={wrapperRef} className="relative flex-1 min-w-[190px]">
      {selectedCard && !isOpen ? (
        <div
          onClick={() => {
            if (disabled) return;
            setIsOpen(true);
            setHighlightIdx(0);
          }}
          className={`flex items-center justify-between gap-2 bg-[#0D0C0B] border border-[#6E5836] hover:border-[#C8A464] rounded px-2 h-9 ${
            disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={getStoryCardImageUrl(selectedCard.image_url)}
              alt={selectedCard.name}
              className="w-8 h-5 rounded object-cover shrink-0 border border-[#594B38]"
            />
            <span className="text-xs font-bold text-[#EDE6D6] truncate">{selectedCard.name}</span>
            {recommendedMap.has(String(selectedCard.storycard_id)) && (
              <span className="text-[10px] font-bold text-emerald-300 bg-emerald-950/60 border border-emerald-500/40 px-1.5 py-0.5 rounded shrink-0">
                +{recommendedMap.get(String(selectedCard.storycard_id)).gain_percent}%
              </span>
            )}
          </div>
          {onClear && !disabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClear();
              }}
              className="text-[#9E917A] hover:text-rose-400 font-bold px-1 text-xs"
              title="Bỏ chọn thẻ"
            >
              ✕
            </button>
          )}
        </div>
      ) : (
        <input
          type="text"
          value={query}
          disabled={disabled}
          onFocus={() => {
            setIsOpen(true);
            setHighlightIdx(0);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setHighlightIdx(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder={selectedCard ? selectedCard.name : placeholder}
          className="w-full bg-[#0D0C0B] border border-[#6E5836] focus:border-[#C8A464] rounded px-2.5 h-9 text-xs text-[#EDE6D6] placeholder-[#7D7260] outline-none disabled:opacity-50"
        />
      )}

      {isOpen && !disabled && (
        <div className="absolute left-0 right-0 mt-1 max-h-64 overflow-y-auto bg-[#141210] border border-[#6E5836] rounded-lg shadow-2xl z-50">
          {filteredOptions.length === 0 ? (
            <div className="px-3 py-2 text-xs text-[#7D7260] italic">Không tìm thấy Story Card</div>
          ) : (
            filteredOptions.map((card, idx) => {
              const rec = recommendedMap.get(String(card.storycard_id));
              return (
                <button
                  key={card.storycard_id}
                  type="button"
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onClick={() => handleSelectItem(card)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                    idx === highlightIdx ? 'bg-[#2E261A] text-[#E6C78A]' : 'text-[#DFD5C0] hover:bg-[#1E1B17]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={getStoryCardImageUrl(card.image_url)}
                      alt={card.name}
                      className="w-11 h-7 rounded object-cover shrink-0 border border-[#594B38] bg-black/50"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{card.name}</div>
                      {card.rarity && <RarityStars rarity={card.rarity} size="xs" />}
                    </div>
                  </div>
                  {rec && (
                    <span className="text-[10px] font-bold text-emerald-300 bg-emerald-950/60 border border-emerald-500/40 px-1.5 py-0.5 rounded shrink-0">
                      +{rec.gain_percent}% Raw
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

export default memo(StoryCardSelectInput);