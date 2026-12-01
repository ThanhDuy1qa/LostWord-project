import React, { memo, useMemo } from 'react';
import { filterEffectsByContext } from '../utils/effectFilter';

const TRIGGER_OPTIONS = [
  { value: 'PASSIVE', label: 'Passive (Mặc định)' },
  { value: 'ON_BOOST', label: 'On Boost (Khi Boost)' },
  { value: 'ON_GRAZE', label: 'On Graze (Khi Graze)' },
];

const TARGET_OPTIONS = ['SELF', 'ALLIES', 'ENEMIES'];
const BARRIER_LIST = ['Burn', 'Freeze', 'Paralyze', 'Poison', 'Blind'];

const BARRIER_STAT_MAP = {
  BARRIER_BOOST_ATK: {
    label: 'Tăng chỉ số tấn công mỗi lớp:',
    color: 'text-rose-300 border-rose-500/50 bg-rose-950/40',
    stats: [
      { label: 'Yang ATK', codes: ['YANG_ATK'], fallbackIcon: 'YangAtkUp' },
      { label: 'Yin ATK', codes: ['YING_ATK', 'YIN_ATK'], fallbackIcon: 'YinAtkUp' },
      { label: 'Crit ATK', codes: ['CRIT_ATK'], fallbackIcon: 'CritAtkUp' },
      { label: 'Crit ACC', codes: ['CRIT_ACC'], fallbackIcon: 'CritAccuracyUp' },
    ],
  },
  BARRIER_BOOST_DEF: {
    label: 'Tăng chỉ số phòng thủ mỗi lớp:',
    color: 'text-sky-300 border-sky-500/50 bg-sky-950/40',
    stats: [
      { label: 'Yang DEF', codes: ['YANG_DEF'], fallbackIcon: 'YangDefUp' },
      { label: 'Yin DEF', codes: ['YING_DEF', 'YIN_DEF'], fallbackIcon: 'YinDefUp' },
      { label: 'Crit DEF', codes: ['CRIT_DEF'], fallbackIcon: 'CritDefUp' },
      { label: 'Crit EVA', codes: ['CRIT_EVA', 'CRIT_EVASION'], fallbackIcon: 'CritEvasionUp' },
    ],
  },
  BARRIER_BOOST_SUPPORT: {
    label: 'Tăng chỉ số hỗ trợ mỗi lớp:',
    color: 'text-emerald-300 border-emerald-500/50 bg-emerald-950/40',
    stats: [
      { label: 'Agility', codes: ['AGI'], fallbackIcon: 'AgilityUp' },
      { label: 'Accuracy', codes: ['ACC'], fallbackIcon: 'AccuracyUp' },
      { label: 'Evasion', codes: ['EVA'], fallbackIcon: 'EvasionUp' },
    ],
  },
  BARRIER_CONVERT_P: {
    label: 'Chuyển hóa dị trạng thành:',
    color: 'text-amber-300 border-amber-500/50 bg-amber-950/40',
    stats: [
      { label: 'Spirit Power (P)', codes: ['SPIRIT_POWER_UP'], fallbackIcon: 'SpiritPowerUp' },
    ],
  },
  BARRIER_CONVERT_HP: {
    label: 'Chuyển hóa dị trạng thành:',
    color: 'text-lime-300 border-lime-500/50 bg-lime-950/40',
    stats: [
      { label: 'Hồi HP (%)', codes: ['HP_RECOVERY'], fallbackIcon: 'HpRecoveryUp' },
    ],
  },
  BARRIER_VOID: {
    label: 'Hiệu ứng:',
    color: 'text-purple-300 border-purple-500/50 bg-purple-950/40',
    stats: [{ label: 'Miễn nhiễm hoàn toàn (Void)', codes: [], fallbackIcon: '' }],
  },
  BARRIER_REFLECT: {
    label: 'Hiệu ứng:',
    color: 'text-cyan-300 border-cyan-500/50 bg-cyan-950/40',
    stats: [{ label: 'Phản ngược lại kẻ địch (Reflect)', codes: [], fallbackIcon: '' }],
  },
};

