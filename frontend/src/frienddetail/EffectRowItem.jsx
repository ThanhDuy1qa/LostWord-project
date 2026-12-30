import React, { memo, useMemo } from 'react';
import { FIELD_STAT_OPTIONS } from '../utils/friendParsers';
import { resolveEffectIcon, canEffectBePermanent } from '../utils/iconResolver';
import {
  EFFECT_TARGETS,
  SYNC_STAT_OPTIONS,
  SCALING_CODES,
  SCALING_STAT_OPTIONS,
  RECURRING_CODES,
  NO_VALUE_CODES,
} from '../constants/friendDetailConfig';

const SCALING_CONDITIONS = {
  RESONANCE: 'per front guard',
  TEAMWORK: 'per Yukkuri',
  SHOWTIME: 'per LW Live',
  BUDDIES: 'per Yukkuri',
};

const calcRecurring = (code, duration, isInfinite) =>
  RECURRING_CODES.has(String(code || '').toUpperCase().trim()) && !isInfinite && Number(duration) > 1
    ? 1
    : 0;

const getSwitchedEffectPatch = (upperNew, eff, selectedDict, currentGroup) => {
  const group = selectedDict?.effect_group || selectedDict?.ui_group || currentGroup;
  const allowPerm = canEffectBePermanent(upperNew, group);
  const base = {
    effect_code: selectedDict?.effect_code || upperNew,
    ui_group: group,
    effect_group: group,
    direction: eff.direction || 'UP',
    target: eff.target === 'FIELD' ? 'SELF' : eff.target || 'SELF',
    field_stat: '',
    base_value: 0,
    value: eff.value,
    duration: eff.duration || 3,
    is_infinite: allowPerm ? eff.is_infinite || 0 : 0,
    sync_from_stat: '',
    sync_to_stat: '',
    effect_text: selectedDict?.effect_name || eff.effect_text || upperNew,
  };

  if (upperNew === 'FIELD_EFFECT') {
    return { ...base, is_infinite: 0, target: 'FIELD', field_stat: eff.field_stat || 'YANG_ATK', base_value: eff.base_value ?? -50, value: eff.value ?? 50 };
  }
  if (upperNew === 'SECRET_SEAL') {
    return { ...base, is_infinite: 0, target: 'ALLIES', field_stat: eff.field_stat || 'YIN_ATK', value: 200 };
  }
  if (upperNew === 'ANTIPHASE') {
    return {
      ...base,
      is_infinite: 0,
      target: 'ALLIES',
      field_stat: eff.field_stat || 'Yang ATK',
      base_value: eff.base_value ?? -50,
      value: eff.value ?? 50,
      sync_from_stat: eff.sync_from_stat || 'Yang ATK',
      sync_to_stat: eff.sync_to_stat || 'Agility',
    };
  }
  if (upperNew === 'STAT_SYNC') {
    return {
      ...base,
      is_infinite: 0,
      target: 'ALLIES',
      value: eff.value ?? 50,
      sync_from_stat: eff.sync_from_stat || 'Yang ATK',
      sync_to_stat: eff.sync_to_stat || 'Agility',
    };
  }
  if (SCALING_CODES.has(upperNew)) {
    return {
      ...base,
      is_infinite: 0,
      direction: eff.direction || 'UP',
      target: 'ALLIES',
      field_stat: eff.field_stat || 'DMG (%)',
      base_value: upperNew === 'SHOWTIME' || upperNew === 'BUDDIES' ? 5 : 0,
      value: 5,
      effect_text: SCALING_CONDITIONS[upperNew],
    };
  }
  if (upperNew === 'SPELL_CD_DELAY') {
    return { ...base, is_infinite: 0, direction: 'DOWN', target: 'ENEMIES', value: 1, duration: 1 };
  }
  if (NO_VALUE_CODES.has(upperNew)) {
    const isTurnless = upperNew === 'QUICK' || upperNew === 'CHARGE';
    return {
      ...base,
      is_infinite: 0,
      value: 0,
      target: isTurnless ? 'SELF' : 'ENEMIES',
      duration: isTurnless ? 0 : (eff.duration || 2),
    };
  }
  if (RECURRING_CODES.has(upperNew)) {
    return { ...base, is_infinite: 0, duration: 0 };
  }
  return base;
};

