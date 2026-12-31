import React, { useState, useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useStoryCardDetail } from '../hooks/useStoryCardDetail';
import { resolveFriendMeta } from '../utils/friendParsers';
import {
  toCloudImageUrl,
  getFriendDisplayUrl,
  getStoryCardImageUrl,
  getRoleIconUrl,
  getDirectionIconUrl,
  getStoryCardTypeIconUrl,
  applyCloudinaryTransform,
} from '../utils/imageUtils';
import RarityStars from '../components/RarityStars';
import RecommendedFriendsForCard from '../components/storycard/RecommendedFriendsForCard';

const STAT_LABEL_MAP = {
  'hp': 'HP',
  'yin_atk': 'Yin ATK',
  'yang_atk': 'Yang ATK',
  'yin_def': 'Yin DEF',
  'yang_def': 'Yang DEF',
  'agility': 'Agility'
};

const formatStatLabel = (label = '') => {
  if (!label) return '';
  const key = String(label).trim().toLowerCase();
  return STAT_LABEL_MAP[key] || label;
};

const buildFriendImageUrl = (friend) => {
  if (!friend) return null;
  return getFriendDisplayUrl(
    friend.image_url,
    friend.universe || friend.code,
    friend.name
  );
};

const getCharacterLockInfo = (eff, friendLookupMap) => {
  if (!eff) return null;

  const isCharLock =
    String(eff.role_lock || '').trim().toUpperCase() === 'CHAR' ||
    (eff.character_lock !== undefined &&
      eff.character_lock !== null &&
      String(eff.character_lock).trim() !== '' &&
      String(eff.character_lock) !== '0');

  if (!isCharLock) return null;

  const rawKey = String(eff.character_lock ?? eff.locked_friend_id ?? eff.friend_id ?? '').trim();
  if (!rawKey) return null;

  const matched = friendLookupMap?.get(rawKey.toLowerCase());
  if (matched) return matched;

  const match = rawKey.match(/^([A-Za-z0-9<>#&%+=-]+)\s+(.+)$/);
  if (match) {
    return {
      imageUrl: applyCloudinaryTransform(
        getFriendDisplayUrl('', match[1], match[2]),
        'c_limit,w_120,q_auto:good,f_auto'
      ),
      friend: null,
      label: `[${match[1]}] ${match[2]}`,
    };
  }

  return { imageUrl: null, friend: null, label: rawKey };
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

const isElementOrBulletEffect = (code = '', name = '', category = '') => {
  const text = `${code} ${name} ${category}`.toLowerCase();
  const pattern = /\b(element|bullet|elem|sun|moon|fire|water|wood|metal|earth|star|slash|laser|missile|ofuda|body|energy|liquid|heavy|sharp|spell|light|normal|resist|cut)\b/i;
  return pattern.test(text);
};

const isSpiritPowerUpEffect = (code = '', name = '') => {
  const text = `${code} ${name}`.toLowerCase();
  return (text.includes('spirit') || text.includes('sp')) && !text.includes('rate') && !text.includes('collection') && !text.includes('recovery');
};

const isSpCollectionRateEffect = (code = '', name = '') => {
  const text = `${code} ${name}`.toLowerCase();
  return (text.includes('sp') || text.includes('spirit')) && (text.includes('rate') || text.includes('collection'));
};

const getEffectUnit = (code = '', name = '', category = '') => {
  if (isElementOrBulletEffect(code, name, category) || isSpCollectionRateEffect(code, name)) {
    return '%';
  }
  if (isSpiritPowerUpEffect(code, name)) {
    return ' P';
  }
  return '';
};

const StoryCardDetail = () => {
  const {
    card,
    stats,
    effects,
    friends,
    loading,
    bestUsers,
    bestUsersLoading,
    spellCategory,
    setSpellCategory,
    optMode,
    setOptMode,
    friendSearch,
    setFriendSearch,
  } = useStoryCardDetail();

  const [isImageModalOpen, setIsImageModalOpen] = useState(false);

  useEffect(() => {
    if (!isImageModalOpen) {
      return;
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsImageModalOpen(false);
      }
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isImageModalOpen]);

  const location = useLocation();
  const stateCard = location.state?.card || null;

  const displayCard = card || stateCard;
  const displayStats = card ? stats : (stateCard?.stats ?? null);
  const displayEffects = card
    ? (Array.isArray(effects) ? effects : [])
    : (Array.isArray(stateCard?.effects) ? stateCard.effects : []);

  const friendLookupMap = useMemo(() => {
    const map = new Map();
    if (!Array.isArray(friends)) return map;
    for (const f of friends) {
      const meta = resolveFriendMeta(f);
      if (!meta) continue;
      const entry = {
        imageUrl: applyCloudinaryTransform(
          toCloudImageUrl(meta.avatarUrl || buildFriendImageUrl(f)),
          'c_limit,w_120,q_auto:good,f_auto'
        ),
        friend: { ...f, friend_id: meta.id ?? f.friend_id ?? f.id },
        label: meta.universe ? `[${meta.universe}] ${meta.name}` : meta.name,
      };
      const keys = [
        meta.id !== null && meta.id !== undefined ? String(meta.id).toLowerCase() : '',
        meta.name_id ? String(meta.name_id).toLowerCase() : '',
        meta.name ? String(meta.name).trim().toLowerCase() : '',
        meta.universe && meta.name
          ? `${String(meta.universe).toLowerCase()} ${String(meta.name).toLowerCase()}`
          : '',
      ].filter(Boolean);
      for (const k of keys) {
        if (!map.has(k)) map.set(k, entry);
      }
    }
    return map;
  }, [friends]);

  if (loading && !displayCard) {
    return (
      <div className="min-h-screen bg-[#0D0C0B] text-[#EDE6D6] p-4 sm:p-8">
        <div className="max-w-7xl mx-auto space-y-6 animate-pulse">
          <div className="h-9 w-36 bg-[#1C1A17] rounded-md" />
          <div className="flex flex-col md:flex-row gap-6">
            <div className="w-full md:w-64 aspect-[2/1] bg-[#1C1A17] rounded-lg" />
            <div className="flex-1 space-y-3">
              <div className="h-10 w-2/3 bg-[#1C1A17] rounded" />
              <div className="h-32 w-full bg-[#141210] rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!displayCard) {
    return (
      <div className="min-h-screen bg-[#0D0C0B] text-[#E6DEC8] flex justify-center items-center font-serif font-semibold">
        Story Card not found!
      </div>
    );
  }

  const cardDisplayImage = displayCard.display_image_url || getStoryCardImageUrl(displayCard.image_url);
  const cardThumbImage = applyCloudinaryTransform(cardDisplayImage, 'c_limit,w_800,q_auto:best,f_auto');

  const normalStatsList = [
    { label: 'HP', val: stats?.data?.hp },
    { label: 'Yin ATK', val: stats?.data?.yin_atk },
    { label: 'Yang ATK', val: stats?.data?.yang_atk },
    { label: 'Yin DEF', val: stats?.data?.yin_def },
    { label: 'Yang DEF', val: stats?.data?.yang_def },
    { label: 'Agility', val: stats?.data?.agility },
  ].filter(s => s.val && Number(s.val) > 0);

  const hasStats = stats?.is_random 
    ? (stats.data?.stat1_type || stats.data?.stat2_type) 
    : normalStatsList.length > 0;

  const baseEffects = effects.filter(eff => !eff.is_luck && !eff.is_ex && !eff.luck_group);
  const luckEffects = effects.filter(eff => eff.is_luck || eff.is_ex || eff.luck_group);

  let baseList = baseEffects;
  let luckPairs = [];

  if (baseEffects.length === 0 && luckEffects.length === 0 && effects.length > 0) {
    if (card.type?.toLowerCase() === 'luck' || card.is_luck) {
      baseList = [effects[0]];
      const remaining = effects.slice(1);
      for (let i = 0; i < remaining.length; i += 2) {
        luckPairs.push(remaining.slice(i, i + 2));
      }
    } else {
      baseList = effects;
    }
  } else if (luckEffects.length > 0) {
    const groupMap = {};
    let hasExplicitGroups = false;

    luckEffects.forEach((eff) => {
      if (eff.luck_group || eff.option_num) {
        hasExplicitGroups = true;
        const key = eff.luck_group || eff.option_num;
        if (!groupMap[key]) groupMap[key] = [];
        groupMap[key].push(eff);
      }
    });

    if (hasExplicitGroups) {
      Object.values(groupMap).forEach(pair => luckPairs.push(pair));
    } else {
      for (let i = 0; i < luckEffects.length; i += 2) {
        luckPairs.push(luckEffects.slice(i, i + 2));
      }
    }
  }

  const isLuckCard = luckPairs.length > 0;

  const renderCardArtwork = () => (
    <button
      type="button"
      onClick={() => setIsImageModalOpen(true)}
      title="Click to view full artwork"
      className="group relative w-full aspect-[2/1] bg-[#1C1A17] rounded-lg border border-[#594B38] hover:border-[#C8A464] p-1 overflow-hidden shadow-lg cursor-zoom-in transition-colors focus:outline-none focus:ring-2 focus:ring-[#C8A464]"
    >
      <img 
        src={cardThumbImage} 
        alt={displayCard.name} 
        loading="eager"
        decoding="async"
        className="w-full h-full object-cover rounded group-hover:scale-[1.03] transition-transform duration-300 [backface-visibility:hidden]"
        onError={(e) => {
          e.target.onerror = null;
          e.target.src = "https://via.placeholder.com/300x200?text=No+Image";
        }}
      />
      <span className="absolute bottom-2 right-2 bg-[#0D0C0B]/85 text-[#E6C78A] border border-[#594932] text-[10px] font-medium px-2 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 pointer-events-none">
        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0zM11 8v6m-3-3h6" />
        </svg>
        Zoom
      </span>
    </button>
  );

  const renderStatsBlock = (horizontal = false) => {
    if (!hasStats) return null;

    if (horizontal) {
      return (
        <div className="flex flex-wrap items-center gap-2">
          {stats?.is_random ? (
            <>
              {stats.data?.stat1_type && (
                <div className="flex items-center gap-2 bg-[#211E1A] px-3 py-1 rounded border border-[#383027] text-xs">
                  <span className="text-[#A89A82] font-normal">{formatStatLabel(stats.data.stat1_type)}:</span>
                  <span className="text-[#D4AF6A] font-bold font-sans tabular-nums">{stats.data.stat1_min} ~ {stats.data.stat1_max}</span>
                </div>
              )}
              {stats.data?.stat2_type && (
                <div className="flex items-center gap-2 bg-[#211E1A] px-3 py-1 rounded border border-[#383027] text-xs">
                  <span className="text-[#A89A82] font-normal">{formatStatLabel(stats.data.stat2_type)}:</span>
                  <span className="text-[#D4AF6A] font-bold font-sans tabular-nums">{stats.data.stat2_min} ~ {stats.data.stat2_max}</span>
                </div>
              )}
            </>
          ) : (
            normalStatsList.map((s) => (
              <div key={s.label} className="flex items-center gap-1.5 bg-[#211E1A] px-2.5 py-1 rounded border border-[#383027] text-xs">
                <span className="text-[#A89A82] uppercase font-normal text-[11px]">{formatStatLabel(s.label)}</span>
                <span className="font-bold text-[#D4AF6A] font-sans tabular-nums">+{s.val}</span>
              </div>
            ))
          )}
        </div>
      );
    }

    return (
      <div className="bg-[#141210] p-2.5 rounded-lg border border-[#3B332A]">
        {stats?.is_random ? (
          <div className="space-y-2 text-xs">
            {stats.data?.stat1_type && (
              <div className="flex justify-between items-center bg-[#1C1915] px-3 py-2 rounded border border-[#383027]">
                <span className="text-[#A89A82] uppercase tracking-wide text-[11px]">{formatStatLabel(stats.data.stat1_type)}</span>
                <span className="text-[#E6C78A] font-bold font-sans tabular-nums">{stats.data.stat1_min} ~ {stats.data.stat1_max}</span>
              </div>
            )}
            {stats.data?.stat2_type && (
              <div className="flex justify-between items-center bg-[#1C1915] px-3 py-2 rounded border border-[#383027]">
                <span className="text-[#A89A82] uppercase tracking-wide text-[11px]">{formatStatLabel(stats.data.stat2_type)}</span>
                <span className="text-[#E6C78A] font-bold font-sans tabular-nums">{stats.data.stat2_min} ~ {stats.data.stat2_max}</span>
              </div>
            )}
          </div>
        ) : (
          <div className={`grid ${normalStatsList.length === 1 ? 'grid-cols-1' : 'grid-cols-2'} gap-2 text-xs`}>
            {normalStatsList.map((s) => (
              <div key={s.label} className="bg-[#1C1915] px-2.5 py-2 rounded border border-[#383027] text-center">
                <div className="text-[#A89A82] text-[10px] font-normal uppercase tracking-wider">{formatStatLabel(s.label)}</div>
                <div className="font-bold text-[#E6C78A] font-sans tabular-nums text-sm mt-0.5">+{s.val}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderEffectRow = (eff, keyIndex) => {
    const code = eff.effect_code || '';
    const name = getFormattedEffectName(eff);
    const category = eff.category || '';
    
    const isElemOrBullet = isElementOrBulletEffect(code, name, category);
    const isSpUp = isSpiritPowerUpEffect(code, name);
    const unit = getEffectUnit(code, name, category);
    const charLockInfo = getCharacterLockInfo(eff, friends);
    const effectImgPath = getEffectIconPath(eff); 
    const directionImgPath = getDirectionIconUrl(eff.direction);

    const isStatus = category.toLowerCase().includes('status') || (!isElemOrBullet && !isSpUp && Boolean(eff.target));
    const sign = (isStatus && eff.direction === 'DOWN') ? '-' : '+';

    const hasTarget = !isElemOrBullet && Boolean(eff.target);
    const hasDuration = !isElemOrBullet && !isSpUp && eff.duration > 0;
    const roleUpper = String(eff.role_lock || '').trim().toUpperCase();
    const hasRoleLock = Boolean(roleUpper && roleUpper !== 'ALL' && roleUpper !== 'CHAR');
    const hasCharLock = Boolean(charLockInfo);
    const hasLock = hasRoleLock || hasCharLock;

    const charBadgeContent = hasCharLock && (
      <div
        className="group relative flex items-center gap-2 bg-[#211D18] hover:bg-[#2B251E] border border-[#594932] rounded-full pr-2.5 pl-1 py-0.5 transition-colors shrink-0"
        title={`Character Lock: ${charLockInfo.label}`}
      >
        {charLockInfo.imageUrl && (
          <div className="w-8 h-8 rounded-full overflow-hidden ring-1 ring-[#D4AF6A] bg-[#141210] shrink-0">
            <img
              src={charLockInfo.imageUrl}
              alt={charLockInfo.label}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover object-top scale-150 translate-y-1 transition-transform duration-200 group-hover:scale-[1.65]"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
          </div>
        )}
        <span className="text-[11px] font-semibold text-[#E6C78A] tracking-wide whitespace-nowrap">
          {charLockInfo.label}
        </span>
      </div>
    );

    return (
      <div 
        key={keyIndex} 
        className="py-2.5 px-1.5 border-b border-[#2B251E] last:border-b-0 flex items-center justify-between gap-3 min-h-[48px]"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {hasLock && (
            <div className="flex items-center gap-1.5 pr-2.5 border-r border-[#3B332A] shrink-0" title="Activation Requirement">
              {hasRoleLock && (
                <div className="w-7 h-7 flex items-center justify-center shrink-0">
                  <img 
                    src={getRoleIconUrl(eff.role_lock)} 
                    alt={eff.role_lock} 
                    title={`Class Lock: ${eff.role_lock}`}
                    loading="lazy"
                    decoding="async"
                    className="w-7 h-7 object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.8)]"
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                </div>
              )}

              {hasCharLock && (
                charLockInfo.friend?.friend_id ? (
                  <Link to={`/friends/${charLockInfo.friend.friend_id}`}>
                    {charBadgeContent}
                  </Link>
                ) : (
                  charBadgeContent
                )
              )}
            </div>
          )}

          <div className="w-7 h-7 flex items-center justify-center shrink-0 relative">
            {effectImgPath && (
              <img 
                src={effectImgPath} 
                alt={code} 
                loading="lazy"
                decoding="async"
                className="w-6 h-6 object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.8)]"
                onError={(e) => { e.target.style.display = 'none'; }}
              />
            )}

            {directionImgPath && (
              <img 
                src={directionImgPath} 
                alt={eff.direction} 
                title={`Direction: ${eff.direction}`}
                loading="lazy"
                decoding="async"
                className="w-3.5 h-3.5 object-contain absolute -bottom-0.5 -right-0.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                onError={(e) => { e.target.style.display = 'none'; }}
              />
            )}
          </div>

          <span className="font-semibold text-sm text-[#EDE6D6] truncate" title={name}>
            {name}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs shrink-0">
          {hasTarget && (
            <>
              <span className="text-[#A89A82] font-normal uppercase tracking-wider text-[11px]">
                {eff.target}
              </span>
              <span className="text-[#4F4539]">•</span>
            </>
          )}

          <span
            className={`font-bold font-sans tabular-nums tracking-tight text-[15px] ${
              eff.direction === 'DOWN'
                ? 'text-[#D4756A]'
                : 'text-[#E6C78A]'
            }`}
          >
            {sign}{eff.value}{unit}
          </span>

          {hasDuration && (
            <>
              <span className="text-[#4F4539]">•</span>
              <span className="text-[#9E917A] font-sans tabular-nums font-normal text-xs">
                {eff.duration} {eff.duration > 1 ? 'Turns' : 'Turn'}
              </span>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#0D0C0B] text-[#EDE6D6] p-4 sm:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Back Button & Card ID */}
        <div className="flex justify-between items-center pb-3 border-b border-[#2E2821]">
          <Link 
            to="/storycards" 
            className="bg-[#1C1A17] hover:bg-[#26221D] text-[#DFD5C0] border border-[#453C31] px-3.5 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-1.5"
          >
            <span>⬅</span> Back to List
          </Link>
          <div className="flex items-center gap-2">
            {isLuckCard && (
              <span className="text-[#D4AF6A] font-serif font-semibold text-xs bg-[#241E16] px-2.5 py-1 rounded border border-[#5C492E]">
                LUCK CARD
              </span>
            )}
            <span className="text-[#9E917A] font-sans tabular-nums font-normal text-xs bg-[#171513] px-2.5 py-1 rounded border border-[#2E2821]">
              ID: #{card.storycard_id}
            </span>
          </div>
        </div>

        {isLuckCard ? (
          <>
            <div className="bg-[#141210] p-4 sm:p-5 rounded-xl border border-[#3B332A] shadow-lg flex flex-col md:flex-row gap-5 items-stretch">
              <div className="w-full md:w-72 shrink-0 flex items-center">
                {renderCardArtwork()}
              </div>

              <div className="flex-1 flex flex-col justify-between gap-3.5 min-w-0">
                <div className="space-y-2.5 border-b border-[#2B251E] pb-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {card.type && (
                        <img 
                          src={getStoryCardTypeIconUrl(card.type)} 
                          alt={card.type}
                          title={card.type}
                          loading="lazy"
                          decoding="async"
                          className="w-8 h-8 object-contain shrink-0"
                          onError={(e) => { e.target.style.display = 'none'; }}
                        />
                      )}
                      <h1 className="text-xl sm:text-2xl font-bold text-[#E6C78A] font-serif leading-tight truncate">
                        {card.name}
                      </h1>
                    </div>
                    <RarityStars rarity={card.rarity} size="md" />
                  </div>

                  {renderStatsBlock(true)}
                </div>

                {baseList.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-serif font-bold uppercase tracking-wider text-[#9E917A]">
                      Default Effect
                    </div>
                    <div className="bg-[#1C1A17] px-3 py-1 rounded-lg border border-[#2E2821]">
                      {baseList.map((eff, index) => renderEffectRow(eff, `base-${index}`))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="text-xs font-serif font-bold uppercase tracking-wider text-[#C8A464]">
                  Luck Effect Options ({luckPairs.length} groups)
                </span>
                <div className="flex-1 h-px bg-[#2E2821]" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {luckPairs.map((pair, groupIdx) => (
                  <div 
                    key={`luck-group-${groupIdx}`} 
                    className="bg-[#141210] border border-[#3B332A] rounded-lg p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between border-b border-[#2B251E] pb-1.5">
                      <span className="text-xs font-serif font-bold text-[#C8A464] tracking-wider">
                        Option #<span className="font-sans tabular-nums">{groupIdx + 1}</span>
                      </span>
                    </div>
                    <div>
                      {pair.map((eff, effIdx) => renderEffectRow(eff, `luck-${groupIdx}-${effIdx}`))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <div className="w-full md:w-64 shrink-0 flex flex-col gap-3">
              {renderCardArtwork()}
              {renderStatsBlock(false)}
            </div>

            <div className="flex-1 w-full space-y-4">
              <div className="bg-[#171513] p-4 rounded-lg border border-[#473C2E] space-y-2">
                <div className="flex items-center gap-3">
                  {card.type && (
                    <img 
                      src={getStoryCardTypeIconUrl(card.type)} 
                      alt={card.type}
                      title={card.type}
                      loading="lazy"
                      decoding="async"
                      className="w-8 h-8 sm:w-10 sm:h-10 object-contain shrink-0"
                      onError={(e) => { e.target.style.display = 'none'; }}
                    />
                  )}
                  <h1 className="text-xl sm:text-2xl font-bold text-[#E6C78A] font-serif leading-tight">
                    {card.name}
                  </h1>
                </div>

                <div className="pl-1">
                  <RarityStars rarity={card.rarity} size="md" />
                </div>
              </div>

              {baseList.length > 0 && (
                <div className="bg-[#141210] px-3.5 py-1.5 rounded-lg border border-[#3B332A]">
                  {baseList.map((eff, index) => renderEffectRow(eff, `base-${index}`))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Danh sách nhân vật có Spell Card (LW / AoE / ST) hưởng lợi nhất */}
        <RecommendedFriendsForCard
          results={bestUsers}
          loading={bestUsersLoading}
          spellCategory={spellCategory}
          onChangeSpellCategory={setSpellCategory}
          mode={optMode}
          onChangeMode={setOptMode}
          searchInput={friendSearch}
          onChangeSearch={setFriendSearch}
          buildFriendImageUrl={buildFriendImageUrl}
        />

      </div>

      {/* Fullscreen Artwork Lightbox Modal */}
      {isImageModalOpen && (
        <div
          onClick={() => setIsImageModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-4 sm:p-8 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl flex items-center justify-between gap-4 mb-3 px-1"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <h2 className="text-sm sm:text-lg font-serif font-bold text-[#E6C78A] truncate">
                {card.name}
              </h2>
              <RarityStars rarity={card.rarity} size="sm" />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsImageModalOpen(false)}
                aria-label="Close image preview"
                className="bg-[#1C1A17] hover:bg-[#332722] text-[#EDE6D6] border border-[#453C31] px-3 py-1 rounded text-xs font-semibold transition-colors"
              >
                ✕ Close
              </button>
            </div>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-5xl max-h-[82vh] overflow-hidden rounded-xl border border-[#594B38] bg-[#141210] shadow-2xl"
          >
            <img
              src={cardDisplayImage}
              alt={card.name}
              className="block max-w-full max-h-[80vh] w-auto h-auto object-contain select-none"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = "https://via.placeholder.com/600x400?text=No+Image";
              }}
            />
          </div>

          <p className="text-[11px] text-[#9E917A] mt-2.5">
             Press ESC or click outside to close
          </p>
        </div>
      )}
    </div>
  );
};

export default StoryCardDetail;