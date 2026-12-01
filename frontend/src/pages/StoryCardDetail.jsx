import React from 'react';
import { Link } from 'react-router-dom';
import { useStoryCardDetail } from '../hooks/useStoryCardDetail';
import { getRoleIconUrl } from '../utils/characterUtils';
import RarityStars from '../components/RarityStars';

// 🌟 Tối ưu tra cứu ảnh O(1)
const charImageMap = Object.keys(
  import.meta.glob('/public/image/character/**/*.(png|jpg|jpeg|webp)', { eager: true })
).reduce((acc, pathKey) => {
  const cleanPath = pathKey.replace(/^\/public/, '');
  const normalizedKey = cleanPath.replace('/image/character/', '').toLowerCase();
  acc[normalizedKey] = cleanPath;
  return acc;
}, {});

const dirImageMap = Object.keys(
  import.meta.glob('/public/image/direction/**/*.(png|jpg|jpeg|webp)', { eager: true })
).reduce((acc, pathKey) => {
  const cleanPath = pathKey.replace(/^\/public/, '');
  const fileName = cleanPath.split('/').pop().split('.')[0].toLowerCase();
  acc[fileName] = cleanPath;
  return acc;
}, {});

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

const getCharacterLockImage = (charLockStr) => {
  if (!charLockStr) return null;
  const match = charLockStr.trim().match(/^([A-Za-z0-9]+)\s+(.+)$/);
  if (!match) return null;

  const searchKey = `${match[1]}/${match[2]}`.toLowerCase();
  const matchedKey = Object.keys(charImageMap).find(k => k.includes(searchKey));
  return matchedKey ? charImageMap[matchedKey] : null;
};

const getDirectionImage = (dir = '') => {
  if (!dir) return null;
  const cleanDir = dir.trim().toLowerCase();
  return dirImageMap[cleanDir] || `/image/direction/${dir}.png`;
};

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
  const { card, stats, effects, loading } = useStoryCardDetail();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0D0C0B] text-[#E6DEC8] flex justify-center items-center font-serif font-semibold">
        Loading Story Card details...
      </div>
    );
  }

  if (!card) {
    return (
      <div className="min-h-screen bg-[#0D0C0B] text-[#E6DEC8] flex justify-center items-center font-serif font-semibold">
        Story Card not found!
      </div>
    );
  }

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
      <div className="bg-[#171513] p-3.5 rounded-lg border border-[#332C24]">
        <div className="text-[11px] font-serif font-bold uppercase tracking-wider text-[#B5A58A] border-b border-[#2E2821] pb-1.5 mb-2.5">
          Base Stats
        </div>
        {stats?.is_random ? (
          <div className="space-y-2 text-xs">
            {stats.data?.stat1_type && (
              <div className="flex justify-between items-center bg-[#211E1A] px-2.5 py-1.5 rounded border border-[#383027]">
                <span className="text-[#C7B9A1] font-normal">{formatStatLabel(stats.data.stat1_type)}</span>
                <span className="text-[#D4AF6A] font-bold font-sans tabular-nums">{stats.data.stat1_min} ~ {stats.data.stat1_max}</span>
              </div>
            )}
            {stats.data?.stat2_type && (
              <div className="flex justify-between items-center bg-[#211E1A] px-2.5 py-1.5 rounded border border-[#383027]">
                <span className="text-[#C7B9A1] font-normal">{formatStatLabel(stats.data.stat2_type)}</span>
                <span className="text-[#D4AF6A] font-bold font-sans tabular-nums">{stats.data.stat2_min} ~ {stats.data.stat2_max}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 text-xs">
            {normalStatsList.map((s) => (
              <div key={s.label} className="bg-[#211E1A] px-2.5 py-1.5 rounded border border-[#383027] text-center">
                <div className="text-[#A89A82] text-[10px] font-normal uppercase tracking-wide">{formatStatLabel(s.label)}</div>
                <div className="font-bold text-[#D4AF6A] font-sans tabular-nums text-sm mt-0.5">+{s.val}</div>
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
    const charImgPath = getCharacterLockImage(eff.character_lock);
    const effectImgPath = getEffectIconPath(eff); 
    const directionImgPath = getDirectionImage(eff.direction);

    const isStatus = category.toLowerCase().includes('status') || (!isElemOrBullet && !isSpUp && Boolean(eff.target));
    const sign = (isStatus && eff.direction === 'DOWN') ? '-' : '+';

    const hasTarget = !isElemOrBullet && Boolean(eff.target);
    const hasDuration = !isElemOrBullet && !isSpUp && eff.duration > 0;
    const hasRoleLock = Boolean(eff.role_lock && eff.role_lock !== 'ALL');
    const hasCharLock = Boolean(charImgPath);
    const hasLock = hasRoleLock || hasCharLock;

    return (
      <div 
        key={keyIndex} 
        className="py-2 px-1.5 border-b border-[#2B251E] last:border-b-0 flex items-center justify-between gap-3 min-h-[42px]"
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
                <div className="w-7 h-7 flex items-center justify-center shrink-0">
                  <img 
                    src={charImgPath} 
                    alt={eff.character_lock} 
                    title={`Character Lock: ${eff.character_lock}`}
                    loading="lazy"
                    decoding="async"
                    className="w-6 h-6 object-cover rounded-full ring-1 ring-[#C8A464] drop-shadow"
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                </div>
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
      <div className="max-w-4xl mx-auto space-y-6">
        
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
                <div className="w-full aspect-[3/2] bg-[#1C1A17] rounded-lg border border-[#594B38] p-1 overflow-hidden shadow-md">
                  <img 
                    src={card.display_image_url} 
                    alt={card.name} 
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover rounded" 
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = "https://via.placeholder.com/300x200?text=No+Image";
                    }}
                  />
                </div>
              </div>

              <div className="flex-1 flex flex-col justify-between gap-3.5 min-w-0">
                <div className="space-y-2 border-b border-[#2B251E] pb-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {card.type && (
                        <img 
                          src={`/image/type/${card.type.trim()}.png`} 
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
            <div className="w-full md:w-64 shrink-0 flex flex-col gap-4">
              <div className="w-full aspect-[3/2] bg-[#1C1A17] rounded-lg border border-[#594B38] p-1 overflow-hidden shadow-lg">
                <img 
                  src={card.display_image_url} 
                  alt={card.name} 
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover rounded" 
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = "https://via.placeholder.com/300x200?text=No+Image";
                  }}
                />
              </div>

              {renderStatsBlock(false)}
            </div>

            <div className="flex-1 w-full space-y-4">
              <div className="bg-[#171513] p-4 rounded-lg border border-[#473C2E] space-y-2">
                <div className="flex items-center gap-3">
                  {card.type && (
                    <img 
                      src={`/image/type/${card.type.trim()}.png`} 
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

      </div>
    </div>
  );
};

export default StoryCardDetail;