// src/components/storycard/RecommendedFriendsForCard.jsx
import React, { useMemo, useState, useEffect, memo } from 'react';
import { Link } from 'react-router-dom';
import { getRoleIconUrl, applyCloudinaryTransform } from '../../utils/imageUtils';
import { buildFriendDetailPath } from '../../utils/friendSlug';
import { normalizeEffectDisplayItem } from '../../utils/friendDetailHelpers';

const INITIAL_PER_SECTION = 12;
const LOAD_STEP = 24;
const CALC_MODES = [
  { id: 'ZERO_BUFF', label: '0 Buff / Debuff' },
  { id: 'FULL_BREAK', label: 'Full Break' },
  { id: 'RAW_DAMAGE', label: 'Raw DMG' },
];

const SPELL_SECTIONS = [
  {
    id: 'LAST_WORD',
    title: 'Last Word',
    accentText: 'text-[#E6C78A]',
    borderAccent: 'border-[#6E5836]/80',
    emptyText: 'Không có Last Word phù hợp.',
  },
  {
    id: 'AOE_SPELL',
    title: 'AoE Spell',
    accentText: 'text-[#84C7A0]',
    borderAccent: 'border-[#2E5942]/80',
    emptyText: 'Không có AoE Spell phù hợp.',
  },
  {
    id: 'ST_SPELL',
    title: 'ST Spell',
    accentText: 'text-[#9EC1E6]',
    borderAccent: 'border-[#324D6E]/80',
    emptyText: 'Không có ST Spell phù hợp.',
  },
];

