import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  getStoryCardImageUrl,
  getRoleIconUrl,
  getStoryCardTypeIconUrl,
  toCloudImageUrl,
  applyCloudinaryTransform,
} from '../utils/imageUtils';
import { isEffectCharLocked } from '../hooks/useStoryCards';
import RarityStars from './RarityStars';

const STAT_CONFIG = [
  { key: 'hp', label: 'HP', short: 'HP' },
  { key: 'agility', label: 'Agility', short: 'AGI' },
  { key: 'yang_atk', label: 'Yang ATK', short: 'Y.ATK' },
  { key: 'yin_atk', label: 'Yin ATK', short: 'I.ATK' },
  { key: 'yang_def', label: 'Yang DEF', short: 'Y.DEF' },
  { key: 'yin_def', label: 'Yin DEF', short: 'I.DEF' },
];

const STAT_LABEL_MAP = {
  hp: { label: 'HP', short: 'HP' },
  agility: { label: 'Agility', short: 'AGI' },
  spd: { label: 'Agility', short: 'AGI' },
  speed: { label: 'Agility', short: 'AGI' },
  yang_atk: { label: 'Yang ATK', short: 'Y.ATK' },
  yin_atk: { label: 'Yin ATK', short: 'I.ATK' },
  ying_atk: { label: 'Yin ATK', short: 'I.ATK' },
  yang_def: { label: 'Yang DEF', short: 'Y.DEF' },
  yin_def: { label: 'Yin DEF', short: 'I.DEF' },
  ying_def: { label: 'Yin DEF', short: 'I.DEF' },
};

const getCardStats = (card) => {
  if (!card) return [];

  const statsObj = card.stats || {};
  const dataObj = statsObj.data && typeof statsObj.data === 'object' ? statsObj.data : statsObj;
  const source = { ...dataObj, ...card };

  if (statsObj.is_random || source.stat1_type || source.stat2_type) {
    const randomList = [];
    [
      { type: source.stat1_type, min: source.stat1_min, max: source.stat1_max },
      { type: source.stat2_type, min: source.stat2_min, max: source.stat2_max },
    ].forEach((slot) => {
      if (!slot.type) return;
      const normKey = String(slot.type).trim().toLowerCase().replace('ying_', 'yin_');
      const meta = STAT_LABEL_MAP[normKey] || { label: slot.type, short: slot.type.toUpperCase() };
      const minVal = Number(slot.min ?? 0);
      const maxVal = Number(slot.max ?? minVal);
      if (minVal !== 0 || maxVal !== 0) {
        randomList.push({
          key: normKey,
          label: meta.label,
          short: meta.short,
          value: maxVal,
          displayText: minVal !== maxVal ? `${minVal}~${maxVal}` : `+${maxVal}`,
        });
      }
    });
    if (randomList.length > 0) return randomList;
  }

  return STAT_CONFIG.map((cfg) => {
    const rawVal =
      source[cfg.key] ??
      (cfg.key === 'agility' ? source.spd ?? source.speed : undefined) ??
      (cfg.key === 'yin_atk' ? source.ying_atk : undefined) ??
      (cfg.key === 'yin_def' ? source.ying_def : undefined);

    const numVal = Number(rawVal);
    return {
      ...cfg,
      value: Number.isFinite(numVal) && numVal !== 0 ? numVal : 0,
      displayText: numVal > 0 ? `+${numVal}` : `${numVal}`,
    };
  }).filter((item) => item.value !== 0);
};

const getEffectIconPath = (eff) => {
  if (!eff) return null;
  let rawUrl = eff.direction === 'DOWN'
    ? (eff.icon_down_url || eff.icon_up_url)
    : (eff.icon_up_url || eff.icon_down_url);

  if (!rawUrl) return null;
  rawUrl = String(rawUrl).trim().replace(/^\/?public/, '');
  if (!/\.(webp|png|jpg|jpeg)$/i.test(rawUrl)) {
    rawUrl = `${rawUrl}.webp`;
  }
  return toCloudImageUrl(rawUrl);
};

