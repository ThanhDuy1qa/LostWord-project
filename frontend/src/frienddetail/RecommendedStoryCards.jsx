// src/frienddetail/RecommendedStoryCards.jsx
import React, { useState, useMemo, memo } from 'react';
import { Link } from 'react-router-dom';
import { normalizeEffectDisplayItem } from '../utils/friendDetailHelpers';
import { getStoryCardImageUrl, toCloudImageUrl, applyCloudinaryTransform } from '../utils/imageUtils';

const StoryCardRecommendationItem = memo(({ card }) => {
  const rawCardImgSrc = card.image_url
    ? getStoryCardImageUrl(card.image_url)
    : toCloudImageUrl('/image/ui/NoCard.webp');
  const cardImgSrc = applyCloudinaryTransform(rawCardImgSrc, 'c_limit,w_320,q_auto:good,f_auto');

    
  const rawEffectsList =
    Array.isArray(card.all_effects) && card.all_effects.length > 0
      ? card.all_effects
      : Array.isArray(card.active_effects)
      ? card.active_effects
      : [];

  const effectsList = rawEffectsList.map(normalizeEffectDisplayItem);

  const positiveLuckOptions = Array.isArray(card.luck_positive_options)
    ? card.luck_positive_options
    : card.luck_option_pair
    ? [{ ...card.luck_option_pair, gain_percent: card.gain_percent }]
    : [];

  return (
    <Link
      to={`/storycard/${card.storycard_id}`}
      className="group py-3 px-1.5 flex items-start gap-3.5 border-b border-[#2E2821]/70 hover:bg-[#1C1A17]/45 transition-colors rounded-md"
    >
      {/* Ảnh Story Card tỷ lệ 2:1, nét và không bị cắt hai bên */}
      <div className="w-24 sm:w-28 aspect-[2/1] shrink-0 rounded-md overflow-hidden bg-[#0D0C0B] mt-0.5">
        <img
          src={cardImgSrc}
          alt={card.name}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
          onError={(e) => {
            if (e.currentTarget.src.endsWith('.webp')) {
              e.currentTarget.src = e.currentTarget.src.replace(/\.webp$/i, '.png');
            } else {
              e.currentTarget.style.display = 'none';
            }
          }}
        />
      </div>

      {/* Nội dung chữ thuần túy, không khung viền */}
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-1.5 min-w-0">
            {card.is_luck_card && (
              <span className="shrink-0 text-[11px] font-bold text-[#C8A464]">
                ★ Luck
              </span>
            )}
            <span
              title={card.name}
              className="text-sm sm:text-base font-serif font-bold text-[#EDE6D6] group-hover:text-[#E6C78A] truncate transition-colors"
            >
              {card.name}
            </span>
          </div>

          <span className="shrink-0 text-xs sm:text-sm font-extrabold text-[#84C7A0] tabular-nums">
            +{card.gain_percent}% DMG
          </span>
        </div>

        {/* Danh sách hiệu ứng dạng text ngăn cách dấu chấm */}
        {effectsList.length > 0 && (
          <div className="text-xs leading-relaxed text-[#DFD5C0]">
            {effectsList.map((effObj, eIdx) => (
              <React.Fragment key={`base-eff-${eIdx}`}>
                {eIdx > 0 && <span className="mx-1.5 text-[#6E6352]">·</span>}
                <span className={effObj.is_active ? 'text-[#DFD5C0]' : 'text-[#7D7363] line-through'}>
                  {effObj.text}
                  {!effObj.is_active && effObj.class_lock ? ` [${effObj.class_lock}]` : ''}
                </span>
              </React.Fragment>
            ))}
          </div>
        )}

        {/* Luck Effect Pairs dạng dòng mảnh thụt lề, không đóng hộp */}
        {card.is_luck_card && positiveLuckOptions.length > 0 && (
          <div className="mt-1 pl-2.5 border-l-2 border-[#6E5836]/75 flex flex-col gap-1">
            <div className="text-[11px] font-semibold text-[#C8A464]">
              Luck Options ({positiveLuckOptions.length}):
            </div>

            <div className="flex flex-col gap-0.5 max-h-36 overflow-y-auto pr-1">
              {positiveLuckOptions.map((opt, optIdx) => {
                const pairEffects = Array.isArray(opt.effects)
                  ? opt.effects.map(normalizeEffectDisplayItem)
                  : [];

                return (
                  <div
                    key={opt.option_index ?? `opt-${optIdx}`}
                    className="flex items-baseline justify-between gap-2 text-[11px]"
                  >
                    <div className="text-[#DFD5C0] truncate">
                      <span className="text-[#9E917A] mr-1.5">
                        #{opt.option_index ?? optIdx + 1}
                      </span>
                      {pairEffects.map((effObj, lIdx) => (
                        <React.Fragment key={`luck-eff-${lIdx}`}>
                          {lIdx > 0 && <span className="mx-1 text-[#6E6352]">+</span>}
                          <span className={effObj.is_active ? 'text-[#E6C78A]' : 'text-[#7D7363]'}>
                            {effObj.text}
                            {!effObj.is_active && effObj.class_lock ? ` [${effObj.class_lock}]` : ''}
                          </span>
                        </React.Fragment>
                      ))}
                    </div>

                    <span className="text-[11px] font-bold text-[#84C7A0] tabular-nums shrink-0">
                      +{opt.gain_percent}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Ghi chú */}
        {Array.isArray(card.notes) && card.notes.length > 0 && (
          <div className="flex flex-col gap-0.5 mt-0.5">
            {card.notes.map((noteItem, nIdx) => {
              const noteText =
                typeof noteItem === 'string' ? noteItem : String(noteItem?.text || '');
              return (
                <span
                  key={`note-${nIdx}`}
                  className={`text-[11px] leading-snug ${
                    card.has_single_target_debuff ? 'text-[#C8A464]' : 'text-[#9E917A]'
                  }`}
                >
                  ※ {noteText}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </Link>
  );
});

const RecommendedStoryCards = ({
  spellcards = [],
  activeScTab,
  onChangeScTab,
  activeCalculatorData,
  loading,
  scOptMode,
  onChangeOptMode,
}) => {
  const [includeLuckCards, setIncludeLuckCards] = useState(true);

  const activeModeData = useMemo(() => {
    if (!activeCalculatorData) return null;
    if (scOptMode === 'FULL_BREAK') return activeCalculatorData.full_break;
    if (scOptMode === 'RAW_DAMAGE') return activeCalculatorData.raw_damage;
    return activeCalculatorData.zero_buff;
  }, [activeCalculatorData, scOptMode]);

  const displayedRecommendedCards = useMemo(() => {
    const rawList = activeModeData?.top_cards || [];
    return includeLuckCards ? rawList : rawList.filter((card) => !card.is_luck_card);
  }, [activeModeData, includeLuckCards]);

  if (!spellcards.length) return null;

  return (
    <div
      id="section-recommendations"
      className="scroll-mt-16 bg-[#1C1A17]/30 backdrop-blur-sm p-4 sm:p-5 rounded-xl border border-[#3B332A]/70 flex flex-col gap-3.5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#2E2821]/70 pb-3">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h3 className="text-base sm:text-lg font-serif font-bold text-[#E6C78A] uppercase tracking-wider">
            Recommended Story Cards
          </h3>

          {activeCalculatorData?.scaling_info && (
            <div className="flex items-center gap-2 text-xs text-[#B8AE9A]">
              {activeCalculatorData.scaling_info.hasHard && <span>· Hard Scale (DEF)</span>}
              {activeCalculatorData.scaling_info.hasSlice && <span>· Slice Scale (AGI)</span>}
            </div>
          )}
        </div>

        {/* Bộ lọc tối giản dạng tab gạch chân */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <button
            type="button"
            onClick={() => setIncludeLuckCards((prev) => !prev)}
            className={`font-bold transition-colors cursor-pointer ${
              includeLuckCards
                ? 'text-[#E6C78A]'
                : 'text-[#8C8270] hover:text-[#DFD5C0]'
            }`}
          >
            {includeLuckCards ? '★ Luck Cards: ON' : '☆ Luck Cards: OFF'}
          </button>

          <span className="text-[#3B332A]">|</span>

          <div className="flex items-center gap-3">
            {[
              { id: 'ZERO_BUFF', label: '0 Buff / Debuff' },
              { id: 'FULL_BREAK', label: 'Full Break' },
              { id: 'RAW_DAMAGE', label: 'Raw DMG' },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => onChangeOptMode(mode.id)}
                className={`pb-0.5 font-bold transition-colors cursor-pointer border-b-2 ${
                  scOptMode === mode.id
                    ? 'text-[#E6C78A] border-[#C8A464]'
                    : 'text-[#9E917A] border-transparent hover:text-[#EDE6D6]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chọn Spell Card & Mô tả chế độ */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-3 overflow-x-auto">
          {spellcards.map((sc, idx) => (
            <button
              key={sc.id || idx}
              type="button"
              onClick={() => onChangeScTab(idx)}
              className={`pb-1 font-serif font-bold text-xs sm:text-sm transition-colors whitespace-nowrap cursor-pointer border-b-2 ${
                activeScTab === idx
                  ? 'text-[#E6C78A] border-[#C8A464]'
                  : 'text-[#9E917A] border-transparent hover:text-[#EDE6D6]'
              }`}
            >
              {sc.card_title || sc.title || sc.name || `Spell Card ${idx + 1}`}
            </button>
          ))}
        </div>

        <span className="text-[11px] text-[#9E917A]">
          {scOptMode === 'FULL_BREAK'
            ? 'Full Break: Địch vỡ giáp (0.25x DEF), bỏ qua debuff Yin/Yang DEF'
            : scOptMode === 'RAW_DAMAGE'
            ? 'Raw DMG: Chỉ tính tổng hiệu ứng Element & Bullet Type cao nhất'
            : '0 Buff: Tính cả buff chỉ số bản thân và debuff DEF kẻ địch'}
        </span>
      </div>

      {/* Danh sách Story Card 2 cột không khung */}
      {loading && !activeCalculatorData ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 animate-pulse">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="min-h-[68px] py-3 border-b border-[#2E2821]/60 flex items-center gap-3">
              <div className="w-24 sm:w-28 aspect-[2/1] bg-[#24201B] rounded shrink-0" />
              <div className="flex-1 flex flex-col gap-2">
                <div className="h-4 w-1/2 bg-[#24201B] rounded" />
                <div className="h-3 w-3/4 bg-[#1C1915] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : displayedRecommendedCards.length === 0 ? (
        <div className="py-6 text-center text-xs sm:text-sm text-[#9E917A]">
          Không có Story Card tăng sát thương trực tiếp cho Spell Card này ở chế độ hiện tại.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
          {displayedRecommendedCards.slice(0, 12).map((card, idx) => (
            <StoryCardRecommendationItem
              key={
                card.entry_key ||
                `${card.storycard_id}-${card.luck_option_pair?.option_index ?? 'base'}-${idx}`
              }
              card={card}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default memo(RecommendedStoryCards);