const FALLBACK_ABILITY_EFFECTS = [
  {
    effect_code: 'DMG_TO_EFFECTIVE',
    effect_name: 'DMG to effective elements',
    effect_group: 'Elemental DMG Modifier',
  },
  {
    effect_code: 'DMG_TO_RESISTED',
    effect_name: 'DMG to resisted elements',
    effect_group: 'Elemental DMG Modifier',
  },
  {
    effect_code: 'DMG_FROM_FAVOURABLE',
    effect_name: 'DMG from favourable elements',
    effect_group: 'Elemental DMG Modifier',
  },
  {
    effect_code: 'DMG_FROM_UNFAVOURABLE',
    effect_name: 'DMG from unfavourable elements',
    effect_group: 'Elemental DMG Modifier',
  },
  {
    effect_code: 'BARRIER_BOOST_ATK',
    effect_name: 'Each layer boosts ATK (Yang/Yin ATK, Crit ATK, Crit ACC)',
    effect_group: 'Passive Barrier',
  },
  {
    effect_code: 'BARRIER_BOOST_DEF',
    effect_name: 'Each layer boosts DEF (Yang/Yin DEF, Crit DEF, Crit EVA)',
    effect_group: 'Passive Barrier',
  },
  {
    effect_code: 'BARRIER_BOOST_SUPPORT',
    effect_name: 'Each layer boosts Support (Agility, Accuracy, Evasion)',
    effect_group: 'Passive Barrier',
  },
  {
    effect_code: 'BARRIER_CONVERT_P',
    effect_name: 'Converts barrier anomaly into Spirit Power',
    effect_group: 'Passive Barrier',
  },
  {
    effect_code: 'BARRIER_CONVERT_HP',
    effect_name: 'Converts barrier anomaly into HP',
    effect_group: 'Passive Barrier',
  },
  {
    effect_code: 'BARRIER_VOID',
    effect_name: 'Void (Immune to barrier anomaly)',
    effect_group: 'Passive Barrier',
  },
  {
    effect_code: 'BARRIER_REFLECT',
    effect_name: 'Reflects barrier anomaly',
    effect_group: 'Passive Barrier',
  },
];

// Chuẩn hóa đường dẫn icon (tự thêm .webp nếu DB lưu thiếu đuôi file)
const normalizeIconUrl = (rawUrl, fallbackPath = '') => {
  const url = rawUrl || fallbackPath;
  if (!url) return '';
  return /\.(webp|png|jpg|jpeg|svg)$/i.test(url) ? url : `${url}.webp`;
};

