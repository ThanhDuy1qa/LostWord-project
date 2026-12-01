import { memo } from 'react';
import { Link } from 'react-router-dom';
import { getStoryCardImageUrl } from '../utils/storyCardUtils';
import { getRoleIconUrl } from '../utils/characterUtils';
import RarityStars from './RarityStars';

// 🌟 Lấy Icon Hiệu Ứng chuẩn
const getEffectIconPath = (eff) => {
  if (!eff) return null;
  let rawUrl = eff.direction === 'DOWN'
    ? (eff.icon_down_url || eff.icon_up_url)
    : (eff.icon_up_url || eff.icon_down_url);

  if (!rawUrl) return null;
  rawUrl = rawUrl.replace(/^\/?public/, '');
  if (!rawUrl.startsWith('/') && !rawUrl.startsWith('http')) {
    rawUrl = `/${rawUrl}`;
  }
  return rawUrl.endsWith('.webp') ? rawUrl : `${rawUrl}.webp`;
};

// 🌟 Format Tên Hiệu Ứng
const getFormattedEffectName = (eff) => {
  const name = eff.effect_name || eff.effect_code || '';
  const category = (eff.category || '').toLowerCase();
  const isResist = category.includes('resist') || category.includes('cut') || category.includes('reduction') || (eff.effect_code || '').toLowerCase().includes('resist');

  if (isResist) {
    if (eff.tag && !name.toLowerCase().includes(eff.tag.toLowerCase())) {
      return `${eff.tag} Damage Resist`;
    }
    if (!name.toLowerCase().includes('resist') && !name.toLowerCase().includes('cut')) {
      return `${name} Damage Resist`;
    }
  }
  return name;
};

// 🌟 Xác định đơn vị (% hoặc P)
const getEffectUnit = (code = '', name = '', category = '') => {
  const text = `${code} ${name} ${category}`.toLowerCase();
  const isPercent =
    /\b(element|bullet|elem|sun|moon|fire|water|wood|metal|earth|star|slash|laser|missile|ofuda|body|energy|liquid|heavy|sharp|spell|light|normal|resist|cut)\b/i.test(text) ||
    ((text.includes('sp') || text.includes('spirit')) && (text.includes('rate') || text.includes('collection')));

  if (isPercent) return '%';
  if ((text.includes('spirit') || text.includes('sp')) && !text.includes('rate') && !text.includes('collection') && !text.includes('recovery')) {
    return ' P';
  }
  return '';
};

