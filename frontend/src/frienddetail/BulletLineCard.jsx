// src/frienddetail/BulletLineCard.jsx
import React, { memo, useMemo, useState } from 'react';
import { ELEMENT_STYLES } from '../constants/friendDetailConfig';
import { resolveBulletIconUrl, getPropertyIconUrl } from '../utils/friendDetailHelpers';
import { normalizeBulletPropertyItem, formatBulletPropertyPreview } from '../utils/friendParsers';
import { toCloudImageUrl, getBulletIconUrl } from '../utils/imageUtils';

// Màu cột thanh P giống trong game (0P -> 1P -> 2P -> 3P)
const getGamePBarColor = (pCost) => {
  const val = Number(pCost) || 0;
  if (val === 0) return 'bg-gradient-to-b from-[#FFFFFF] to-[#EAEAEA] text-[#5B5B5B] border-[#CCCCCC]';
  if (val === 1) return 'bg-gradient-to-b from-[#FFD25A] to-[#F5A623] text-white border-[#D98A14]';
  if (val === 2) return 'bg-gradient-to-b from-[#F5922E] to-[#E6631C] text-white border-[#C44D10]';
  return 'bg-gradient-to-b from-[#EC4848] to-[#C82828] text-white border-[#9E1C1C]';
};

const EMPTY_DICT = [];

// Lớp SVG tạo hiệu ứng chấm bi halftone: trên hẹp, dưới rộng, khớp sát đường chéo
const GameHalftoneOverlay = memo(({ isYin, elemColor }) => {
  const rightBg = isYin ? '#0A2628' : '#E0F7F5';
  const dotColor = isYin ? '#0A2628' : '#E0F7F5';

  return (
    <svg
      className="pointer-events-none absolute right-0 top-0 bottom-0 h-full w-44 sm:w-52 select-none"
      viewBox="0 0 200 64"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
    >
      <polygon points="92,0 200,0 200,64 78,64" fill={rightBg} />
      <line x1="184" y1="0" x2="184" y2="64" stroke="#18181B" strokeWidth="1.5" />

      <g transform="skewX(-12) translate(8, 0)">
        {[8, 22, 36, 50].map((y) => (
          <circle key={`c1-${y}`} cx="42" cy={y} r="1.0" fill={dotColor} />
        ))}
        {[1, 15, 29, 43, 57].map((y) => (
          <circle key={`c2-${y}`} cx="50" cy={y} r="1.7" fill={dotColor} />
        ))}
        {[8, 22, 36, 50].map((y) => (
          <circle key={`c3-${y}`} cx="58" cy={y} r="2.6" fill={dotColor} />
        ))}
        {[1, 15, 29, 43, 57].map((y) => (
          <circle key={`c4-${y}`} cx="66" cy={y} r="3.6" fill={dotColor} />
        ))}
        {[8, 22, 36, 50].map((y) => (
          <circle key={`c5-${y}`} cx="74" cy={y} r="4.5" fill={dotColor} />
        ))}

        {[1, 15, 29, 43, 57].map((y) => (
          <circle key={`r1-${y}`} cx="82" cy={y} r="3.5" fill={elemColor} opacity="0.95" />
        ))}
        {[8, 22, 36, 50].map((y) => (
          <circle key={`r2-${y}`} cx="90" cy={y} r="2.4" fill={elemColor} opacity="0.85" />
        ))}
        {[1, 15, 29, 43, 57].map((y) => (
          <circle key={`r3-${y}`} cx="99" cy={y} r="1.6" fill={elemColor} opacity="0.7" />
        ))}
        {[8, 22, 36, 50].map((y) => (
          <circle key={`r4-${y}`} cx="110" cy={y} r="1.1" fill={elemColor} opacity="0.55" />
        ))}
        {[1, 15, 29, 43, 57].map((y) => (
          <circle key={`r5-${y}`} cx="122" cy={y} r="0.8" fill={elemColor} opacity="0.4" />
        ))}
      </g>
    </svg>
  );
});

