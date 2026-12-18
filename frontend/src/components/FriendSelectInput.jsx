// src/components/FriendSelectInput.jsx
import React, { useState, useEffect, useRef, useMemo, memo } from 'react';
import {
  resolveFriendMeta,
  findFriendByKey,
  filterFriendsByQuery,
} from '../utils/friendParsers';

const ACCENT_THEMES = {
  gold: {
    border: 'border-[#6E5836] focus-within:border-[#C8A464]',
    dropdownBorder: 'border-[#6E5836]',
    badge: 'text-[#C8A464] bg-[#292217] border-[#6E5836]',
    activeRow: 'bg-[#2E261A] text-[#E6C78A]',
  },
  purple: {
    border: 'border-[#5E4673] focus-within:border-[#9B72CF]',
    dropdownBorder: 'border-[#5E4673]',
    badge: 'text-[#D4BEE6] bg-[#281E30] border-[#5E4673]',
    activeRow: 'bg-[#2A2036] text-[#E5D4F5]',
  },
};

const FriendSelectInput = ({
  value = '',
  valueKey = 'id', // 'id' | 'name' | 'name_id'
  friendList = [],
  placeholder = 'Search character (e.g. Reimu L1)...',
  accentColor = 'gold',
  size = 'md', // 'sm' | 'md'
  onSelect,
  onClear,
  onSearchChange,
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const wrapperRef = useRef(null);

  const theme = ACCENT_THEMES[accentColor] || ACCENT_THEMES.gold;
  const selectedMeta = useMemo(
    () => findFriendByKey(friendList, value, valueKey === 'id' ? 'id' : 'auto'),
    [friendList, value, valueKey]
  );

  const filteredOptions = useMemo(() => {
  const term = query.trim().toLowerCase();
  if (!term) return friendList.slice(0, 25).map(resolveFriendMeta);

  const searchWords = term.split(/\s+/).filter(Boolean);
  const results = [];

  for (let i = 0; i < friendList.length; i++) {
    const f = friendList[i];
    const meta = resolveFriendMeta(f);
    const searchKey = `${meta.universe || ''} ${meta.name || ''} ${f.code || ''}`.toLowerCase();

    if (searchWords.every((word) => searchKey.includes(word))) {
      results.push(meta);
      if (results.length >= 25) break;
    }
  }
  return results;
}, [friendList, query]);

  useEffect(() => {
  const handleClickOutside = (e) => {
    if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
      setIsOpen(false);
      // Nếu KHÔNG dùng onSearchChange (các form chọn nhân vật thường) thì mới xóa query
      if (!onSearchChange) {
        setQuery('');
      }
    }
  };
  document.addEventListener('mousedown', handleClickOutside);
  return () => document.removeEventListener('mousedown', handleClickOutside);
}, [onSearchChange]);

  const handleSelectItem = (meta) => {
    if (!meta) return;
    const emitVal =
      valueKey === 'name'
        ? meta.name
        : valueKey === 'name_id'
        ? meta.name_id
        : meta.id;
    onSelect?.(emitVal, meta);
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

  const heightClass = size === 'lg' ? 'h-12 text-base' : 'h-8 text-xs';

  return (
    <div ref={wrapperRef} className="relative flex-1 min-w-[190px]">
      {selectedMeta && !isOpen ? (
        <div
          onClick={() => {
            setIsOpen(true);
            setHighlightIdx(0);
          }}
          className={`flex items-center justify-between gap-1.5 bg-[#0D0C0B] border ${theme.border} rounded px-2 ${heightClass} cursor-pointer`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {selectedMeta.avatarUrl && (
              <img
                src={selectedMeta.avatarUrl}
                alt={selectedMeta.name}
                className="w-5 h-5 rounded object-cover shrink-0 bg-black/50"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            )}
            <span className="font-bold text-[#EDE6D6] truncate">{selectedMeta.name}</span>
            {selectedMeta.universe && (
              <span className={`text-xs px-2 py-0.5 font-bold px-1.5 py-0.2 rounded border shrink-0 ${theme.badge}`}>
                {selectedMeta.universe}
              </span>
            )}
          </div>
          {onClear && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClear();
              }}
              className="text-[#9E917A] hover:text-[#E08B96] font-bold px-1"
              title="Clear"
            >
              X
            </button>
          )}
        </div>
      ) : (
        <input
          type="text"
          value={query}
          onFocus={() => {
            setIsOpen(true);
            setHighlightIdx(0);
          }}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            setIsOpen(true);
            setHighlightIdx(0);
            onSearchChange?.(val); // <-- GỬI TỪ KHÓA LÊN FriendList NGAY LẬP TỨC
          }}
          onKeyDown={handleKeyDown}
          placeholder={selectedMeta ? `${selectedMeta.name} (${selectedMeta.universe})` : placeholder}
          className={`w-full bg-[#0D0C0B] border ${theme.border} rounded px-2.5 ${heightClass} text-[#EDE6D6] placeholder-[#7D7260] outline-none`}
        />
      )}

      {isOpen && (
        <div
          className={`absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-[#141210] border ${theme.dropdownBorder} rounded-lg shadow-2xl z-50`}
        >
          {filteredOptions.length === 0 ? (
            <div className="px-3 py-2 text-xs text-[#7D7260] italic">No matching character</div>
          ) : (
            filteredOptions.map((meta, idx) => (
              <button
                key={meta.name_id || meta.id || idx}
                type="button"
                onMouseEnter={() => setHighlightIdx(idx)}
                onClick={() => handleSelectItem(meta)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm transition-colors ${
                  idx === highlightIdx ? theme.activeRow : 'text-[#DFD5C0] hover:bg-[#1E1B17]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {meta.avatarUrl && (
                    <img
                      src={meta.avatarUrl}
                      alt={meta.name}
                      className="w-9 h-9 rounded object-cover shrink-0 bg-black/50"
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                  )}
                  <span className="font-semibold truncate">{meta.name}</span>
                </div>
                {meta.universe && (
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${theme.badge}`}>
                    {meta.universe}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default memo(FriendSelectInput);