const getFormattedEffectName = (eff) => {
  const name = eff.effect_name || eff.effect_code || '';
  const category = (eff.category || '').toLowerCase();
  const isResist =
    category.includes('resist') ||
    category.includes('cut') ||
    category.includes('reduction') ||
    (eff.effect_code || '').toLowerCase().includes('resist');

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

const resolveLockedFriendFromEffect = (eff, friendLookupMap) => {
  if (!isEffectCharLocked(eff) || !friendLookupMap) return null;
  const rawKey = String(eff.character_lock ?? eff.locked_friend_id ?? eff.friend_id ?? '')
    .trim()
    .toLowerCase();
  return rawKey ? friendLookupMap.get(rawKey) || null : null;
};

const StoryCardItem = ({
  card,
  viewMode = 'grid',
  selectedEffects = [],
  sortStat = 'NONE',
  friendLookupMap,
  eager = false
}) => {
  const isDetailed = viewMode === 'detailed';

  const cardStats = useMemo(
    () => (isDetailed ? getCardStats(card) : []),
    [isDetailed, card]
  );

  const allEffects = Array.isArray(card?.effects) ? card.effects : [];

  const lockedCharMeta = useMemo(() => {
    if (!isDetailed) return null;
    for (const eff of allEffects) {
      const meta = resolveLockedFriendFromEffect(eff, friendLookupMap);
      if (meta) return meta;
    }
    return null;
  }, [isDetailed, allEffects, friendLookupMap]);

  if (!card) return null;

  const baseImageUrl = card.display_image_url || getStoryCardImageUrl(card.image_url);
  const finalImageUrl = applyCloudinaryTransform(baseImageUrl, 'c_limit,w_800,q_auto:best,f_auto');
  const typeImagePath = getStoryCardTypeIconUrl(card.type);

  const baseEffects = allEffects.filter((e) => !e.is_luck);
  const luckEffects = allEffects.filter((e) => e.is_luck);

  const focusedLuckOption = card.focusedLuckOption || null;
  const totalLuckOptions = Math.ceil(luckEffects.length / 2);

  // =========================================================================
  // CHẾ ĐỘ 1: LƯỚI ẢNH TO RÕ (GRID) - KHÔNG HIỂN THỊ STAT & KHÔNG HIỂN THỊ ICON
  // =========================================================================
  if (viewMode === 'grid') {
    return (
      <Link
        to={`/storycard/${card.storycard_id}`}
        state={{ card }}
        className="rounded-xl overflow-hidden border border-[#3B332A] hover:border-[#C8A464] transition-all duration-200 flex flex-col shadow-lg group bg-[#141210] [content-visibility:auto] [contain-intrinsic-size:235px]"
      >
        <div className="aspect-[2/1] relative overflow-hidden bg-[#1C1A17]">
          <img
            src={finalImageUrl}
            alt={card.name}
            className="w-full h-full object-cover block group-hover:scale-105 transition-transform duration-300 [backface-visibility:hidden]"
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            onError={(e) => {
              e.target.onerror = null;
              e.target.src = 'https://via.placeholder.com/300x200?text=No+Image';
            }}
          />

          {card.is_luck && (
            <span className="absolute top-2 right-2 bg-[#241E16]/95 text-[#D4AF6A] border border-[#5C492E] text-[11px] font-serif font-bold px-2 py-0.5 rounded">
              {focusedLuckOption ? `LUCK #${focusedLuckOption.groupId}` : 'LUCK'}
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
  // CHẾ ĐỘ 2: HIỂN THỊ KÈM STAT & HIỆU ỨNG TRỰC TIẾP (DETAILED LIST)
  // =========================================================================
  const renderCompactEffect = (eff, idx) => {
    const name = getFormattedEffectName(eff);
    const unit = getEffectUnit(eff.effect_code, name, eff.category);
    const iconPath = getEffectIconPath(eff);
    const isHighlighted = selectedEffects.includes(eff.effect_code);
    const isStatus = (eff.category || '').toLowerCase().includes('status') || Boolean(eff.target);
    const sign = isStatus && eff.direction === 'DOWN' ? '-' : '+';

    const charLockMeta = resolveLockedFriendFromEffect(eff, friendLookupMap);
    const isCharLock = isEffectCharLocked(eff);
    const hasRoleLock = !isCharLock && Boolean(eff.role_lock && eff.role_lock !== 'ALL');

    return (
      <div
        key={idx}
        className={`py-1.5 px-2.5 rounded flex items-center justify-between gap-2 border-b border-[#2B251E] last:border-b-0 ${
          isHighlighted ? 'bg-[#262017]' : ''
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {charLockMeta && (
            <div
              title={`Character Lock: [${charLockMeta.universe}] ${charLockMeta.name}`}
              className="w-7 h-7 rounded-full overflow-hidden ring-1 ring-[#C8A464] bg-[#0D0C0B] shrink-0"
            >
              <img
                src={toCloudImageUrl(charLockMeta.avatarUrl)}
                alt={charLockMeta.name}
                className="w-full h-full object-cover object-top scale-150 translate-y-0.5 [image-rendering:-webkit-optimize-contrast]"
                loading="lazy"
                decoding="async"
                onError={(e) => { e.currentTarget.parentElement.style.display = 'none'; }}
              />
            </div>
          )}

          {hasRoleLock && (
            <img
              src={getRoleIconUrl(eff.role_lock)}
              alt={eff.role_lock}
              title={`Class: ${eff.role_lock}`}
              className="w-6 h-6 object-contain shrink-0 contrast-110 [image-rendering:-webkit-optimize-contrast]"
              loading="lazy"
              decoding="async"
              onError={(e) => { e.target.style.display = 'none'; }}
            />
          )}

          {iconPath && (
            <img
              src={iconPath}
              alt={eff.effect_code}
              className="w-6 h-6 object-contain shrink-0 drop-shadow contrast-110 [image-rendering:-webkit-optimize-contrast]"
              loading="lazy"
              decoding="async"
              onError={(e) => { e.target.style.display = 'none'; }}
            />
          )}

          <span
            className={`text-xs sm:text-sm truncate ${
              isHighlighted ? 'text-[#E6C78A] font-semibold' : 'text-[#EDE6D6]'
            }`}
          >
            {name}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-xs shrink-0">
          {eff.target && (
            <>
              <span className="text-[#A89A82] text-[10px] uppercase">{eff.target}</span>
              <span className="text-[#4F4539]">•</span>
            </>
          )}
          <span className="font-bold font-sans tabular-nums text-sm text-[#E6C78A]">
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
      state={{ card }}
      className="bg-[#141210] hover:bg-[#191613] border border-[#3B332A] hover:border-[#8C734B] rounded-xl p-3.5 transition-all duration-200 flex flex-col sm:flex-row gap-4 shadow-md group [content-visibility:auto] [contain-intrinsic-size:185px]"
    >
      {/* Cột trái: Ảnh Card */}
      <div className="w-full sm:w-60 shrink-0 flex items-center">
        <div className="w-full aspect-[2/1] relative rounded-lg overflow-hidden border border-[#594B38] bg-[#1C1A17]">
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
            <div className="absolute top-2 left-2 w-8 h-8 rounded-full bg-black/75 border border-[#594B38] p-1 flex items-center justify-center shadow">
              <img
                src={typeImagePath}
                alt={card.type}
                title={card.type}
                className="w-full h-full object-contain contrast-110 [image-rendering:-webkit-optimize-contrast]"
                loading="lazy"
                decoding="async"
                onError={(e) => { e.target.parentElement.style.display = 'none'; }}
              />
            </div>
          )}

          {lockedCharMeta && (
            <div
              title={`Character Lock: [${lockedCharMeta.universe}] ${lockedCharMeta.name}`}
              className="absolute bottom-2 left-2 flex items-center gap-1.5 bg-[#141210]/95 border border-[#C8A464] rounded-full pr-2.5 pl-0.5 py-0.5 shadow-md"
            >
              <div className="w-7 h-7 rounded-full overflow-hidden ring-1 ring-[#D4AF6A] bg-[#0D0C0B] shrink-0">
                <img
                  src={toCloudImageUrl(lockedCharMeta.avatarUrl)}
                  alt={lockedCharMeta.name}
                  className="w-full h-full object-cover object-top scale-150 translate-y-0.5 [image-rendering:-webkit-optimize-contrast]"
                  loading="lazy"
                  onError={(e) => { e.currentTarget.parentElement.style.display = 'none'; }}
                />
              </div>
              <span className="text-[11px] font-semibold text-[#E6C78A] max-w-[120px] truncate">
                {lockedCharMeta.name}
              </span>
            </div>
          )}

          {card.is_luck && (
            <span className="absolute bottom-2 right-2 bg-[#241E16]/95 text-[#D4AF6A] border border-[#5C492E] text-[10px] font-serif font-bold px-2 py-0.5 rounded">
              {focusedLuckOption ? `LUCK #${focusedLuckOption.groupId}` : 'LUCK'}
            </span>
          )}
        </div>
      </div>

      {/* Cột phải: Tên + Sao + Stat + Hiệu ứng trực tiếp */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
        <div className="space-y-1.5 border-b border-[#2B251E] pb-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-base sm:text-lg font-serif font-bold text-[#E6C78A] truncate group-hover:text-[#F3DFB6]">
                {card.name}
              </h3>
              {focusedLuckOption && (
                <span className="text-[11px] font-serif font-bold text-[#C8A464] bg-[#241E16] border border-[#594932] px-2 py-0.5 rounded shrink-0">
                  Option #{focusedLuckOption.groupId}
                </span>
              )}
            </div>
            <RarityStars rarity={card.rarity} size="sm" />
          </div>

          {cardStats.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {cardStats.map((st) => {
                const isHighlighted = sortStat === st.key;
                return (
                  <span
                    key={st.key}
                    className={`inline-flex items-center gap-1 text-[11px] font-sans tabular-nums px-2 py-0.5 rounded border ${
                      isHighlighted
                        ? 'bg-[#2E261A] text-[#E6C78A] border-[#C8A464] font-bold shadow-sm'
                        : 'bg-[#1C1A17] text-[#DFD5C0] border-[#383027]'
                    }`}
                  >
                    <span className="text-[#9E917A]">{st.label}:</span>
                    <span className={isHighlighted ? 'text-[#F3DFB6]' : 'text-[#E6C78A] font-semibold'}>
                      {st.displayText}
                    </span>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex-1 flex flex-col justify-center space-y-1.5">
          {baseEffects.length > 0 && (
            <div>
              {baseEffects.map((eff, idx) => renderCompactEffect(eff, `base-${idx}`))}
            </div>
          )}

          {focusedLuckOption && (
            <div className="bg-[#1A1713] border border-[#453928] border-l-2 border-l-[#C8A464] rounded-r-lg overflow-hidden">
              {focusedLuckOption.pair.map((eff, effIdx) =>
                renderCompactEffect(eff, `luck-${focusedLuckOption.groupId}-${effIdx}`)
              )}
            </div>
          )}

          {card.is_luck && !focusedLuckOption && totalLuckOptions > 0 && (
            <div className="text-xs text-[#9E917A] italic pt-0.5 px-2">
              + {totalLuckOptions} Luck Effect {totalLuckOptions > 1 ? 'Options' : 'Option'} (Click to view details)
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