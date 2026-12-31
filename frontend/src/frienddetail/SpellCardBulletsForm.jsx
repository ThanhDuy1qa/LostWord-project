import React, { memo, useMemo } from 'react';
import {
  DAMAGE_TYPES,
  ELEMENTS,
  BULLET_TYPES,
  ELEMENT_STYLES,
  getPCostColumnStyle,
} from '../constants/friendDetailConfig';
import { resolveBulletIconUrl } from '../utils/friendDetailHelpers';
import { toCloudImageUrl, getBulletIconUrl } from '../utils/imageUtils';

const SpellCardBulletsForm = ({ bullet, bIndex, effectDict = [], effectMap, onChange }) => {
  if (!bullet) return null;

  const resolvedMap = useMemo(() => {
    if (effectMap instanceof Map) return effectMap;
    const map = new Map();
    for (const item of effectDict) {
      if (item?.effect_code) map.set(String(item.effect_code).toUpperCase(), item);
    }
    return map;
  }, [effectMap, effectDict]);

  const handleChange = (field, value) => {
    onChange({
      ...bullet,
      [field]: value,
      ...(field === 'damage_type' ? { damageType: value } : {}),
      ...(field === 'bullet_type' ? { type: value } : {}),
      ...(field === 'element' ? { element_type: value, element_code: value } : {}),
    });
  };

  const currentDamageType = useMemo(() => {
    const raw = (bullet.damage_type || bullet.damageType || 'YANG').toString().toUpperCase();
    return raw.includes('YIN') ? 'YIN' : 'YANG';
  }, [bullet.damage_type, bullet.damageType]);

  const currentElement = useMemo(() => {
    return (bullet.element || bullet.element_code || bullet.element_type || 'NO_ELEMENT')
      .toString()
      .toUpperCase()
      .replace(/\s+/g, '_');
  }, [bullet.element, bullet.element_code, bullet.element_type]);

  const currentBulletType = useMemo(() => {
    return (bullet.bullet_type || bullet.type || 'NORMAL').toString().toUpperCase();
  }, [bullet.bullet_type, bullet.type]);

  const bulletIconUrl = useMemo(() => {
    const helperUrl = resolveBulletIconUrl(currentBulletType, resolvedMap);
    return helperUrl ? toCloudImageUrl(helperUrl) : getBulletIconUrl(currentBulletType);
  }, [currentBulletType, resolvedMap]);

  const elemStyle = ELEMENT_STYLES[currentElement] || ELEMENT_STYLES.NO_ELEMENT;
  const isYin = currentDamageType === 'YIN';
  const pCostVal = bullet.p_cost ?? 0;

  return (
    <div
      style={{
        backgroundColor: elemStyle.bgHex,
        borderColor: elemStyle.borderHex,
      }}
      className="rounded-xl md:rounded-l-[48px] md:rounded-r-md border-2 shadow-lg overflow-hidden flex flex-col md:flex-row items-stretch transition-colors"
    >
      {/* CỘT 1: Mobile thành thanh header ngang, Desktop đứng dọc bên trái */}
      <div
        title={`Bullet Type: ${currentBulletType}`}
        className="w-full md:w-28 self-stretch bg-black/20 border-b md:border-b-0 md:border-r border-black/25 flex flex-row md:flex-col items-center justify-between md:justify-center gap-2 px-3 py-2 md:p-2 shrink-0 select-none"
      >
        <div className="flex items-center md:flex-col gap-2 md:gap-1 min-w-0">
          <div className="w-10 h-10 md:w-[72px] md:h-[72px] rounded-xl md:rounded-2xl bg-[#14161B]/80 border-2 border-white/75 shadow-[0_3px_10px_rgba(0,0,0,0.45)] flex items-center justify-center p-1 md:p-1.5 overflow-hidden shrink-0">
            <img
              key={bulletIconUrl}
              src={bulletIconUrl}
              alt={currentBulletType}
              title={currentBulletType}
              loading="lazy"
              className="w-full h-full object-contain"
              onLoad={(e) => {
                e.currentTarget.style.display = '';
              }}
              onError={(e) => {
                const fallbackCloud = getBulletIconUrl(currentBulletType);
                if (e.currentTarget.src !== fallbackCloud && !e.currentTarget.dataset.retried) {
                  e.currentTarget.dataset.retried = '1';
                  e.currentTarget.src = fallbackCloud;
                } else if (e.currentTarget.src.endsWith('.webp')) {
                  e.currentTarget.src = e.currentTarget.src.replace(/\.webp$/i, '.png');
                } else {
                  e.currentTarget.style.display = 'none';
                }
              }}
            />
          </div>
          <span
            className={`text-[11px] md:text-[10px] font-black tracking-wider uppercase truncate max-w-full ${
              elemStyle.isLightBg ? 'text-[#1E2024]' : 'text-white/95'
            }`}
          >
            {currentBulletType}
          </span>
        </div>

        {/* Nhãn Line & Element trên mobile */}
        <span
          className={`md:hidden shrink-0 text-[10px] font-extrabold px-2 py-0.5 rounded-full border whitespace-nowrap ${elemStyle.badgeClass}`}
        >
          Line {bIndex + 1} · {currentElement.replace('_', ' ')}
        </span>
      </div>

      {/* CỘT 2 (Ở GIỮA): YIN/YANG + VIÊN THUỐC PWR / ACC / CRI + HÀNG INPUT */}
      <div className="flex-1 p-3 flex flex-col justify-center gap-2.5 min-w-0">
        {/* HÀNG TRÊN */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* NÚT CHUYỂN ĐỔI YIN / YANG */}
          <button
            type="button"
            onClick={() => handleChange('damage_type', isYin ? 'YANG' : 'YIN')}
            title="Click to switch Yin / Yang"
            className={`w-12 h-11 rounded-2xl flex flex-col items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer select-none ${
              isYin
                ? 'bg-[#111215] text-white border-2 border-white ring-2 ring-black/60 shadow-[0_0_10px_rgba(255,255,255,0.45)]'
                : 'bg-white text-[#111215] border-2 border-[#2B2F36] ring-2 ring-white/70 shadow-[0_2px_8px_rgba(0,0,0,0.35)]'
            }`}
          >
            <span className="text-[11px] font-black tracking-wider leading-none">
              {isYin ? 'YIN' : 'YANG'}
            </span>
            <span
              className={`mt-1 w-5 h-1 rounded-full ${
                isYin ? 'bg-white' : 'bg-[#111215]'
              }`}
            />
          </button>

          {/* 3 VIÊN THUỐC CHỈ SỐ: PWR | ACC | CRI */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 flex-1 min-w-0">
            {/* PWR PILL */}
            <div className="inline-flex items-center rounded-full overflow-hidden border border-[#2C3E4C] shadow-sm bg-[#FAF6EC] shrink-0">
              <span className="bg-[#3B596E] text-white text-[10px] sm:text-[11px] font-extrabold px-2 sm:px-2.5 py-1 tracking-wide">
                PWR
              </span>
              <input
                type="number"
                step="any"
                value={bullet.power ?? 0}
                onChange={(e) => handleChange('power', parseFloat(e.target.value) || 0)}
                className="w-12 sm:w-14 bg-[#FAF6EC] text-[#1D3547] font-extrabold text-xs text-center py-1 px-1 outline-none"
              />
            </div>

            {/* ACC PILL */}
            <div className="inline-flex items-center rounded-full overflow-hidden border border-[#2C3E4C] shadow-sm bg-[#FAF6EC] shrink-0">
              <span className="bg-[#3B596E] text-white text-[10px] sm:text-[11px] font-extrabold px-2 sm:px-2.5 py-1 tracking-wide">
                ACC
              </span>
              <div className="flex items-center bg-[#FAF6EC] pr-1.5">
                <input
                  type="number"
                  value={bullet.accuracy ?? 80}
                  onChange={(e) => handleChange('accuracy', parseFloat(e.target.value) || 0)}
                  className="w-9 sm:w-10 bg-transparent text-[#1D3547] font-extrabold text-xs text-right py-1 outline-none"
                />
                <span className="text-[#1D3547] font-extrabold text-[11px]">%</span>
              </div>
            </div>

            {/* CRI PILL */}
            <div className="inline-flex items-center rounded-full overflow-hidden border border-[#2C3E4C] shadow-sm bg-[#FAF6EC] shrink-0">
              <span className="bg-[#3B596E] text-white text-[10px] sm:text-[11px] font-extrabold px-2 sm:px-2.5 py-1 tracking-wide">
                CRI
              </span>
              <div className="flex items-center bg-[#FAF6EC] pr-1.5">
                <input
                  type="number"
                  value={bullet.crit_rate ?? bullet.crit ?? 0}
                  onChange={(e) => handleChange('crit', parseFloat(e.target.value) || 0)}
                  className="w-8 sm:w-9 bg-transparent text-[#1D3547] font-extrabold text-xs text-right py-1 outline-none"
                />
                <span className="text-[#1D3547] font-extrabold text-[11px]">%</span>
              </div>
            </div>
          </div>

          {/* NHÃN LINE & ELEMENT (Desktop) */}
          <div className="hidden md:flex items-center gap-1.5 ml-auto">
            <span
              className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full border whitespace-nowrap ${elemStyle.badgeClass}`}
            >
              Line {bIndex + 1} · {currentElement.replace('_', ' ')}
            </span>
          </div>
        </div>

        {/* HÀNG DƯỚI: CHỌN DAMAGE TYPE, ELEMENT, BULLET TYPE & KILLERS */}
        <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 pt-1.5 border-t border-black/20">
          <div className="col-span-1 sm:col-span-2 min-w-0">
            <label
              className={`block text-[10px] font-extrabold mb-0.5 uppercase ${
                elemStyle.isLightBg ? 'text-[#1E2024]' : 'text-white/90'
              }`}
            >
              Type
            </label>
            <select
              value={currentDamageType}
              onChange={(e) => handleChange('damage_type', e.target.value)}
              className={`w-full min-w-0 rounded px-2 py-1 text-xs font-extrabold border outline-none cursor-pointer ${
                isYin
                  ? 'bg-[#111215] text-white border-white/80'
                  : 'bg-white text-[#111215] border-[#2B2F36]'
              }`}
            >
              {DAMAGE_TYPES.map((dt) => (
                <option key={dt} value={dt} className="bg-[#18181C] text-white font-bold">
                  {dt}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-1 sm:col-span-3 min-w-0">
            <label
              className={`block text-[10px] font-extrabold mb-0.5 uppercase ${
                elemStyle.isLightBg ? 'text-[#1E2024]' : 'text-white/90'
              }`}
            >
              Element
            </label>
            <select
              value={ELEMENTS.includes(currentElement) ? currentElement : 'NO_ELEMENT'}
              onChange={(e) => handleChange('element', e.target.value)}
              className="w-full min-w-0 bg-[#16181D]/90 text-white border border-white/30 rounded px-2 py-1 text-xs font-bold outline-none cursor-pointer"
            >
              {ELEMENTS.map((elem) => (
                <option key={elem} value={elem} className="bg-[#18181C] text-white font-semibold">
                  {elem.replace('_', ' ')}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-2 sm:col-span-3 min-w-0">
            <label
              className={`block text-[10px] font-extrabold mb-0.5 uppercase ${
                elemStyle.isLightBg ? 'text-[#1E2024]' : 'text-white/90'
              }`}
            >
              Bullet
            </label>
            <select
              value={BULLET_TYPES.includes(currentBulletType) ? currentBulletType : 'NORMAL'}
              onChange={(e) => handleChange('bullet_type', e.target.value)}
              className="w-full min-w-0 bg-[#16181D]/90 text-white border border-white/30 rounded px-2 py-1 text-xs font-bold outline-none cursor-pointer"
            >
              {BULLET_TYPES.map((bt) => (
                <option key={bt} value={bt} className="bg-[#18181C] text-white">
                  {bt}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-2 sm:col-span-4 min-w-0">
            <label
              className={`block text-[10px] font-extrabold mb-0.5 uppercase ${
                elemStyle.isLightBg ? 'text-[#1E2024]' : 'text-white/90'
              }`}
            >
              Killers
            </label>
            <input
              type="text"
              value={typeof bullet.killers === 'string' ? bullet.killers : (bullet.killers || []).join(', ')}
              onChange={(e) => handleChange('killers', e.target.value)}
              placeholder="e.g. Human, Youkai, Spirit"
              className="w-full min-w-0 bg-[#16181D]/90 text-white placeholder-white/45 border border-white/30 rounded px-2 py-1 text-xs outline-none"
            />
          </div>
        </div>
      </div>

      {/* CỘT 3: Mobile trải ngang ở đáy, Desktop đứng dọc bên phải */}
      <div className="flex items-stretch shrink-0 border-t-2 md:border-t-0 md:border-l-2 border-black/40">
        <div className="flex-1 md:flex-none md:w-14 bg-white text-[#111215] flex flex-row md:flex-col items-center justify-center gap-2 md:gap-0 py-1.5 md:py-0 px-2 md:px-1 border-r border-black/30">
          <span className="text-[10px] md:text-[9px] font-bold text-neutral-500 uppercase leading-none mb-0 md:mb-0.5">
            Count
          </span>
          <div className="flex items-center justify-center font-serif font-extrabold text-sm">
            <span>x</span>
            <input
              type="number"
              min="1"
              value={bullet.bullet_count ?? bullet.count ?? 1}
              onChange={(e) => handleChange('count', parseInt(e.target.value, 10) || 1)}
              className="w-10 md:w-7 bg-transparent text-center font-extrabold text-sm text-[#111215] outline-none"
            />
          </div>
        </div>

        <div
          className={`flex-1 md:flex-none md:w-10 flex flex-row md:flex-col items-center justify-center gap-2 md:gap-0 py-1.5 md:py-0 px-2 md:px-1 transition-colors ${getPCostColumnStyle(
            pCostVal
          )}`}
        >
          <span className="text-[10px] md:text-[9px] font-extrabold uppercase opacity-80 leading-none mb-0 md:mb-0.5">
            P
          </span>
          <input
            type="number"
            min="0"
            max="3"
            value={pCostVal}
            onChange={(e) => handleChange('p_cost', parseInt(e.target.value, 10) || 0)}
            title="Spirit Power Cost (0 - 3)"
            className="w-10 md:w-7 bg-transparent text-center font-extrabold text-sm outline-none"
          />
        </div>
      </div>
    </div>
  );
};

export default memo(SpellCardBulletsForm);