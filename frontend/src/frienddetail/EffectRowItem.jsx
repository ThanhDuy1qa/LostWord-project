import React, { memo, useMemo } from 'react';
import { FIELD_STAT_OPTIONS } from '../hooks/useEditFriendDetail';
import { resolveEffectIcon } from '../utils/iconResolver';

const STAT_OPTIONS = ['Agility', 'Yin ATK', 'Yang ATK', 'Yin DEF', 'Yang DEF'];

// 4 hiệu ứng tự chuyển sang Recurring khi Turn > 1 (và không phải vĩnh viễn)
const RECURRING_CODES = new Set([
  'BARRIER_ADD',
  'HP_RECOVERY',
  'SPIRIT_POWER_UP',
  'UNBIND',
]);

const calcRecurring = (code, duration, isInfinite) =>
  RECURRING_CODES.has(String(code || '').toUpperCase().trim()) && !isInfinite && Number(duration) > 1
    ? 1
    : 0;

const EffectRowItem = ({
  eff = {},
  effectDict = [],
  isSkill = false,
  context,
  onChange,
  onRemove,
  onAddBreak,
}) => {
  const effectiveContext = context || (isSkill ? 'SKILL' : 'STORYCARD');
  const upperCode = String(eff.effect_code || '').toUpperCase();

  const isField = upperCode === 'FIELD_EFFECT';
  const isFieldBreak = String(eff.trigger_type || '').toUpperCase() === 'FIELD_BREAK';
  const isSync = upperCode === 'STAT_SYNC' || upperCode === 'STAT SYNC';
  const isAntiphase = upperCode === 'ANTIPHASE';

  const uniqueGroups = useMemo(() => {
    const groups = new Set();
    effectDict.forEach((d) => {
      const g = d.effect_group || d.ui_group;
      if (g) groups.add(g);
    });
    return Array.from(groups);
  }, [effectDict]);

  const dictMatch = useMemo(() => {
    return eff.effect_code
      ? effectDict.find((d) => String(d.effect_code).toUpperCase() === upperCode)
      : null;
  }, [eff.effect_code, upperCode, effectDict]);

  const currentGroup =
    eff.ui_group || eff.effect_group || dictMatch?.effect_group || dictMatch?.ui_group || '';

  const availableEffects = useMemo(() => {
    if (!currentGroup) return [];
    return effectDict
      .filter((d) => (d.effect_group || d.ui_group) === currentGroup)
      .sort((a, b) => (a.effect_name || '').localeCompare(b.effect_name || ''));
  }, [effectDict, currentGroup]);

  const { src: iconSrc, fallback: iconFallback } = useMemo(
    () => resolveEffectIcon({ eff, dictMatch, context: effectiveContext }),
    [eff, dictMatch, effectiveContext]
  );

  const handleGroupChange = (e) => {
    const newGroup = e.target.value;
    onChange({
      ...eff,
      ui_group: newGroup,
      effect_group: newGroup,
      effect_code: '',
      is_recurring: 0,
    });
  };

  const handleCodeChange = (e) => {
    const newCode = e.target.value;
    const upperNew = String(newCode).toUpperCase();
    const selectedDict = effectDict.find((d) => d.effect_code === newCode);
    const group = selectedDict?.effect_group || selectedDict?.ui_group || currentGroup;

    const switchingToField = upperNew === 'FIELD_EFFECT';
    const switchingToAntiphase = upperNew === 'ANTIPHASE';
    const switchingToSync = upperNew === 'STAT_SYNC';
    const switchingToInstant = RECURRING_CODES.has(upperNew);
    const nextDuration = switchingToInstant ? 0 : (eff.duration || 3);

    onChange({
      ...eff,
      effect_code: newCode,
      ui_group: group,
      effect_group: group,
      target: switchingToField
        ? 'FIELD'
        : switchingToSync || switchingToAntiphase
        ? 'ALLIES'
        : eff.target === 'FIELD'
        ? 'SELF'
        : eff.target,
      field_stat: switchingToField
        ? eff.field_stat || 'YANG_ATK'
        : switchingToAntiphase
        ? eff.field_stat || 'Yang ATK'
        : '',
      base_value: switchingToField
        ? (eff.base_value ?? -50)
        : switchingToAntiphase
        ? (eff.base_value ?? -50)
        : 0,
      value:
        switchingToField || switchingToAntiphase || switchingToSync
          ? (eff.value ?? 50)
          : eff.value,
      duration: nextDuration,
      is_recurring: calcRecurring(upperNew, nextDuration, eff.is_infinite),
      sync_from_stat:
        switchingToSync || switchingToAntiphase ? eff.sync_from_stat || 'Yang ATK' : '',
      sync_to_stat:
        switchingToSync || switchingToAntiphase ? eff.sync_to_stat || 'Agility' : '',
      effect_text: selectedDict?.effect_name || eff.effect_text || newCode,
    });
  };

  const handleFieldChange = (field, value) => {
    const next = {
      ...eff,
      [field]: value,
    };
    next.is_recurring = calcRecurring(next.effect_code, next.duration, next.is_infinite);
    onChange(next);
  };

  const handleSignedNumberInput = (field, rawVal) => {
    if (rawVal === '' || rawVal === '-' || rawVal === '+') {
      handleFieldChange(field, rawVal);
      return;
    }
    const parsed = parseFloat(rawVal);
    handleFieldChange(field, isNaN(parsed) ? 0 : parsed);
  };

  const normalizeSignedNumberBlur = (field) => {
    const parsed = parseFloat(eff[field]);
    handleFieldChange(field, isNaN(parsed) ? 0 : parsed);
  };

  return (
    <div
      className={`flex flex-wrap lg:flex-nowrap gap-2 items-center justify-between p-2.5 rounded border transition-all ${
        isField
          ? 'bg-gradient-to-r from-cyan-950/35 to-[#18181c] border-cyan-500/70'
          : isFieldBreak
          ? 'ml-6 bg-[#1c1815] border-amber-600/60 border-l-4 border-l-amber-400'
          : isAntiphase
          ? 'bg-gradient-to-r from-indigo-950/35 to-[#18181c] border-indigo-500/70'
          : 'bg-[#18181c] border-gray-700'
      }`}
    >
      {isFieldBreak && (
        <span className="text-[11px] font-bold text-amber-300 bg-amber-950/80 border border-amber-500/50 px-1.5 py-0.5 rounded flex-shrink-0 select-none">
          └─ Break
        </span>
      )}

      {/* ICON HIỆU ỨNG */}
      <div className="w-8 h-8 flex-shrink-0 bg-gray-900 rounded flex items-center justify-center border border-gray-700 overflow-hidden">
        {iconSrc ? (
          <img
            key={iconSrc}
            src={iconSrc}
            alt="Icon"
            className="w-full h-full object-contain"
            loading="lazy"
            decoding="async"
            onError={(e) => {
              if (iconFallback && e.currentTarget.src !== window.location.origin + iconFallback) {
                e.currentTarget.src = iconFallback;
              } else {
                e.currentTarget.style.display = 'none';
              }
            }}
          />
        ) : (
          <span className="text-xs text-gray-500">⚡</span>
        )}
      </div>

      {/* 1. CHỌN NHÓM HIỆU ỨNG */}
      <select
        value={currentGroup}
        onChange={handleGroupChange}
        className="w-[130px] flex-shrink-0 bg-[#0f0f12] border border-gray-600 rounded p-1.5 outline-none text-xs text-gray-300 focus:border-green-500"
      >
        <option value="">-- Chọn Nhóm --</option>
        {uniqueGroups.map((groupName) => (
          <option key={groupName} value={groupName}>
            {groupName}
          </option>
        ))}
      </select>

      {/* 2. CHỌN MÃ / TÊN HIỆU ỨNG */}
      <select
        value={eff.effect_code || ''}
        onChange={handleCodeChange}
        disabled={!currentGroup}
        className={`flex-grow min-w-[135px] bg-[#0f0f12] border border-gray-600 rounded p-1.5 outline-none text-xs text-cyan-400 font-semibold ${
          !currentGroup ? 'opacity-50 cursor-not-allowed' : 'focus:border-cyan-500'
        }`}
      >
        <option value="">-- Chọn Hiệu Ứng --</option>
        {availableEffects.map((dict) => (
          <option key={dict.effect_code} value={dict.effect_code} className="text-white">
            {dict.effect_name || dict.effect_code}
          </option>
        ))}
      </select>

      {/* NHÁNH 1: FIELD EFFECT */}
      {isField ? (
        <>
          <select
            value={eff.field_stat || 'YANG_ATK'}
            onChange={(e) => handleFieldChange('field_stat', e.target.value)}
            className="w-[135px] flex-shrink-0 bg-[#0f0f12] border border-cyan-600/80 rounded p-1.5 outline-none text-xs text-amber-300 font-bold focus:border-cyan-400"
          >
            {FIELD_STAT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className="text-white">
                {opt.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 bg-[#0f0f12] border border-emerald-700/70 rounded px-1.5 py-1 flex-shrink-0">
            <span className="text-[10px] text-emerald-400 font-bold whitespace-nowrap">Allies %:</span>
            <input
              type="text"
              inputMode="decimal"
              value={eff.value ?? 50}
              onChange={(e) => handleSignedNumberInput('value', e.target.value)}
              onBlur={() => normalizeSignedNumberBlur('value')}
              className="w-11 bg-transparent text-xs text-center font-bold text-emerald-300 outline-none"
            />
          </div>

          <div className="flex items-center gap-1 bg-[#0f0f12] border border-rose-700/70 rounded px-1.5 py-1 flex-shrink-0">
            <span className="text-[10px] text-rose-400 font-bold whitespace-nowrap">Enemies %:</span>
            <input
              type="text"
              inputMode="decimal"
              value={eff.base_value ?? -50}
              onChange={(e) => handleSignedNumberInput('base_value', e.target.value)}
              onBlur={() => normalizeSignedNumberBlur('base_value')}
              className="w-11 bg-transparent text-xs text-center font-bold text-rose-300 outline-none"
            />
          </div>
        </>
      ) : isAntiphase ? (
        /* NHÁNH 2: ANTIPHASE */
        <>
          <div className="flex items-center gap-1 bg-[#0f0f12] p-1 rounded border border-rose-800/80 flex-shrink-0">
            <span className="text-[10px] text-rose-400 font-bold">Enemies:</span>
            <select
              value={eff.field_stat || 'Yang ATK'}
              onChange={(e) => handleFieldChange('field_stat', e.target.value)}
              className="bg-[#18181c] border border-gray-700 rounded px-1 py-0.5 text-xs text-rose-300 font-bold outline-none"
            >
              {STAT_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <input
              type="text"
              inputMode="decimal"
              value={eff.base_value ?? -50}
              onChange={(e) => handleSignedNumberInput('base_value', e.target.value)}
              onBlur={() => normalizeSignedNumberBlur('base_value')}
              className="w-10 bg-[#18181c] border border-gray-700 rounded px-1 py-0.5 text-xs text-center font-bold text-rose-300 outline-none"
              title="% Debuff Enemies (VD: -50)"
            />
            <span className="text-[10px] text-rose-400">%</span>
          </div>

          <div className="flex items-center gap-1 bg-[#0f0f12] p-1 rounded border border-cyan-800 flex-shrink-0">
            <span className="text-[10px] text-cyan-400 font-bold">Allies:</span>
            <select
              value={eff.sync_from_stat || ''}
              onChange={(e) => handleFieldChange('sync_from_stat', e.target.value)}
              className="bg-[#18181c] border border-gray-700 rounded px-1 py-0.5 text-xs text-amber-300 font-bold outline-none"
            >
              <option value="">-- Từ --</option>
              {STAT_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <span className="text-[10px] text-cyan-400 font-bold">➜</span>
            <select
              value={eff.sync_to_stat || ''}
              onChange={(e) => handleFieldChange('sync_to_stat', e.target.value)}
              className="bg-[#18181c] border border-gray-700 rounded px-1 py-0.5 text-xs text-amber-300 font-bold outline-none"
            >
              <option value="">-- Đến --</option>
              {STAT_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <input
              type="number"
              value={eff.value !== undefined ? eff.value : 50}
              onChange={(e) => handleFieldChange('value', parseFloat(e.target.value) || 0)}
              className="w-11 bg-[#18181c] border border-gray-700 rounded px-1 py-0.5 text-xs text-center font-bold text-emerald-300 outline-none"
              title="% Sync Allies (VD: +50)"
            />
            <span className="text-[10px] text-emerald-400">%</span>
          </div>
        </>
      ) : (
        /* NHÁNH 3: HIỆU ỨNG THƯỜNG & STAT SYNC */
        <>
          {(isSync || eff.effect_text?.toLowerCase().includes('sync')) && (
            <div className="flex items-center gap-1 bg-[#0f0f12] p-1 rounded border border-cyan-800 flex-shrink-0">
              <span className="text-[10px] text-cyan-400 font-semibold">Từ:</span>
              <select
                value={eff.sync_from_stat || eff.from_stat || ''}
                onChange={(e) => handleFieldChange('sync_from_stat', e.target.value)}
                className="bg-[#18181c] border border-gray-700 rounded px-1 py-0.5 text-xs text-amber-300 font-bold outline-none cursor-pointer"
              >
                <option value="">-- Stat 1 --</option>
                {STAT_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <span className="text-[10px] text-cyan-400 font-bold">➜</span>

              <select
                value={eff.sync_to_stat || eff.to_stat || ''}
                onChange={(e) => handleFieldChange('sync_to_stat', e.target.value)}
                className="bg-[#18181c] border border-gray-700 rounded px-1 py-0.5 text-xs text-amber-300 font-bold outline-none cursor-pointer"
              >
                <option value="">-- Stat 2 --</option>
                {STAT_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          )}

          {!isSync && (
            <select
              value={eff.direction || 'UP'}
              onChange={(e) => handleFieldChange('direction', e.target.value)}
              className="w-[90px] flex-shrink-0 bg-[#0f0f12] border border-gray-600 rounded p-1.5 outline-none text-xs text-center text-green-400 font-bold"
            >
              <option value="UP">Tăng (UP)</option>
              <option value="DOWN">Giảm (DW)</option>
            </select>
          )}

          <div className="flex items-center gap-1 w-[75px] flex-shrink-0">
            <span className="text-[10px] text-gray-400">{isSync ? '%:' : 'Trị số:'}</span>
            <input
              type="number"
              value={eff.value !== undefined ? eff.value : 1}
              onChange={(e) => handleFieldChange('value', parseFloat(e.target.value) || 0)}
              className="w-full bg-[#0f0f12] border border-gray-600 rounded p-1 text-xs text-center font-bold text-white outline-none focus:border-green-500"
            />
          </div>

          <select
            value={eff.target || 'SELF'}
            onChange={(e) => handleFieldChange('target', e.target.value)}
            className="w-[100px] flex-shrink-0 bg-[#0f0f12] border border-gray-600 rounded p-1.5 outline-none text-xs text-center text-gray-300"
          >
            <option value="SELF">Bản thân</option>
            <option value="TARGET">Mục tiêu</option>
            <option value="ALLIES">Toàn Đội</option>
            <option value="ENEMIES">Toàn Địch</option>
          </select>
        </>
      )}

      {/* TURN & INFINITE */}
      <div className="flex items-center gap-1 flex-shrink-0">
        <div className="flex items-center gap-1 w-[70px]">
          <span className="text-[10px] text-gray-400">Turn:</span>
          <input
            type="number"
            disabled={Boolean(eff.is_infinite)}
            value={eff.is_infinite ? 0 : eff.duration !== undefined ? eff.duration : 3}
            onChange={(e) => handleFieldChange('duration', parseInt(e.target.value, 10) || 0)}
            className={`w-full border rounded p-1 text-xs text-center font-bold outline-none ${
              eff.is_infinite
                ? 'bg-gray-800 border-gray-700 text-gray-500 cursor-not-allowed'
                : 'bg-[#0f0f12] border-gray-600 text-white focus:border-green-500'
            }`}
          />
        </div>

        <button
          type="button"
          onClick={() => {
            const nextVal = eff.is_infinite ? 0 : 1;
            const nextDuration = nextVal === 1 ? 0 : eff.duration || 3;
            onChange({
              ...eff,
              is_infinite: nextVal,
              duration: nextDuration,
              is_recurring: calcRecurring(eff.effect_code, nextDuration, nextVal),
            });
          }}
          className={`px-1.5 py-1 rounded text-xs font-bold transition-all border ${
            eff.is_infinite
              ? 'bg-purple-900/80 border-purple-500 text-purple-200 shadow-sm shadow-purple-500/50'
              : 'bg-[#0f0f12] border-gray-700 text-gray-500 hover:text-gray-300'
          }`}
          title="Bật/Tắt Hiệu ứng Vĩnh viễn (Infinite)"
        >
          ∞
        </button>
      </div>

      {isField && isSkill && onAddBreak && (
        <button
          type="button"
          onClick={onAddBreak}
          className="flex-shrink-0 bg-amber-900/50 hover:bg-amber-700 text-amber-200 border border-amber-600/70 px-2 py-1 rounded transition-colors text-xs font-bold whitespace-nowrap"
          title="Thêm hiệu ứng khi Field vỡ (Break)"
        >
          + Break
        </button>
      )}

      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="flex-shrink-0 bg-red-900/40 hover:bg-red-600 text-red-300 hover:text-white px-2 py-1 rounded transition-colors text-xs font-bold"
          title="Xóa hiệu ứng này"
        >
          ✕
        </button>
      )}
    </div>
  );
};

export default memo(EffectRowItem);