const BulletLineCard = ({
  bullet,
  effectMap,
  effectDict = EMPTY_DICT,
  lineShareObj = null,
  modeBadgeLabel = '',
  compact = false,
  rebirthDiff = null,
}) => {
  const [showKillers, setShowKillers] = useState(false);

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
    : getBulletIconUrl(currentBulletType);

  const elemStyle = ELEMENT_STYLES[currentElement] || ELEMENT_STYLES.NO_ELEMENT;
  const isYin = currentDamageType === 'YIN';
  const pCostVal = Number(bullet.p_cost ?? bullet.boost_cost ?? 0);
  const bulletCount = bullet.bullet_count ?? bullet.count ?? 1;

  const killersList = useMemo(
    () =>
      Array.isArray(bullet.killers)
        ? bullet.killers
        : typeof bullet.killers === 'string' && bullet.killers.trim()
        ? bullet.killers.split(',').map((k) => k.trim()).filter(Boolean)
        : [],
    [bullet.killers]
  );

  const normalizedProps = useMemo(
    () =>
      (Array.isArray(bullet.properties) ? bullet.properties : []).map((prop) =>
        normalizeBulletPropertyItem(prop, effectDict)
      ),
    [bullet.properties, effectDict]
  );

  const hasSubDetails = killersList.length > 0 || normalizedProps.length > 0;
  const isUnchangedInCompare = rebirthDiff && rebirthDiff.status === 'UNCHANGED';
  const highlightOuter = Boolean(rebirthDiff?.hasInlineChange);

  const pwrChanged = Boolean(rebirthDiff?.changedStats?.pwr);
  const accChanged = Boolean(rebirthDiff?.changedStats?.acc);
  const criChanged = Boolean(rebirthDiff?.changedStats?.cri);
  const hasKillerChanged = (rebirthDiff?.addedKillers?.length || 0) > 0;
  const changedPropsSet = useMemo(
    () => new Set(rebirthDiff?.changedProps || []),
    [rebirthDiff?.changedProps]
  );

  const changedPillClass =
    'bg-[#2B2216] text-[#E6C78A] ring-1 ring-[#C8A464] border border-[#C8A464]';
  const normalPillClass = 'bg-black/45 text-white';

  const subDetailsContent = hasSubDetails ? (
    <>
      {killersList.length > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setShowKillers((prev) => !prev);
          }}
          aria-expanded={showKillers}
          aria-label={`Killers: ${killersList.join(', ')}`}
          title="Tap to show/hide killers"
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border max-w-full cursor-pointer sm:cursor-default sm:pointer-events-none transition-colors ${
            hasKillerChanged
              ? 'bg-[#2B2216] text-[#E6C78A] border-[#C8A464] ring-1 ring-[#C8A464]'
              : showKillers
              ? 'bg-black/75 text-white border-white/45'
              : 'bg-black/50 text-white border-white/20'
          }`}
        >
          <img
            src={toCloudImageUrl('/image/inline/Killer.png')}
            alt="Killer"
            loading="lazy"
            decoding="async"
            className="w-3.5 h-3.5 object-contain shrink-0"
          />
          {!showKillers && (
            <span className="sm:hidden text-[9px] font-extrabold leading-none opacity-85">
              {killersList.length}
            </span>
          )}
          <span
            className={`${
              showKillers ? 'inline' : 'hidden'
            } sm:inline text-[10px] font-bold leading-snug text-left break-words`}
          >
            {killersList.join(', ')}
          </span>
        </button>
      )}

      {normalizedProps.map((item, pIdx) => {
        const rawIconSrc = getPropertyIconUrl(item, effectMap, effectDict);
        const iconSrc = rawIconSrc ? toCloudImageUrl(rawIconSrc) : '';
        const previewText =
          item.property_text || formatBulletPropertyPreview(item, effectDict);
        const isPropChanged = changedPropsSet.has((previewText || '').trim());

        return (
          <div
            key={pIdx}
            title={previewText}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border max-w-full ${
              isPropChanged
                ? 'bg-[#2B2216] text-[#E6C78A] border-[#C8A464] ring-1 ring-[#C8A464]'
                : 'bg-black/50 text-[#F3ECDC] border-white/20'
            }`}
          >
            {iconSrc && (
              <img
                key={iconSrc}
                src={iconSrc}
                alt={item.property_code}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="w-3.5 h-3.5 object-contain shrink-0"
              />
            )}
            {!compact && (
              <span className="text-[10px] font-semibold leading-snug break-words">
                {previewText}
              </span>
            )}
          </div>
        );
      })}
    </>
  ) : null;

  return (
    <div className={`transition-all ${isUnchangedInCompare ? 'opacity-65' : ''}`}>
      {/* HÀNG THẺ BULLET LINE + CỘT P */}
      <div className="flex items-stretch gap-1 sm:gap-1.5">
        {/* THANH ĐẠN CHÍNH */}
        <div
          style={{
            backgroundColor: elemStyle.bgHex,
            borderColor: highlightOuter ? '#C8A464' : '#18181B',
          }}
          className={`relative flex-1 min-w-0 rounded-l-2xl sm:rounded-l-full rounded-r-sm border-2 border-b-[4px] shadow-sm overflow-hidden flex flex-col justify-center ${
            highlightOuter ? 'ring-1 ring-[#C8A464]/80' : ''
          }`}
        >
          {/* Lớp halftone giống game */}
          <GameHalftoneOverlay isYin={isYin} elemColor={elemStyle.bgHex} />

          {/* HÀNG TRÊN: ICON + CHỈ SỐ + xCOUNT */}
          <div className="relative z-10 flex items-center w-full">
            {/* 1. ĐẦU TRÁI: ICON ĐẠN TRÒN VIỀN TRẮNG */}
            <div className="shrink-0 pl-1 pr-1.5 sm:pl-1.5 sm:pr-2 py-1.5 flex items-center justify-center">
              <div
                className={`${
                  compact ? 'w-8 h-8 sm:w-9 sm:h-9' : 'w-8 h-8 sm:w-12 sm:h-12'
                } rounded-full bg-white border-2 sm:border-[2.5px] border-[#1F2937] shadow-[0_2px_6px_rgba(0,0,0,0.5)] flex items-center justify-center p-0.5 sm:p-1 overflow-hidden`}
              >
                <img
                  key={bulletIconUrl}
                  src={bulletIconUrl}
                  alt={currentBulletType}
                  title={currentBulletType}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    if (e.currentTarget.src.endsWith('.webp')) {
                      e.currentTarget.src = e.currentTarget.src.replace(/\.webp$/i, '.png');
                    } else {
                      e.currentTarget.style.display = 'none';
                    }
                  }}
                />
              </div>
            </div>

            {/* 2. GIỮA: CHỈ SỐ DÒNG TRÊN + (DESKTOP) KILLER/PROPERTY DÒNG DƯỚI */}
            <div className="flex-1 min-w-0 py-1.5 pr-0.5 sm:pr-2 flex flex-col justify-center gap-1">
              {/* Dòng 1: PWR / ACC / CRI cố định 1 hàng + % DMG */}
              <div className="flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 gap-y-1">
                <div className="flex flex-nowrap items-center gap-0.5 sm:gap-1 text-[9px] sm:text-[10px] font-extrabold tabular-nums whitespace-nowrap">
                  <span
                    className={`px-1 sm:px-1.5 py-0.5 rounded-full backdrop-blur-[1px] shrink-0 tracking-tight sm:tracking-normal ${
                      pwrChanged ? changedPillClass : normalPillClass
                    }`}
                  >
                    PWR {bullet.power ?? bullet.pwr ?? 0}
                  </span>
                  <span
                    className={`px-1 sm:px-1.5 py-0.5 rounded-full backdrop-blur-[1px] shrink-0 tracking-tight sm:tracking-normal ${
                      accChanged ? changedPillClass : normalPillClass
                    }`}
                  >
                    ACC {bullet.accuracy ?? bullet.acc ?? 80}%
                  </span>
                  <span
                    className={`px-1 sm:px-1.5 py-0.5 rounded-full backdrop-blur-[1px] shrink-0 tracking-tight sm:tracking-normal ${
                      criChanged ? changedPillClass : normalPillClass
                    }`}
                  >
                    CRI {bullet.crit_rate ?? bullet.crit ?? bullet.cri ?? 0}%
                  </span>
                </div>

                {lineShareObj && (
                  <span
                    title={`Contributes ${lineShareObj.share_percent}% of total damage (${modeBadgeLabel})`}
                    className="text-[9px] sm:text-[10px] font-black px-1.5 py-0.5 rounded-full bg-[#111215]/85 text-[#E6C78A] border border-[#C8A464]/80 tabular-nums shrink-0"
                  >
                    {lineShareObj.share_percent}% DMG
                  </span>
                )}
              </div>

              {/* Dòng 2 (Desktop): Icon Killer + Properties xếp ngang sát nhau */}
              {hasSubDetails && (
                <div className="hidden sm:flex flex-wrap items-center gap-1">
                  {subDetailsContent}
                </div>
              )}
            </div>

            {/* 3. PHẢI: SỐ LƯỢNG ĐẠN LỚN CÓ VIỀN GIỐNG GAME */}
            <div className="shrink-0 pr-1.5 sm:pr-5 pl-0.5 sm:pl-1 flex items-center justify-end min-w-[34px] sm:min-w-[68px] select-none">
              <span
                style={{
                  WebkitTextStroke: '1.5px #1E293B',
                  paintOrder: 'stroke fill',
                }}
                className="font-sans font-black text-base sm:text-2xl tracking-tight tabular-nums leading-none text-white drop-shadow-[0_1px_0_rgba(0,0,0,0.65)]"
              >
                x{bulletCount}
              </span>
            </div>
          </div>

          {/* HÀNG DƯỚI (Mobile only): Killer (bấm để xem) + Properties trải full chiều ngang */}
          {hasSubDetails && (
            <div className="relative z-10 flex sm:hidden flex-wrap items-center gap-1 px-2 pb-1.5 pt-1 border-t border-black/20 bg-black/15">
              {subDetailsContent}
            </div>
          )}
        </div>

        {/* CỘT THANH P BÊN PHẢI GIỐNG GAME */}
        <div
          title={`Boost Cost: ${pCostVal}P`}
          className={`w-6 sm:w-8 shrink-0 rounded-md border flex flex-col items-center justify-center shadow-sm select-none ${getGamePBarColor(
            pCostVal
          )}`}
        >
          <span className="text-[9px] sm:text-[10px] font-black leading-none">{pCostVal}P</span>
        </div>
      </div>
    </div>
  );
};

export default memo(BulletLineCard);