const StoryCardItem = ({ card, viewMode = 'grid', selectedEffects = [], eager = false }) => {
  if (!card) return null;

  const finalImageUrl = getStoryCardImageUrl(card.image_url);
  const typeImagePath = card.type ? encodeURI(`/image/type/${card.type.trim()}.png`) : '';

  const allEffects = Array.isArray(card.effects) ? card.effects : [];
  const baseEffects = allEffects.filter((e) => !e.is_luck);
  const luckEffects = allEffects.filter((e) => e.is_luck);

  const matchedLuckEffects = selectedEffects.length > 0
    ? luckEffects.filter((e) => selectedEffects.includes(e.effect_code))
    : [];

  // =========================================================================
  // CHẾ ĐỘ 1: LƯỚI ẢNH TO RÕ (GRID)
  // =========================================================================
  if (viewMode === 'grid') {
    return (
      <Link
        to={`/storycard/${card.storycard_id}`}
        className="rounded-xl overflow-hidden border border-[#3B332A] hover:border-[#C8A464] transition-all duration-200 flex flex-col shadow-lg group bg-[#141210] [content-visibility:auto] [contain-intrinsic-size:210px]"
      >
        <div className="aspect-[3/2] relative overflow-hidden bg-[#1C1A17]">
          <img
            src={finalImageUrl}
            alt={card.name}
            className="w-full h-full object-cover block group-hover:scale-105 transition-transform duration-300"
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            onError={(e) => {
              e.target.onerror = null;
              e.target.src = 'https://via.placeholder.com/300x200?text=No+Image';
            }}
          />

          {typeImagePath && (
            <div className="absolute top-2 left-2 w-8 h-8 z-10 bg-black/60 rounded-full p-1 border border-[#594B38] flex items-center justify-center">
              <img
                src={typeImagePath}
                alt={card.type}
                title={card.type}
                className="w-full h-full object-contain"
                loading="lazy"
                decoding="async"
                onError={(e) => { e.target.style.display = 'none'; }}
              />
            </div>
          )}

          {card.is_luck && (
            <span className="absolute top-2 right-2 bg-[#241E16]/95 text-[#D4AF6A] border border-[#5C492E] text-[11px] font-serif font-bold px-2 py-0.5 rounded">
              LUCK
            </span>
          )}
        </div>

        <div className="flex justify-center pt-2 pb-1">
          <RarityStars rarity={card.rarity} size="sm" />
        </div>

        <div className="text-[#EDE6D6] text-center pb-2.5 px-2 border-t border-[#2B251E] flex-grow flex items-center justify-center min-h-[44px]">
          <h3 className="text-xs sm:text-sm font-serif font-semibold line-clamp-2 leading-snug group-hover:text-[#E6C78A] transition-colors">
            {card.name}
          </h3>
        </div>
      </Link>
    );
  }

  // =========================================================================
  // CHẾ ĐỘ 2: HIỂN THỊ KÈM HIỆU ỨNG TRỰC TIẾP (DETAILED LIST)
  // =========================================================================
  const renderCompactEffect = (eff, idx, isLuckTag = false) => {
    const name = getFormattedEffectName(eff);
    const unit = getEffectUnit(eff.effect_code, name, eff.category);
    const iconPath = getEffectIconPath(eff);
    const isHighlighted = selectedEffects.includes(eff.effect_code);
    const isStatus = (eff.category || '').toLowerCase().includes('status') || Boolean(eff.target);
    const sign = isStatus && eff.direction === 'DOWN' ? '-' : '+';
    const hasRoleLock = Boolean(eff.role_lock && eff.role_lock !== 'ALL');

    return (
      <div
        key={idx}
        className={`py-1.5 px-2 rounded flex items-center justify-between gap-2 border-b border-[#2B251E] last:border-b-0 ${
          isHighlighted ? 'bg-[#292217]' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {hasRoleLock && (
            <img
              src={getRoleIconUrl(eff.role_lock)}
              alt={eff.role_lock}
              title={`Class: ${eff.role_lock}`}
              className="w-5 h-5 object-contain shrink-0"
              loading="lazy"
              decoding="async"
              onError={(e) => { e.target.style.display = 'none'; }}
            />
          )}

          {iconPath && (
            <img
              src={iconPath}
              alt={eff.effect_code}
              className="w-5 h-5 object-contain shrink-0 drop-shadow"
              loading="lazy"
              decoding="async"
              onError={(e) => { e.target.style.display = 'none'; }}
            />
          )}

          <span className={`text-xs sm:text-sm truncate ${isHighlighted ? 'text-[#E6C78A] font-semibold' : 'text-[#EDE6D6]'}`}>
            {name}
          </span>

          {isLuckTag && (
            <span className="text-[10px] font-serif text-[#C8A464] border border-[#4F402B] bg-[#1F1A13] px-1.5 rounded shrink-0">
              Luck #{eff.luck_group}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-xs shrink-0">
          {eff.target && (
            <>
              <span className="text-[#A89A82] text-[10px] uppercase">{eff.target}</span>
              <span className="text-[#4F4539]">•</span>
            </>
          )}
          <span
            className={`font-bold font-sans tabular-nums text-sm ${
              eff.direction === 'DOWN' ? 'text-[#D4756A]' : 'text-[#E6C78A]'
            }`}
          >
            {sign}{eff.value}{unit}
          </span>
          {eff.duration > 0 && (
            <>
              <span className="text-[#4F4539]">•</span>
              <span className="text-[#9E917A] font-sans tabular-nums text-xs">
                {eff.duration}T
              </span>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <Link
      to={`/storycard/${card.storycard_id}`}
      className="bg-[#141210] hover:bg-[#191613] border border-[#3B332A] hover:border-[#8C734B] rounded-xl p-3.5 transition-all duration-200 flex flex-col sm:flex-row gap-4 shadow-md group [content-visibility:auto] [contain-intrinsic-size:170px]"
    >
      {/* Cột trái: Ảnh Card */}
      <div className="w-full sm:w-60 shrink-0 flex items-center">
        <div className="w-full aspect-[3/2] relative rounded-lg overflow-hidden border border-[#594B38] bg-[#1C1A17]">
          <img
            src={finalImageUrl}
            alt={card.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            onError={(e) => {
              e.target.onerror = null;
              e.target.src = 'https://via.placeholder.com/300x200?text=No+Image';
            }}
          />

          {typeImagePath && (
            <img
              src={typeImagePath}
              alt={card.type}
              title={card.type}
              className="absolute top-2 left-2 w-8 h-8 object-contain drop-shadow"
              loading="lazy"
              decoding="async"
              onError={(e) => { e.target.style.display = 'none'; }}
            />
          )}

          {card.is_luck && (
            <span className="absolute bottom-2 right-2 bg-[#241E16]/95 text-[#D4AF6A] border border-[#5C492E] text-[10px] font-serif font-bold px-2 py-0.5 rounded">
              LUCK
            </span>
          )}
        </div>
      </div>

      {/* Cột phải: Tên + Sao + Hiệu ứng trực tiếp */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-2 border-b border-[#2B251E] pb-1.5">
          <h3 className="text-base sm:text-lg font-serif font-bold text-[#E6C78A] truncate group-hover:text-[#F3DFB6]">
            {card.name}
          </h3>
          <RarityStars rarity={card.rarity} size="sm" />
        </div>

        <div className="flex-1 flex flex-col justify-center">
          {baseEffects.map((eff, idx) => renderCompactEffect(eff, `base-${idx}`, false))}

          {matchedLuckEffects.map((eff, idx) => renderCompactEffect(eff, `luck-${idx}`, true))}

          {card.is_luck && matchedLuckEffects.length === 0 && (
            <div className="text-xs text-[#9E917A] italic pt-1 px-2">
              + {Math.ceil(luckEffects.length / 2)} Luck Effect Options (Click to view details)
            </div>
          )}

          {allEffects.length === 0 && (
            <div className="text-xs text-[#7D7260] italic px-2">No effect data</div>
          )}
        </div>
      </div>
    </Link>
  );
};

export default memo(StoryCardItem);