const EffectRowItem = ({
  eff = {},
  effectDict = [],
  isSkill = false,
  context,
  onChange,
  onRemove,
  onAddBreak,
  onAddSystemMod,
}) => {
  const effectiveContext = context || (isSkill ? 'SKILL' : 'STORYCARD');
  const upperCode = String(eff.effect_code || '').toUpperCase();

  const flags = {
    isField: upperCode === 'FIELD_EFFECT',
    isSecretSeal: upperCode === 'SECRET_SEAL',
    isSystemMod: upperCode === 'SYSTEM_MODIFIER',
    isFieldBreak: String(eff.trigger_type || '').toUpperCase() === 'FIELD_BREAK',
    isSync: upperCode === 'STAT_SYNC' || upperCode === 'STAT SYNC',
    isAntiphase: upperCode === 'ANTIPHASE',
    isScaling: SCALING_CODES.has(upperCode),
    isSpellCdDelay: upperCode === 'SPELL_CD_DELAY',
    isNoValue: NO_VALUE_CODES.has(upperCode),
  };

  // Một lần duyệt duy nhất tạo dictMap + groupedEffects
  const { dictMap, groupedEffects, uniqueGroups } = useMemo(() => {
    const map = new Map();
    const groups = new Map();

    for (const item of effectDict) {
      const code = String(item.effect_code || '').toUpperCase();
      if (!code) continue;
      map.set(code, item);
      if (code === 'SYSTEM_MODIFIER') continue;

      const g = item.effect_group || item.ui_group;
      if (g) {
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(item);
      }
    }

    for (const list of groups.values()) {
      list.sort((a, b) => (a.effect_name || '').localeCompare(b.effect_name || ''));
    }

    return { dictMap: map, groupedEffects: groups, uniqueGroups: Array.from(groups.keys()) };
  }, [effectDict]);

  const dictMatch = upperCode ? dictMap.get(upperCode) : null;
  const currentGroup = eff.ui_group || eff.effect_group || dictMatch?.effect_group || dictMatch?.ui_group || '';
  const availableEffects = groupedEffects.get(currentGroup) || [];
  const allowPermanent = canEffectBePermanent(upperCode, currentGroup);

  const { src: iconSrc, fallback: iconFallback } = useMemo(
    () => resolveEffectIcon({ eff, dictMatch, dictList: effectDict, context: effectiveContext }),
    [eff, dictMatch, effectDict, effectiveContext]
  );

  // Ẩn các hiệu ứng +0 / 0 (trừ các effect không có value, field, antiphase, scaling hoặc khi người dùng đang gõ dở)
  const isZeroValueHidden =
    Boolean(upperCode) &&
    !flags.isNoValue &&
    !flags.isField &&
    !flags.isAntiphase &&
    !flags.isScaling &&
    eff.value !== '' &&
    eff.value !== '-' &&
    eff.value !== '+' &&
    eff.value !== undefined &&
    eff.value !== null &&
    Number(eff.value) === 0;

  if (isZeroValueHidden) {
    return null;
  }

  const handleFieldChange = (field, value) => {
    const next = { ...eff, [field]: value };
    if (!allowPermanent) next.is_infinite = 0;
    next.is_recurring = calcRecurring(next.effect_code, next.duration, next.is_infinite);
    onChange(next);
  };

  const handleSignedInput = (field, rawVal) => {
    if (rawVal === '' || rawVal === '-' || rawVal === '+') return handleFieldChange(field, rawVal);
    const parsed = parseFloat(rawVal);
    handleFieldChange(field, Number.isNaN(parsed) ? 0 : parsed);
  };

  const handleCodeChange = (newCode) => {
    const upperNew = String(newCode).toUpperCase();
    const patch = getSwitchedEffectPatch(upperNew, eff, dictMap.get(upperNew), currentGroup);
    onChange({
      ...eff,
      ...patch,
      effect_code: newCode,
      is_recurring: calcRecurring(upperNew, patch.duration, patch.is_infinite),
    });
  };

  const rowTheme = flags.isSecretSeal
    ? 'bg-[#211926] border-[#6E4D82]'
    : flags.isSystemMod
    ? 'ml-6 bg-[#1C1821] border-[#59436B] border-l-4 border-l-[#9A7BB0]'
    : flags.isField
    ? 'bg-[#172126] border-[#436D7D]'
    : flags.isFieldBreak
    ? 'ml-6 bg-[#211C16] border-[#785E3A] border-l-4 border-l-[#C8A464]'
    : flags.isAntiphase
    ? 'bg-[#181B26] border-[#4A5580]'
    : flags.isScaling
    ? 'bg-[#1B1A24] border-[#5B4F7A]'
    : 'bg-[#18181C] border-[#383430]';

  const renderTargetSelect = (defaultVal = 'SELF', widthClass = 'w-[100px]') => (
    <select
      value={eff.target || defaultVal}
      onChange={(e) => handleFieldChange('target', e.target.value)}
      className={`${widthClass} flex-shrink-0 bg-[#101013] border border-[#453E36] rounded p-1.5 outline-none text-xs text-center text-[#DFD5C0]`}
    >
      {EFFECT_TARGETS.map((t) => (
        <option key={t} value={t}>{t.charAt(0) + t.slice(1).toLowerCase()}</option>
      ))}
    </select>
  );

  const scalingOptions = useMemo(() => {
    const currentStat = eff.field_stat;
    if (currentStat && !SCALING_STAT_OPTIONS.includes(currentStat)) {
      return [currentStat, ...SCALING_STAT_OPTIONS];
    }
    return SCALING_STAT_OPTIONS;
  }, [eff.field_stat]);

  return (
    <div className={`flex flex-wrap lg:flex-nowrap gap-2 items-center justify-between p-2.5 rounded border transition-all ${rowTheme}`}>
      {flags.isFieldBreak && (
        <span className="text-[11px] font-bold text-[#E6C78A] bg-[#2B2216] border border-[#6E5836] px-2 py-0.5 rounded flex-shrink-0 select-none">
          Break
        </span>
      )}
      {flags.isSystemMod && (
        <span className="text-[11px] font-bold text-[#D4BEE6] bg-[#281E30] border border-[#5E4673] px-2 py-0.5 rounded flex-shrink-0 select-none">
          Sub-Effect
        </span>
      )}

      {/* ICON */}
      <div className="w-8 h-8 flex-shrink-0 bg-[#111014] rounded flex items-center justify-center border border-[#3B3630] overflow-hidden">
        {iconSrc ? (
          <img
            key={iconSrc}
            src={iconSrc}
            alt="Effect"
            className="w-full h-full object-contain"
            loading="lazy"
            decoding="async"
            onError={(e) => {
              const img = e.currentTarget;
              if (iconFallback && !img.dataset.retriedFallback) {
                img.dataset.retriedFallback = '1';
                img.src = iconFallback;
              } else if (!img.dataset.retriedExt && /\.(webp|png)$/i.test(img.src)) {
                img.dataset.retriedExt = '1';
                img.src = img.src.endsWith('.webp') ? img.src.replace(/\.webp$/, '.png') : img.src.replace(/\.png$/, '.webp');
              } else {
                img.style.display = 'none';
              }
            }}
          />
        ) : (
          <span className="text-[10px] font-bold text-[#7A7267]">EFF</span>
        )}
      </div>

      {/* GROUP & CODE SELECTORS */}
      {!flags.isSystemMod && (
        <>
          <select
            value={currentGroup}
            onChange={(e) => onChange({ ...eff, ui_group: e.target.value, effect_group: e.target.value, effect_code: '', is_infinite: 0, is_recurring: 0 })}
            className="w-[130px] flex-shrink-0 bg-[#101013] border border-[#453E36] rounded p-1.5 outline-none text-xs text-[#DFD5C0] focus:border-[#C8A464]"
          >
            <option value="">Select Group</option>
            {uniqueGroups.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>

          <select
            value={eff.effect_code || ''}
            onChange={(e) => handleCodeChange(e.target.value)}
            disabled={!currentGroup}
            className={`flex-grow min-w-[135px] bg-[#101013] border border-[#453E36] rounded p-1.5 outline-none text-xs text-[#E6C78A] font-semibold ${
              !currentGroup ? 'opacity-50 cursor-not-allowed' : 'focus:border-[#C8A464]'
            }`}
          >
            <option value="">Select Effect</option>
            {availableEffects.map((d) => (
              <option key={d.effect_code} value={d.effect_code} className="text-[#EDE6D6]">
                {d.effect_name || d.effect_code}
              </option>
            ))}
          </select>
        </>
      )}

      {/* SPECIALIZED INPUT BRANCHES */}
      {flags.isField ? (
        <>
          <select
            value={eff.field_stat || 'YANG_ATK'}
            onChange={(e) => handleFieldChange('field_stat', e.target.value)}
            className="w-[135px] flex-shrink-0 bg-[#101013] border border-[#4D7787] rounded p-1.5 outline-none text-xs text-[#E6C78A] font-bold"
          >
            {FIELD_STAT_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
          <div className="flex items-center gap-1 bg-[#101013] border border-[#3B664E] rounded px-1.5 py-1 flex-shrink-0">
            <span className="text-[10px] text-[#84C7A0] font-bold">Allies %:</span>
            <input
              type="text"
              inputMode="decimal"
              value={eff.value ?? 50}
              onChange={(e) => handleSignedInput('value', e.target.value)}
              onBlur={() => handleFieldChange('value', parseFloat(eff.value) || 0)}
              className="w-11 bg-transparent text-xs text-center font-bold text-[#A5E0BE] outline-none"
            />
          </div>
          <div className="flex items-center gap-1 bg-[#101013] border border-[#783E46] rounded px-1.5 py-1 flex-shrink-0">
            <span className="text-[10px] text-[#E08B96] font-bold">Enemies %:</span>
            <input
              type="text"
              inputMode="decimal"
              value={eff.base_value ?? -50}
              onChange={(e) => handleSignedInput('base_value', e.target.value)}
              onBlur={() => handleFieldChange('base_value', parseFloat(eff.base_value) || 0)}
              className="w-11 bg-transparent text-xs text-center font-bold text-[#F0A8B1] outline-none"
            />
          </div>
        </>
      ) : flags.isSecretSeal ? (
        <>
          <select
            value={eff.field_stat || 'YIN_ATK'}
            onChange={(e) => handleFieldChange('field_stat', e.target.value)}
            className="w-[130px] flex-shrink-0 bg-[#101013] border border-[#6E4D82] rounded p-1.5 outline-none text-xs text-[#E6C78A] font-bold"
          >
            {FIELD_STAT_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
          <select
            value={eff.direction || 'UP'}
            onChange={(e) => handleFieldChange('direction', e.target.value)}
            className="w-[90px] flex-shrink-0 bg-[#101013] border border-[#453E36] rounded p-1.5 outline-none text-xs text-center text-[#84C7A0] font-bold"
          >
            <option value="UP">UP</option>
            <option value="DOWN">DOWN</option>
          </select>
          <div className="flex items-center gap-1 w-[75px] flex-shrink-0">
            <span className="text-[10px] text-[#C9B2DB] font-bold">%:</span>
            <input
              type="number"
              value={eff.value ?? 200}
              onChange={(e) => handleFieldChange('value', parseFloat(e.target.value) || 0)}
              className="w-full bg-[#101013] border border-[#6E4D82] rounded p-1 text-xs text-center font-bold text-[#EDE6D6] outline-none"
            />
          </div>
          {renderTargetSelect('ALLIES')}
        </>
      ) : flags.isSystemMod ? (
        <>
          <input
            type="text"
            list="secret-seal-substats"
            value={eff.effect_text || ''}
            onChange={(e) => {
              const label = e.target.value;
              const code = label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
              onChange({ ...eff, effect_text: label, field_stat: code || 'SYSTEM_STAT' });
            }}
            placeholder="e.g. Max Barriers, Max Spirit Power"
            className="flex-grow min-w-[165px] bg-[#101013] border border-[#6E4D82] rounded p-1.5 outline-none text-xs text-[#E6C78A] font-semibold"
          />
          <datalist id="secret-seal-substats">
            <option value="Max Barriers" />
            <option value="Max Spirit Power" />
            <option value="Max HP" />
          </datalist>
          <select
            value={eff.direction || 'DOWN'}
            onChange={(e) => handleFieldChange('direction', e.target.value)}
            className="w-[90px] flex-shrink-0 bg-[#101013] border border-[#453E36] rounded p-1.5 outline-none text-xs text-center text-[#E08B96] font-bold"
          >
            <option value="DOWN">DOWN</option>
            <option value="UP">UP</option>
          </select>
          <div className="flex items-center gap-1 w-[75px] flex-shrink-0">
            <span className="text-[10px] text-[#9E917A]">Val:</span>
            <input
              type="number"
              step="any"
              value={eff.value ?? 3}
              onChange={(e) => handleFieldChange('value', parseFloat(e.target.value) || 0)}
              className="w-full bg-[#101013] border border-[#453E36] rounded p-1 text-xs text-center font-bold text-[#EDE6D6] outline-none"
            />
          </div>
          {renderTargetSelect('ALLIES')}
        </>
      ) : flags.isScaling ? (
        <>
          <select
            value={eff.field_stat || 'DMG (%)'}
            onChange={(e) => handleFieldChange('field_stat', e.target.value)}
            className="w-[140px] flex-shrink-0 bg-[#101013] border border-[#6E5836] rounded p-1.5 outline-none text-xs text-[#E6C78A] font-bold"
          >
            {scalingOptions.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
          <select
            value={eff.direction || 'UP'}
            onChange={(e) => handleFieldChange('direction', e.target.value)}
            className="w-[74px] flex-shrink-0 bg-[#101013] border border-[#453E36] rounded p-1.5 outline-none text-xs text-center text-[#84C7A0] font-bold"
          >
            <option value="UP">UP</option>
            <option value="DOWN">DOWN</option>
          </select>
          <div className="flex items-center gap-1 bg-[#101013] border border-[#453E36] rounded px-1.5 py-1 flex-shrink-0">
            <span className="text-[10px] text-[#9E917A]">Base:</span>
            <input
              type="number"
              step="any"
              value={eff.base_value ?? 0}
              onChange={(e) => handleFieldChange('base_value', parseFloat(e.target.value) || 0)}
              className="w-10 bg-transparent text-xs text-center font-bold text-[#EDE6D6] outline-none"
            />
          </div>
          <div className="flex items-center gap-1 bg-[#101013] border border-[#3B664E] rounded px-1.5 py-1 flex-shrink-0">
            <span className="text-[10px] text-[#84C7A0] font-bold">+Step:</span>
            <input
              type="number"
              step="any"
              value={eff.value ?? 5}
              onChange={(e) => handleFieldChange('value', parseFloat(e.target.value) || 0)}
              className="w-11 bg-transparent text-xs text-center font-bold text-[#A5E0BE] outline-none"
            />
          </div>
          <input
            type="text"
            value={eff.effect_text || ''}
            onChange={(e) => handleFieldChange('effect_text', e.target.value)}
            placeholder="per front guard / per Yukkuri..."
            className="w-[130px] flex-shrink-0 bg-[#101013] border border-[#453E36] rounded p-1.5 outline-none text-xs text-[#DFD5C0]"
          />
          {renderTargetSelect('ALLIES', 'w-[90px]')}
        </>
      ) : flags.isAntiphase ? (
        <>
          <div className="flex items-center gap-1 bg-[#101013] p-1 rounded border border-[#783E46] flex-shrink-0">
            <span className="text-[10px] text-[#E08B96] font-bold">Enemies:</span>
            <select
              value={eff.field_stat || 'Yang ATK'}
              onChange={(e) => handleFieldChange('field_stat', e.target.value)}
              className="bg-[#18181C] border border-[#3B3630] rounded px-1 py-0.5 text-xs text-[#F0A8B1] font-bold outline-none"
            >
              {SYNC_STAT_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
            </select>
            <input
              type="text"
              inputMode="decimal"
              value={eff.base_value ?? -50}
              onChange={(e) => handleSignedInput('base_value', e.target.value)}
              onBlur={() => handleFieldChange('base_value', parseFloat(eff.base_value) || 0)}
              className="w-10 bg-[#18181C] border border-[#3B3630] rounded px-1 py-0.5 text-xs text-center font-bold text-[#F0A8B1] outline-none"
            />
            <span className="text-[10px] text-[#E08B96]">%</span>
          </div>
          <div className="flex items-center gap-1 bg-[#101013] p-1 rounded border border-[#436D7D] flex-shrink-0">
            <span className="text-[10px] text-[#8EC5DB] font-bold">Allies:</span>
            <select
              value={eff.sync_from_stat || ''}
              onChange={(e) => handleFieldChange('sync_from_stat', e.target.value)}
              className="bg-[#18181C] border border-[#3B3630] rounded px-1 py-0.5 text-xs text-[#E6C78A] font-bold outline-none"
            >
              <option value="">From</option>
              {SYNC_STAT_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
            </select>
            <span className="text-[10px] text-[#9E917A] font-bold">to</span>
            <select
              value={eff.sync_to_stat || ''}
              onChange={(e) => handleFieldChange('sync_to_stat', e.target.value)}
              className="bg-[#18181C] border border-[#3B3630] rounded px-1 py-0.5 text-xs text-[#E6C78A] font-bold outline-none"
            >
              <option value="">To</option>
              {SYNC_STAT_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
            </select>
            <input
              type="number"
              value={eff.value ?? 50}
              onChange={(e) => handleFieldChange('value', parseFloat(e.target.value) || 0)}
              className="w-11 bg-[#18181C] border border-[#3B3630] rounded px-1 py-0.5 text-xs text-center font-bold text-[#A5E0BE] outline-none"
            />
            <span className="text-[10px] text-[#84C7A0]">%</span>
          </div>
        </>
      ) : (
        <>
          {(flags.isSync || eff.effect_text?.toLowerCase().includes('sync')) && (
            <div className="flex items-center gap-1 bg-[#101013] p-1 rounded border border-[#436D7D] flex-shrink-0">
              <span className="text-[10px] text-[#8EC5DB] font-semibold">From:</span>
              <select
                value={eff.sync_from_stat || eff.from_stat || ''}
                onChange={(e) => handleFieldChange('sync_from_stat', e.target.value)}
                className="bg-[#18181C] border border-[#3B3630] rounded px-1 py-0.5 text-xs text-[#E6C78A] font-bold outline-none"
              >
                <option value="">Stat 1</option>
                {SYNC_STAT_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
              <span className="text-[10px] text-[#9E917A] font-bold">to</span>
              <select
                value={eff.sync_to_stat || eff.to_stat || ''}
                onChange={(e) => handleFieldChange('sync_to_stat', e.target.value)}
                className="bg-[#18181C] border border-[#3B3630] rounded px-1 py-0.5 text-xs text-[#E6C78A] font-bold outline-none"
              >
                <option value="">Stat 2</option>
                {SYNC_STAT_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
            </div>
          )}

          {!flags.isSync && !flags.isNoValue && !flags.isSpellCdDelay && (
            <select
              value={eff.direction || 'UP'}
              onChange={(e) => handleFieldChange('direction', e.target.value)}
              className="w-[82px] flex-shrink-0 bg-[#101013] border border-[#453E36] rounded p-1.5 outline-none text-xs text-center text-[#84C7A0] font-bold"
            >
              <option value="UP">UP</option>
              <option value="DOWN">DOWN</option>
            </select>
          )}

          {!flags.isNoValue && (
            <div className="flex items-center gap-1 w-[75px] flex-shrink-0">
              <span className="text-[10px] text-[#9E917A]">
                {flags.isSync ? '%:' : flags.isSpellCdDelay ? 'CD:' : 'Val:'}
              </span>
              <input
                type="number"
                step="any"
                value={eff.value ?? 1}
                onChange={(e) => handleFieldChange('value', parseFloat(e.target.value) || 0)}
                className="w-full bg-[#101013] border border-[#453E36] rounded p-1 text-xs text-center font-bold text-[#EDE6D6] outline-none focus:border-[#C8A464]"
              />
            </div>
          )}
          {renderTargetSelect('SELF')}
        </>
      )}

      {/* TURN & INFINITE (chỉ hiện INF cho các hiệu ứng Status) */}
      <div className="flex items-center gap-1 flex-shrink-0">
        <div className="flex items-center gap-1 w-[70px]">
          <span className="text-[10px] text-[#9E917A]">Turn:</span>
          <input
            type="number"
            disabled={allowPermanent && Boolean(eff.is_infinite)}
            value={allowPermanent && eff.is_infinite ? 0 : (eff.duration ?? 3)}
            onChange={(e) => handleFieldChange('duration', parseInt(e.target.value, 10) || 0)}
            className={`w-full border rounded p-1 text-xs text-center font-bold outline-none ${
              allowPermanent && eff.is_infinite
                ? 'bg-[#1D1B18] border-[#332E29] text-[#6E655B] cursor-not-allowed'
                : 'bg-[#101013] border-[#453E36] text-[#EDE6D6] focus:border-[#C8A464]'
            }`}
          />
        </div>

        {allowPermanent && (
          <button
            type="button"
            onClick={() => {
              const nextVal = eff.is_infinite ? 0 : 1;
              const nextDuration = nextVal === 1 ? 0 : (eff.duration || 3);
              onChange({
                ...eff,
                is_infinite: nextVal,
                duration: nextDuration,
                is_recurring: calcRecurring(eff.effect_code, nextDuration, nextVal),
              });
            }}
            className={`px-2 py-1 rounded text-[11px] font-bold transition-all border ${
              eff.is_infinite
                ? 'bg-[#2E2538] border-[#7E5FA1] text-[#DFC8F7]'
                : 'bg-[#101013] border-[#383430] text-[#7A7267] hover:text-[#DFD5C0]'
            }`}
          >
            INF
          </button>
        )}
      </div>

      {flags.isSecretSeal && isSkill && onAddSystemMod && (
        <button
          type="button"
          onClick={onAddSystemMod}
          className="flex-shrink-0 bg-[#281E30] hover:bg-[#382A42] text-[#D4BEE6] border border-[#5E4673] px-2 py-1 rounded text-xs font-bold whitespace-nowrap"
        >
          Add Sub
        </button>
      )}

      {(flags.isField || flags.isSecretSeal) && isSkill && onAddBreak && (
        <button
          type="button"
          onClick={onAddBreak}
          className="flex-shrink-0 bg-[#2B2216] hover:bg-[#3B2E1E] text-[#E6C78A] border border-[#6E5836] px-2 py-1 rounded text-xs font-bold whitespace-nowrap"
        >
          Add Break
        </button>
      )}

      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove Effect"
          className="flex-shrink-0 w-7 h-7 flex items-center justify-center bg-[#2B1717] hover:bg-[#472222] text-[#E08B96] hover:text-white border border-[#633232] rounded text-xs font-bold"
        >
          X
        </button>
      )}
    </div>
  );
};

export default memo(EffectRowItem);