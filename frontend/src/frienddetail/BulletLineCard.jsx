import React, { memo } from 'react';
import { ELEMENT_STYLES, getPCostColumnStyle } from '../constants/friendDetailConfig';
import { resolveBulletIconUrl, getPropertyIconUrl } from '../utils/friendDetailHelpers';
import { normalizeBulletPropertyItem, formatBulletPropertyPreview } from '../utils/friendParsers';
import { toCloudImageUrl, getBulletIconUrl } from '../utils/imageUtils';

const BulletLineCard = ({
  bullet,
  bIndex,
  effectMap,
  effectDict = [],
  lineShareObj = null,
  modeBadgeLabel = '',
  compact = false,
  rebirthDiff = null,
}) => {
  const currentDamageType = (bullet.damage_type || bullet.damageType || 'YANG')
    .toString()
    .toUpperCase()
    .includes('YIN')
    ? 'YIN'
    : 'YANG';

  const currentElement = (
    bullet.element ||
    bullet.element_code ||
    bullet.element_type ||
    'NO_ELEMENT'
  )
    .toString()
    .toUpperCase()
    .replace(/\s+/g, '_');

  const currentBulletType = (bullet.bullet_type || bullet.type || 'NORMAL')
    .toString()
    .toUpperCase();

  const rawBulletUrl = resolveBulletIconUrl(currentBulletType, effectMap);
  const bulletIconUrl = rawBulletUrl
    ? toCloudImageUrl(rawBulletUrl)
    : getBulletIconUrl(currentBulletType);  const elemStyle = ELEMENT_STYLES[currentElement] || ELEMENT_STYLES.NO_ELEMENT;
  const isYin = currentDamageType === 'YIN';
  const pCostVal = bullet.p_cost ?? bullet.boost_cost ?? 0;

  const killersList = Array.isArray(bullet.killers)
    ? bullet.killers
    : typeof bullet.killers === 'string' && bullet.killers.trim()
    ? bullet.killers
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean)
    : [];

  const normalizedProps = (Array.isArray(bullet.properties) ? bullet.properties : []).map((prop) =>
    normalizeBulletPropertyItem(prop, effectDict)
  );

  const isUpgraded = rebirthDiff && rebirthDiff.status !== 'UNCHANGED';
  const isUnchangedInCompare = rebirthDiff && rebirthDiff.status === 'UNCHANGED';

  const hasSubDetails = killersList.length > 0 || normalizedProps.length > 0;

  return (
    <div
      className={`rounded-l-[28px] rounded-r-md transition-all ${
        isUpgraded
          ? 'ring-2 ring-[#FDE047] shadow-[0_0_18px_rgba(253,224,71,0.35)]'
          : isUnchangedInCompare
          ? 'opacity-70'
          : ''
      }`}
    >
      {/* Dải thông báo thay đổi khi Rebirth */}
      {isUpgraded && Array.isArray(rebirthDiff.badges) && rebirthDiff.badges.length > 0 && (
        <div className="bg-[#18131E] border-x-2 border-t-2 border-[#FDE047] rounded-tl-[24px] rounded-tr-md px-3 py-1 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#FDE047] text-[#111215]">
            {rebirthDiff.status === 'ADDED' ? 'NEW' : 'UPGRADED'}
          </span>
          {rebirthDiff.badges.map((badgeText, idx) => (
            <span
              key={idx}
              className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-[#2D1F36] text-[#FDE047] border border-[#C8A464]/70"
            >
              {badgeText}
            </span>
          ))}
        </div>
      )}

      <div
        style={{
          backgroundColor: elemStyle.bgHex,
          borderColor: isUpgraded ? '#FDE047' : elemStyle.borderHex,
        }}
        className={`${
          isUpgraded ? 'rounded-bl-[28px] rounded-br-md border-x-2 border-b-2' : 'rounded-l-[28px] rounded-r-md border-2'
        } shadow-md overflow-hidden flex items-stretch`}
      >
        {/* LEFT COLUMN: BULLET ICON */}
        <div
          className={`${
            compact ? 'w-14' : 'w-16 sm:w-20'
          } self-stretch bg-black/20 border-r border-black/25 flex flex-col items-center justify-center px-1 py-1.5 shrink-0 select-none`}
        >
          <div
            className={`${
              compact ? 'w-9 h-9' : 'w-11 h-11 sm:w-12 sm:h-12'
            } rounded-xl bg-[#14161B]/80 border-2 border-white/75 shadow-[0_2px_8px_rgba(0,0,0,0.45)] flex items-center justify-center p-1 overflow-hidden`}
          >
            <img
              src={bulletIconUrl}
              alt={currentBulletType}
              loading="lazy"
              className="w-full h-full object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]"
              onError={(e) => {
                if (e.currentTarget.src.endsWith('.webp')) {
                  e.currentTarget.src = e.currentTarget.src.replace(/\.webp$/i, '.png');
                } else {
                  e.currentTarget.style.display = 'none';
                }
              }}
            />
          </div>
          <span
            className={`mt-0.5 text-[8px] sm:text-[9px] font-black tracking-wider uppercase truncate max-w-full leading-tight ${
              elemStyle.isLightBg ? 'text-[#1E2024]' : 'text-white/95'
            }`}
          >
            {currentBulletType}
          </span>
        </div>

        {/* CENTER COLUMN: STATS + KILLERS + PROPERTIES */}
        <div className="flex-1 px-2.5 py-2 flex flex-col justify-center gap-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <div
              className={`w-10 h-7 rounded-lg flex flex-col items-center justify-center shrink-0 select-none ${
                isYin
                  ? 'bg-[#111215] text-white border border-[#111215] ring-1 ring-black/80 shadow-sm'
                  : 'bg-white text-[#111215] border border-white ring-1 ring-white/80 shadow-sm'
              }`}
            >
              <span className="text-[9px] font-black tracking-wider leading-none">
                {isYin ? 'YIN' : 'YANG'}
              </span>
              <span
                className={`mt-0.5 w-3.5 h-0.5 rounded-full ${isYin ? 'bg-white' : 'bg-[#111215]'}`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <div className="inline-flex items-center rounded-full overflow-hidden border border-[#2C3E4C] shadow-sm bg-[#FAF6EC]">
                <span className="bg-[#3B596E] text-white text-[9px] font-extrabold px-1.5 py-0.5 tracking-wide">
                  PWR
                </span>
                <span className="px-2 py-0.5 text-[#1D3547] font-extrabold text-[11px] tabular-nums">
                  {bullet.power ?? bullet.pwr ?? 0}
                </span>
              </div>

              <div className="inline-flex items-center rounded-full overflow-hidden border border-[#2C3E4C] shadow-sm bg-[#FAF6EC]">
                <span className="bg-[#3B596E] text-white text-[9px] font-extrabold px-1.5 py-0.5 tracking-wide">
                  ACC
                </span>
                <span className="px-2 py-0.5 text-[#1D3547] font-extrabold text-[11px] tabular-nums">
                  {bullet.accuracy ?? bullet.acc ?? 80}%
                </span>
              </div>

              <div className="inline-flex items-center rounded-full overflow-hidden border border-[#2C3E4C] shadow-sm bg-[#FAF6EC]">
                <span className="bg-[#3B596E] text-white text-[9px] font-extrabold px-1.5 py-0.5 tracking-wide">
                  CRI
                </span>
                <span className="px-2 py-0.5 text-[#1D3547] font-extrabold text-[11px] tabular-nums">
                  {bullet.crit_rate ?? bullet.crit ?? bullet.cri ?? 0}%
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 ml-auto">
              {lineShareObj && (
                <span
                  title={`Contributes ${lineShareObj.share_percent}% of total damage (${modeBadgeLabel})`}
                  className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#111215]/90 text-[#FDE047] border border-[#C8A464]/85 shadow-sm tabular-nums"
                >
                  {lineShareObj.share_percent}% DMG
                </span>
              )}

              <span
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${elemStyle.badgeClass}`}
              >
                L{bIndex + 1} · {currentElement.replace('_', ' ')}
              </span>
            </div>
          </div>

          {hasSubDetails && (
            <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-black/20">
              {killersList.length > 0 && (
                <div className="inline-flex flex-wrap items-center gap-1 mr-1">
                  <span className="inline-flex items-center justify-center bg-[#16181D]/90 border border-white/30 px-1.5 py-0.5 rounded shrink-0">
                   <img
  src={toCloudImageUrl('/image/inline/Killer.png')}
  alt="Killer"
  title="Killer"
  className="w-3 h-3 object-contain"
/>
                  </span>
                  {killersList.map((k, kIdx) => (
                    <span
                      key={kIdx}
                      className="text-[10px] font-bold bg-[#16181D]/90 text-white border border-white/30 px-1.5 py-0.5 rounded leading-tight"
                    >
                      {k}
                    </span>
                  ))}
                </div>
              )}

              {normalizedProps.map((item, pIdx) => {
                const iconSrc = getPropertyIconUrl(item, effectMap, effectDict);
                const previewText =
                  item.property_text || formatBulletPropertyPreview(item, effectDict);

                return (
                  <div
                    key={pIdx}
                    className="inline-flex items-center gap-1 bg-[#121318]/90 text-[#F3ECDC] px-1.5 py-0.5 rounded border border-white/25 shadow-sm"
                  >
                    {iconSrc && (
                      <img
                        src={iconSrc}
                        alt={item.property_code}
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="w-3.5 h-3.5 object-contain shrink-0"
                      />
                    )}
                    <span className="text-[10px] font-semibold leading-tight">{previewText}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: COUNT & P COST */}
        <div className="flex items-stretch shrink-0 border-l-2 border-black/40">
          <div
            className={`${
              compact ? 'w-11' : 'w-12 sm:w-14'
            } flex flex-col items-center justify-center px-1 border-r-2 transition-colors ${
              isYin
                ? 'bg-[#111215] text-white border-[#111215]'
                : 'bg-white text-[#111215] border-white'
            }`}
          >
            <span
              className={`text-[8px] font-bold uppercase leading-none mb-0.5 ${
                isYin ? 'text-neutral-400' : 'text-neutral-500'
              }`}
            >
              Count
            </span>
            <span className="font-serif font-extrabold text-xs">
              x{bullet.bullet_count ?? bullet.count ?? 1}
            </span>
          </div>

          <div
            className={`${
              compact ? 'w-8' : 'w-9 sm:w-10'
            } flex flex-col items-center justify-center px-1 ${getPCostColumnStyle(pCostVal)}`}
          >
            <span className="text-[8px] font-extrabold uppercase opacity-80 leading-none mb-0.5">
              P
            </span>
            <span className="font-extrabold text-xs">{pCostVal}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default memo(BulletLineCard);