const FriendAbilityForm = ({
  ability = [],
  switchEffect = '',
  effectDict = [],
  onChangeAbility,
  onChangeSwitchEffect,
}) => {
 // Dictionary đầy đủ (dùng cho On Boost / On Graze và tra cứu icon)
  const mergedDict = useMemo(() => {
    const map = new Map();
    FALLBACK_ABILITY_EFFECTS.forEach((item) => map.set(item.effect_code, item));
    effectDict.forEach((item) => {
      const existing = map.get(item.effect_code);
      map.set(item.effect_code, existing ? { ...item, effect_name: existing.effect_name } : item);
    });
    return Array.from(map.values());
  }, [effectDict]);

  // Dictionary chỉ chứa hiệu ứng ngữ cảnh PASSIVE (loại bỏ ANOMALY_* của Skill)
  const passiveDict = useMemo(() => {
    const map = new Map();
    FALLBACK_ABILITY_EFFECTS.forEach((item) => map.set(item.effect_code, item));
    filterEffectsByContext(effectDict, 'PASSIVE').forEach((item) => {
      if (String(item.effect_code).startsWith('ANOMALY_')) return;
      const existing = map.get(item.effect_code);
      map.set(item.effect_code, existing ? { ...item, effect_name: existing.effect_name } : item);
    });
    return Array.from(map.values());
  }, [effectDict]);

  // Nhóm dùng cho trigger PASSIVE (Mặc định)
  const passiveGroups = useMemo(() => {
    const groups = new Set(['Elemental DMG Modifier', 'Passive Barrier']);
    passiveDict.forEach((item) => {
      if (item.effect_group && item.effect_group !== 'Barrier Anomaly') {
        groups.add(item.effect_group);
      }
    });
    return Array.from(groups);
  }, [passiveDict]);

  // Nhóm dùng cho trigger ON_BOOST / ON_GRAZE (chỉ hiện các nhóm buff/debuff của Skill)
  const activeTriggerGroups = useMemo(() => {
    const groups = new Set();
    filterEffectsByContext(effectDict, 'SKILL').forEach((item) => {
      if (item.effect_group && item.effect_group !== 'Field Effect') {
        groups.add(item.effect_group);
      }
    });
    return Array.from(groups);
  }, [effectDict]);

  // Lấy icon của chỉ số tăng từ effectDict hoặc thư mục /image/effect/
  const resolveStatIcon = (codes = [], fallbackIcon = '') => {
    for (const code of codes) {
      const found = mergedDict.find((d) => String(d.effect_code).toUpperCase() === code);
      if (found?.icon_up_url) {
        return normalizeIconUrl(found.icon_up_url, fallbackIcon ? `/image/effect/${fallbackIcon}.webp` : '');
      }
    }
    return fallbackIcon ? `/image/effect/${fallbackIcon}.webp` : '';
  };

  // Lấy icon dự phòng của Barrier từ effectDict nếu /image/effect/<Barrier>.webp không tồn tại
  const resolveFallbackBarrierIcon = (barrierName) => {
    const anomalyCode = `ANOMALY_${barrierName.toUpperCase()}`;
    const found = mergedDict.find((d) => String(d.effect_code).toUpperCase() === anomalyCode);
    return found?.icon_up_url ? normalizeIconUrl(found.icon_up_url) : '';
  };

  const handleAddRow = () => {
    onChangeAbility([
      ...ability,
      {
        trigger_type: 'PASSIVE',
        target: 'SELF',
        ui_group: 'Elemental DMG Modifier',
        effect_code: 'DMG_TO_EFFECTIVE',
        direction: 'UP',
        value: 20,
        duration: 0,
        barrier_types: '',
      },
    ]);
  };

  const handleRemoveRow = (idx) => {
    onChangeAbility(ability.filter((_, i) => i !== idx));
  };

  const handleFieldChange = (idx, field, val) => {
    const updated = [...ability];
    const current = { ...updated[idx], [field]: val };

    if (field === 'trigger_type') {
      if (val === 'ON_BOOST' || val === 'ON_GRAZE') {
        current.duration = current.duration > 0 ? current.duration : 1;
        current.barrier_types = '';
        if (!activeTriggerGroups.includes(current.ui_group)) {
          current.ui_group = 'Status Buff';
          const firstBuff = mergedDict.find((d) => d.effect_group === 'Status Buff');
          if (firstBuff) current.effect_code = firstBuff.effect_code;
        }
      } else {
        current.duration = 0;
        current.target = 'SELF';
        if (!passiveGroups.includes(current.ui_group)) {
          current.ui_group = 'Elemental DMG Modifier';
          current.effect_code = 'DMG_TO_EFFECTIVE';
          current.direction = 'UP';
        }
      }
    }

    if (field === 'ui_group') {
      const sourceDict = current.trigger_type === 'PASSIVE' ? passiveDict : mergedDict;
      const firstInGroup = sourceDict.find((d) => d.effect_group === val);
      if (firstInGroup) {
        current.effect_code = firstInGroup.effect_code;
      }
      if (val === 'Passive Barrier' || val === 'Barrier Anomaly') {
        current.target = 'SELF';
        current.duration = 0;
        current.direction = 'UP';
        current.value =
          current.effect_code === 'BARRIER_CONVERT_P'
            ? 1.5
            : current.effect_code === 'BARRIER_CONVERT_HP'
            ? 5
            : 1;
      } else if (val === 'Elemental DMG Modifier') {
        current.target = 'SELF';
        current.duration = 0;
        current.barrier_types = '';
        current.direction = current.effect_code.startsWith('DMG_FROM_') ? 'DOWN' : 'UP';
      }
    }

    if (field === 'effect_code') {
      if (val.startsWith('DMG_FROM_')) current.direction = 'DOWN';
      if (val.startsWith('DMG_TO_')) current.direction = 'UP';
      if (!val.startsWith('BARRIER_')) current.barrier_types = '';
    }

    updated[idx] = current;
    onChangeAbility(updated);
  };

  const handleToggleBarrier = (idx, barrierName) => {
    const currentStr = ability[idx]?.barrier_types || '';
    const currentArr = currentStr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const nextArr = currentArr.includes(barrierName)
      ? currentArr.filter((b) => b !== barrierName)
      : [...currentArr, barrierName];

    const ordered = BARRIER_LIST.filter((b) => nextArr.includes(b));
    handleFieldChange(idx, 'barrier_types', ordered.join(', '));
  };

  return (
    <div className="bg-[#1d1d24] p-4 rounded-lg border border-gray-700 flex flex-col gap-4">
      <div className="flex items-center justify-between border-b border-gray-800 pb-2">
        <h3 className="text-sm font-bold text-[#e1c16e] uppercase tracking-wider">
          ✨ Năng Lực Đặc Biệt (Ability & Switch Effect)
        </h3>
      </div>

      {/* Switch Effect */}
      <div>
        <label className="block text-xs font-semibold text-gray-400 mb-1">
          Switch Effect (Hiệu ứng khi đổi nhân vật)
        </label>
        <input
          type="text"
          value={switchEffect || ''}
          onChange={(e) => onChangeSwitchEffect(e.target.value)}
          placeholder="VD: Boosts Yang ATK by 2 levels..."
          className="w-full bg-[#0f0f12] border border-gray-600 rounded p-2 text-xs text-cyan-300 font-semibold outline-none focus:border-cyan-500"
        />
      </div>

      {/* Header danh sách dòng Ability */}
      <div className="flex items-center justify-between mt-1">
        <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">
          ✦ Các Dòng Năng Lực Chi Tiết ({ability.length})
        </span>
        <button
          type="button"
          onClick={handleAddRow}
          className="bg-cyan-950/80 hover:bg-cyan-900 text-cyan-300 border border-cyan-700 text-xs font-bold px-3 py-1.5 rounded transition-colors"
        >
          + Thêm Dòng Ability
        </button>
      </div>

      <div className="flex flex-col gap-3">
        {ability.map((item, idx) => {
          const isTriggerActive = item.trigger_type === 'ON_BOOST' || item.trigger_type === 'ON_GRAZE';
          const isBarrierGroup =
            item.ui_group === 'Passive Barrier' ||
            item.ui_group === 'Barrier Anomaly' ||
            String(item.effect_code).startsWith('BARRIER_');
          const isElementGroup =
            item.ui_group === 'Elemental DMG Modifier' ||
            String(item.effect_code).startsWith('DMG_TO_') ||
            String(item.effect_code).startsWith('DMG_FROM_');
          const showBarrierValue =
            item.effect_code === 'BARRIER_CONVERT_P' || item.effect_code === 'BARRIER_CONVERT_HP';

          const currentGroups = isTriggerActive ? activeTriggerGroups : passiveGroups;
          const activeDict = isTriggerActive ? mergedDict : passiveDict;

          const filteredEffects = activeDict.filter((d) => {
            if (item.ui_group && d.effect_group !== item.ui_group) return false;
            return true;
          });
          const displayEffects = filteredEffects.length > 0 ? filteredEffects : activeDict;

          const activeBarriers = (item.barrier_types || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const barrierInfo = BARRIER_STAT_MAP[item.effect_code];

          return (
            <div key={idx} className="bg-[#121216] p-3.5 rounded-lg border border-gray-800 flex flex-col gap-3">
              {/* Hàng 1: STT + Trigger + Target + Nút xóa */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-amber-400 mr-1">#{idx + 1}</span>

                  <select
                    value={item.trigger_type || 'PASSIVE'}
                    onChange={(e) => handleFieldChange(idx, 'trigger_type', e.target.value)}
                    className="bg-[#1a1a22] border border-purple-500/60 text-purple-300 text-xs font-bold rounded px-2.5 py-1.5 outline-none"
                  >
                    {TRIGGER_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value} className="bg-[#18181c]">
                        {t.label}
                      </option>
                    ))}
                  </select>

                  {!isBarrierGroup && !isElementGroup && (
                    <select
                      value={item.target || 'SELF'}
                      onChange={(e) => handleFieldChange(idx, 'target', e.target.value)}
                      className="bg-[#1a1a22] border border-emerald-500/60 text-emerald-300 text-xs font-bold rounded px-2.5 py-1.5 outline-none"
                    >
                      {TARGET_OPTIONS.map((tg) => (
                        <option key={tg} value={tg} className="bg-[#18181c]">
                          [{tg}]
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleRemoveRow(idx)}
                  className="bg-red-950/60 hover:bg-red-900 text-red-400 border border-red-800/80 px-2.5 py-1 rounded text-xs font-bold"
                  title="Xóa dòng này"
                >
                  ✕
                </button>
              </div>

              {/* Hàng 2: Nhóm Effect + Effect Code + Chiều + Giá trị + Lượt */}
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
                <div className="col-span-2 sm:col-span-4">
                  <label className="block text-[10px] text-gray-400 mb-0.5">Nhóm Effect</label>
                  <select
                    value={item.ui_group || ''}
                    onChange={(e) => handleFieldChange(idx, 'ui_group', e.target.value)}
                    className="w-full bg-[#0f0f12] border border-gray-700 text-gray-200 text-xs rounded px-2 py-1.5 outline-none"
                  >
                    {currentGroups.map((g) => (
                      <option key={g} value={g} className="bg-[#18181c]">
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-2 sm:col-span-5">
                  <label className="block text-[10px] text-gray-400 mb-0.5">Thuộc tính (Effect Code)</label>
                  <select
                    value={item.effect_code || ''}
                    onChange={(e) => handleFieldChange(idx, 'effect_code', e.target.value)}
                    className="w-full bg-[#0f0f12] border border-cyan-700/70 text-cyan-300 font-bold text-xs rounded px-2 py-1.5 outline-none"
                  >
                    {!displayEffects.some((d) => d.effect_code === item.effect_code) && item.effect_code && (
                      <option value={item.effect_code}>{item.effect_code}</option>
                    )}
                    {displayEffects.map((eff) => (
                      <option key={eff.effect_code} value={eff.effect_code} className="bg-[#18181c] text-white">
                        {eff.effect_name} ({eff.effect_code})
                      </option>
                    ))}
                  </select>
                </div>

                {!isBarrierGroup && (
                  <div className="col-span-1 sm:col-span-1">
                    <label className="block text-[10px] text-gray-400 mb-0.5">Chiều</label>
                    <select
                      value={item.direction || 'UP'}
                      onChange={(e) => handleFieldChange(idx, 'direction', e.target.value)}
                      className={`w-full bg-[#0f0f12] border border-gray-700 text-xs font-bold rounded px-1.5 py-1.5 outline-none ${
                        item.direction === 'DOWN' ? 'text-red-400' : 'text-emerald-400'
                      }`}
                    >
                      <option value="UP">+</option>
                      <option value="DOWN">-</option>
                    </select>
                  </div>
                )}

                {(!isBarrierGroup || showBarrierValue) && (
                  <div className="col-span-1 sm:col-span-1">
                    <label className="block text-[10px] text-gray-400 mb-0.5">
                      {isElementGroup || item.effect_code === 'BARRIER_CONVERT_HP' ? 'Giá trị (%)' : 'Giá trị'}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={item.value ?? 0}
                      onChange={(e) => handleFieldChange(idx, 'value', parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#0f0f12] border border-gray-700 text-amber-300 font-bold text-center text-xs rounded py-1.5 outline-none"
                    />
                  </div>
                )}

                {isTriggerActive && (
                  <div className="col-span-1 sm:col-span-1">
                    <label className="block text-[10px] text-gray-400 mb-0.5">Lượt</label>
                    <input
                      type="number"
                      min="1"
                      value={item.duration || 1}
                      onChange={(e) => handleFieldChange(idx, 'duration', parseInt(e.target.value, 10) || 1)}
                      className="w-full bg-[#0f0f12] border border-gray-700 text-white text-center text-xs rounded py-1.5 outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Hàng 3 (Barrier Anomaly): Nút chọn dị trạng có icon + Hiển thị các thuộc tính tăng có icon */}
              {isBarrierGroup && (
                <div className="bg-[#0f0f12] p-2.5 rounded border border-gray-800 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-gray-400">Dị trạng kích hoạt:</span>
                    {BARRIER_LIST.map((bName) => {
                      const active = activeBarriers.includes(bName);
                      const primaryBarrierIcon = `/image/barrier/${bName}.webp`;
                      const fallbackBarrierIcon = resolveFallbackBarrierIcon(bName);

                      return (
                        <button
                          key={bName}
                          type="button"
                          onClick={() => handleToggleBarrier(idx, bName)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold border transition-all ${
                            active
                              ? 'bg-amber-500/20 border-amber-400 text-amber-300 shadow-sm'
                              : 'bg-[#18181c] border-gray-700 text-gray-400 hover:text-white opacity-75 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={primaryBarrierIcon}
                            alt={bName}
                            className="w-4 h-4 object-contain"
                            onError={(e) => {
                              if (fallbackBarrierIcon && e.currentTarget.src !== window.location.origin + fallbackBarrierIcon) {
                                e.currentTarget.src = fallbackBarrierIcon;
                              } else {
                                e.currentTarget.style.display = 'none';
                              }
                            }}
                          />
                          <span>{bName}</span>
                        </button>
                      );
                    })}
                  </div>

                  {barrierInfo && (
                    <div className="flex flex-wrap items-center gap-2 text-xs pt-2 border-t border-gray-800/80">
                      <span className="text-gray-400">{barrierInfo.label}</span>
                      {barrierInfo.stats.map((st) => {
                        const iconUrl = resolveStatIcon(st.codes, st.fallbackIcon);
                        return (
                          <span
                            key={st.label}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border font-bold text-[11px] ${barrierInfo.color}`}
                          >
                            {iconUrl && (
                              <img
                                src={iconUrl}
                                alt={st.label}
                                className="w-4 h-4 object-contain"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            )}
                            <span>{st.label}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {ability.length === 0 && (
          <p className="text-xs text-gray-500 italic text-center py-3">
            Chưa có dòng Ability nào. Nhấn "+ Thêm Dòng Ability" hoặc nạp từ JSON.
          </p>
        )}
      </div>
    </div>
  );
};

export default memo(FriendAbilityForm);