const FriendRecommendationItem = memo(({ item, buildFriendImageUrl }) => {
  const rawAvatarSrc = buildFriendImageUrl ? buildFriendImageUrl(item) : item.image_url;
  const avatarSrc = applyCloudinaryTransform(rawAvatarSrc, 'c_limit,w_200,q_auto:good,f_auto');
  const detailPath = buildFriendDetailPath(item);
  const isRebirth =
    Number(item.is_rebirth) === 1 ||
    item.is_rebirth === true ||
    /\(rebirth\)|\brebirth\b/i.test(String(item.name || '')) ||
    String(item.rarity_code || '').toUpperCase().includes('REBIRTH');

  const luckPairEffects = Array.isArray(item.luck_option_pair?.effects)
    ? item.luck_option_pair.effects.map(normalizeEffectDisplayItem)
    : [];

  return (
    <Link
      to={detailPath}
      state={{ initialRebirth: isRebirth }}
      className="group p-3 flex items-start gap-3.5 bg-[#141210]/70 hover:bg-[#1C1A17] border border-[#2E2821]/80 hover:border-[#C8A464]/70 transition-colors rounded-lg"
    >
      {/* Avatar nhân vật */}
      <div className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-lg overflow-hidden bg-[#0D0C0B] border border-[#3B332A] group-hover:border-[#C8A464] transition-colors mt-0.5">
        {avatarSrc && (
          <img
            src={avatarSrc}
            alt={item.name}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover object-top scale-125 translate-y-1 group-hover:scale-[1.32] transition-transform duration-200"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        )}
      </div>

      {/* Thông tin Friend & Spell Card */}
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {item.role && (
              <img
                src={getRoleIconUrl(item.role)}
                alt={item.role}
                title={item.role}
                loading="lazy"
                decoding="async"
                className="w-4 h-4 object-contain shrink-0"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            )}

            {item.universe && (
              <span className="shrink-0 text-xs font-semibold text-[#A89A82]">
                [{item.universe}]
              </span>
            )}

            <span
              title={item.name}
              className="text-sm sm:text-[15px] font-serif font-bold text-[#EDE6D6] group-hover:text-[#E6C78A] truncate transition-colors"
            >
              {item.name}
            </span>
          </div>

          <span className="shrink-0 text-xs sm:text-sm font-extrabold text-[#84C7A0] tabular-nums">
            +{item.gain_percent}% DMG
          </span>
        </div>

        {/* Tên Spell Card */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span
            title={item.card_title}
            className="text-[#DFD5C0] font-medium line-clamp-1"
          >
            {item.card_title || `Spell Card #${item.card_index}`}
          </span>

          {item.matched_class_bonus && (
            <span className="text-[11px] font-semibold text-[#C8A464] shrink-0">
              · Class Match
            </span>
          )}
        </div>

        {/* Cặp Luck Option phù hợp nhất nếu là Luck Card */}
        {item.is_luck_card && item.luck_option_pair && luckPairEffects.length > 0 && (
          <div className="mt-0.5 pl-2 border-l-2 border-[#6E5836]/75 text-[11px] text-[#DFD5C0] line-clamp-1">
            <span className="text-[#C8A464] font-semibold mr-1.5">
              Option #{item.luck_option_pair.option_index}:
            </span>
            {luckPairEffects.map((effObj, idx) => (
              <React.Fragment key={`opt-eff-${idx}`}>
                {idx > 0 && <span className="mx-1 text-[#6E6352]">+</span>}
                <span className={effObj.is_active ? 'text-[#E6C78A]' : 'text-[#7D7363]'}>
                  {effObj.text}
                </span>
              </React.Fragment>
            ))}
          </div>
        )}

        {/* Ghi chú Single-Target / Party */}
        {Array.isArray(item.notes) && item.notes.length > 0 && (
          <div className="flex flex-col gap-0.5">
            {item.notes.map((noteText, nIdx) => (
              <span
                key={`note-${nIdx}`}
                className={`text-[11px] leading-snug ${
                  item.has_single_target_debuff ? 'text-[#C8A464]' : 'text-[#9E917A]'
                }`}
              >
                ※ {noteText}
              </span>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
});

const RecommendedFriendsForCard = ({
  results = [],
  loading = false,
  mode = 'ZERO_BUFF',
  onChangeMode,
  searchInput = '',
  onChangeSearch,
  buildFriendImageUrl,
}) => {
  const groupedResults = useMemo(() => {
    const groups = {
      LAST_WORD: [],
      AOE_SPELL: [],
      ST_SPELL: [],
    };

    for (const item of results) {
      const cat = String(item.spell_category || '').toUpperCase();
      if (groups[cat]) {
        groups[cat].push(item);
      }
    }

    return groups;
  }, [results]);

  const [visibleLimits, setVisibleLimits] = useState({});

  useEffect(() => {
    setVisibleLimits({});
  }, [mode, searchInput, results]);

  return (
    <div className="bg-[#1C1A17]/30 backdrop-blur-sm p-4 sm:p-6 rounded-xl border border-[#3B332A]/70 flex flex-col gap-5">
      {/* Header, Chế độ tính & Ô lọc tìm kiếm */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E2821]/70 pb-3.5">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-[#E6C78A] uppercase tracking-wider">
            Best Compatible Friends
          </h2>
          {!loading && (
            <span className="text-xs text-[#9E917A] tabular-nums">
              ({results.length} matches)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          <div className="flex items-center gap-4 text-xs sm:text-sm">
            {CALC_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeMode?.(m.id)}
                className={`pb-0.5 font-bold transition-colors cursor-pointer border-b-2 ${
                  mode === m.id
                    ? 'text-[#E6C78A] border-[#C8A464]'
                    : 'text-[#9E917A] border-transparent hover:text-[#EDE6D6]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={searchInput}
            onChange={(e) => onChangeSearch?.(e.target.value)}
            placeholder="Filter friend or universe..."
            className="w-full sm:w-64 bg-[#141210] border border-[#3B332A] focus:border-[#C8A464] rounded-md px-3 py-1.5 text-xs sm:text-sm text-[#EDE6D6] placeholder-[#7D7363] focus:outline-none"
          />
        </div>
      </div>

      {/* 3 Bảng dàn rộng đầy đủ trên trang: Last Word, AoE Spell, ST Spell */}
      <div className="flex flex-col gap-6">
        {SPELL_SECTIONS.map((section) => {
          const sectionItems = groupedResults[section.id] || [];

          return (
            <div key={section.id} className="flex flex-col gap-3">
              {/* Tiêu đề từng nhóm */}
              <div className={`flex items-center gap-3 border-b ${section.borderAccent} pb-2`}>
                <h3
                  className={`text-sm sm:text-base font-serif font-bold uppercase tracking-wider ${section.accentText}`}
                >
                  {section.title}
                </h3>
                {!loading && (
                  <span className="text-xs font-semibold text-[#9E917A] tabular-nums">
                    ({sectionItems.length})
                  </span>
                )}
              </div>

              {/* Danh sách nhân vật dàn 3 cột rộng rãi */}
              {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 animate-pulse">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-20 bg-[#141210]/70 border border-[#2E2821]/60 rounded-lg p-3 flex items-center gap-3"
                    >
                      <div className="w-12 h-12 bg-[#24201B] rounded-lg shrink-0" />
                      <div className="flex-1 flex flex-col gap-2">
                        <div className="h-3.5 w-2/3 bg-[#24201B] rounded" />
                        <div className="h-3 w-4/5 bg-[#1C1915] rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : sectionItems.length === 0 ? (
                <div className="py-4 text-xs sm:text-sm text-[#9E917A]">
                  {section.emptyText}
                </div>
              ) : (
                (() => {
                  const sectionLimit = visibleLimits[section.id] || INITIAL_PER_SECTION;
                  const visibleItems = sectionItems.slice(0, sectionLimit);
                  const remainingCount = sectionItems.length - visibleItems.length;

                  return (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {visibleItems.map((item, idx) => (
                          <FriendRecommendationItem
                            key={`${section.id}-${item.friend_id}-${item.spellcard_id}-${item.luck_option_pair?.option_index ?? 'base'}-${idx}`}
                            item={item}
                            buildFriendImageUrl={buildFriendImageUrl}
                          />
                        ))}
                      </div>

                      {remainingCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setVisibleLimits((prev) => ({
                              ...prev,
                              [section.id]: sectionLimit + LOAD_STEP,
                            }))
                          }
                          className="self-center mt-1 px-4 py-1.5 rounded-md bg-[#1C1A17] hover:bg-[#29241E] border border-[#453C31] hover:border-[#C8A464] text-xs font-semibold text-[#E6C78A] transition-colors cursor-pointer"
                        >
                          Xem thêm {Math.min(remainingCount, LOAD_STEP)} / {remainingCount} còn lại
                        </button>
                      )}
                    </>
                  );
                })()
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default memo(RecommendedFriendsForCard);