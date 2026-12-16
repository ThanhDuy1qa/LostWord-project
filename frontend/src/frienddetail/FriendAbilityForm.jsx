import React, { memo, useMemo } from 'react';
import { filterEffectsByContext } from '../utils/effectFilter';
import { ensureWebp } from '../utils/iconResolver';
import { toCloudImageUrl, getBarrierIconUrl } from '../utils/imageUtils';
import {
  ABILITY_TRIGGER_OPTIONS,
  BARRIER_ANOMALY_LIST,
  BARRIER_STAT_MAP,
  FALLBACK_ABILITY_EFFECTS,
} from '../constants/friendDetailConfig';

const ABILITY_TARGETS = ['SELF', 'ALLIES', 'ENEMIES'];

const FriendAbilityForm = ({
  ability = [],
  switchEffect = '',
  effectDict = [],
  onChangeAbility,
  onChangeSwitchEffect,
}) => {
  const { mergedDict, mergedMap, passiveDict, passiveGroups, activeTriggerGroups } = useMemo(() => {
    const mMap = new Map();
    FALLBACK_ABILITY_EFFECTS.forEach((item) => mMap.set(item.effect_code, item));
    effectDict.forEach((item) => {
      const code = String(item.effect_code || '').toUpperCase();
      const existing = mMap.get(code);
      mMap.set(code, existing ? { ...item, effect_name: existing.effect_name } : item);
    });

    const pMap = new Map();
    FALLBACK_ABILITY_EFFECTS.forEach((item) => pMap.set(item.effect_code, item));
    filterEffectsByContext(effectDict, 'PASSIVE').forEach((item) => {
      const code = String(item.effect_code || '').toUpperCase();
      if (code.startsWith('ANOMALY_')) return;
      const existing = pMap.get(code);
      pMap.set(code, existing ? { ...item, effect_name: existing.effect_name } : item);
    });

    const pList = Array.from(pMap.values());
    const pGroups = new Set(['Elemental DMG Modifier', 'Passive Barrier']);
    pList.forEach((item) => {
      if (item.effect_group && item.effect_group !== 'Barrier Anomaly') pGroups.add(item.effect_group);
    });

    const aGroups = new Set();
    filterEffectsByContext(effectDict, 'SKILL').forEach((item) => {
      if (item.effect_group && item.effect_group !== 'Field Effect') aGroups.add(item.effect_group);
    });

    return {
      mergedDict: Array.from(mMap.values()),
      mergedMap: mMap,
      passiveDict: pList,
      passiveGroups: Array.from(pGroups),
      activeTriggerGroups: Array.from(aGroups),
    };
  }, [effectDict]);

  const resolveStatIcon = (codes = [], fallbackIcon = '') => {
  for (const code of codes) {
    const found = mergedMap.get(code);
    if (found?.icon_up_url) return toCloudImageUrl(ensureWebp(found.icon_up_url));
  }
  return fallbackIcon ? toCloudImageUrl(`/image/effect/${fallbackIcon}.webp`) : '';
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
          current.effect_code = mergedDict.find((d) => d.effect_group === 'Status Buff')?.effect_code || '';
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
      if (firstInGroup) current.effect_code = firstInGroup.effect_code;

      if (val === 'Passive Barrier' || val === 'Barrier Anomaly') {
        current.target = 'SELF';
        current.duration = 0;
        current.direction = 'UP';
        current.value = current.effect_code === 'BARRIER_CONVERT_P' ? 1.5 : current.effect_code === 'BARRIER_CONVERT_HP' ? 5 : 1;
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
    const currentArr = (ability[idx]?.barrier_types || '').split(',').map((s) => s.trim()).filter(Boolean);
    const nextArr = currentArr.includes(barrierName)
      ? currentArr.filter((b) => b !== barrierName)
      : [...currentArr, barrierName];
    handleFieldChange(idx, 'barrier_types', BARRIER_ANOMALY_LIST.filter((b) => nextArr.includes(b)).join(', '));
  };

  return (
    <div className="bg-[#1C1A17] p-4 rounded-xl border border-[#3B332A] flex flex-col gap-4 shadow-lg">
      <div className="flex items-center justify-between border-b border-[#2E2821] pb-2">
        <h3 className="text-sm font-serif font-bold text-[#E6C78A] uppercase tracking-wider">
          Ability & Switch Effect
        </h3>
      </div>

      <div>
        <label className="block text-xs font-serif font-semibold text-[#B5A58A] mb-1">Switch Effect</label>
        <input
          type="text"
          value={switchEffect || ''}
          onChange={(e) => onChangeSwitchEffect(e.target.value)}
          placeholder="e.g. Boosts Yang ATK by 2 levels..."
          className="w-full bg-[#0D0C0B] border border-[#453C31] focus:border-[#C8A464] rounded-lg px-3 py-2 text-xs text-[#E6C78A] font-semibold placeholder-[#7D7260] outline-none"
        />
      </div>

      <div className="flex items-center justify-between mt-1">
        <span className="text-xs font-serif font-bold text-[#C8A464] uppercase tracking-wider">
          Ability Effects ({ability.length})
        </span>
        <button
          type="button"
          onClick={() =>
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
            ])
          }
          className="bg-[#292217] hover:bg-[#382E1F] text-[#E6C78A] border border-[#6E5836] text-xs font-bold px-3 py-1.5 rounded-lg"
        >
          Add Ability Row
        </button>
      </div>

      <div className="flex flex-col gap-3">
        {ability.map((item, idx) => {
          const code = String(item.effect_code || '');
          const isTriggerActive = item.trigger_type === 'ON_BOOST' || item.trigger_type === 'ON_GRAZE';
          const isBarrierGroup = item.ui_group === 'Passive Barrier' || item.ui_group === 'Barrier Anomaly' || code.startsWith('BARRIER_');
          const isElementGroup = item.ui_group === 'Elemental DMG Modifier' || code.startsWith('DMG_TO_') || code.startsWith('DMG_FROM_');
          const showBarrierValue = code === 'BARRIER_CONVERT_P' || code === 'BARRIER_CONVERT_HP';

          const currentGroups = isTriggerActive ? activeTriggerGroups : passiveGroups;
          const activeDict = isTriggerActive ? mergedDict : passiveDict;
          const filteredEffects = activeDict.filter((d) => !item.ui_group || d.effect_group === item.ui_group);
          const displayEffects = filteredEffects.length > 0 ? filteredEffects : activeDict;

          const activeBarriers = (item.barrier_types || '').split(',').map((s) => s.trim()).filter(Boolean);
          const barrierInfo = BARRIER_STAT_MAP[code];

          return (
            <div key={item.id || `ability-${idx}`} className="bg-[#141210] p-3.5 rounded-lg border border-[#332C24] flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-[#C8A464] mr-1">#{idx + 1}</span>
                  <select
                    value={item.trigger_type || 'PASSIVE'}
                    onChange={(e) => handleFieldChange(idx, 'trigger_type', e.target.value)}
                    className="bg-[#1C1A17] border border-[#5E4673] text-[#D4BEE6] text-xs font-bold rounded px-2.5 py-1.5 outline-none"
                  >
                    {ABILITY_TRIGGER_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>

                  {!isBarrierGroup && !isElementGroup && (
                    <select
                      value={item.target || 'SELF'}
                      onChange={(e) => handleFieldChange(idx, 'target', e.target.value)}
                      className="bg-[#1C1A17] border border-[#3B664E] text-[#84C7A0] text-xs font-bold rounded px-2.5 py-1.5 outline-none"
                    >
                      {ABILITY_TARGETS.map((tg) => <option key={tg} value={tg}>[{tg}]</option>)}
                    </select>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onChangeAbility(ability.filter((_, i) => i !== idx))}
                  className="w-7 h-7 flex items-center justify-center bg-[#2B1717] hover:bg-[#472222] text-[#E08B96] hover:text-white border border-[#633232] rounded text-xs font-bold"
                >
                  X
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
                <div className="col-span-2 sm:col-span-4">
                  <label className="block text-[10px] text-[#9E917A] mb-0.5">Effect Group</label>
                  <select
                    value={item.ui_group || ''}
                    onChange={(e) => handleFieldChange(idx, 'ui_group', e.target.value)}
                    className="w-full bg-[#0D0C0B] border border-[#453C31] text-[#DFD5C0] text-xs rounded px-2 py-1.5 outline-none"
                  >
                    {currentGroups.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>

                <div className="col-span-2 sm:col-span-5">
                  <label className="block text-[10px] text-[#9E917A] mb-0.5">Effect Code</label>
                  <select
                    value={code}
                    onChange={(e) => handleFieldChange(idx, 'effect_code', e.target.value)}
                    className="w-full bg-[#0D0C0B] border border-[#453C31] text-[#E6C78A] font-bold text-xs rounded px-2 py-1.5 outline-none"
                  >
                    {!displayEffects.some((d) => d.effect_code === code) && code && <option value={code}>{code}</option>}
                    {displayEffects.map((eff) => (
                      <option key={eff.effect_code} value={eff.effect_code}>{eff.effect_name} ({eff.effect_code})</option>
                    ))}
                  </select>
                </div>

                {!isBarrierGroup && (
                  <div className="col-span-1 sm:col-span-1">
                    <label className="block text-[10px] text-[#9E917A] mb-0.5">Dir</label>
                    <select
                      value={item.direction || 'UP'}
                      onChange={(e) => handleFieldChange(idx, 'direction', e.target.value)}
                      className={`w-full bg-[#0D0C0B] border border-[#453C31] text-xs font-bold rounded px-1.5 py-1.5 outline-none ${
                        item.direction === 'DOWN' ? 'text-[#E08B96]' : 'text-[#84C7A0]'
                      }`}
                    >
                      <option value="UP">+</option>
                      <option value="DOWN">-</option>
                    </select>
                  </div>
                )}

                {(!isBarrierGroup || showBarrierValue) && (
                  <div className="col-span-1 sm:col-span-1">
                    <label className="block text-[10px] text-[#9E917A] mb-0.5">
                      {isElementGroup || code === 'BARRIER_CONVERT_HP' ? 'Val (%)' : 'Val'}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={item.value ?? 0}
                      onChange={(e) => handleFieldChange(idx, 'value', parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#0D0C0B] border border-[#453C31] text-[#EDE6D6] font-bold text-center text-xs rounded py-1.5 outline-none"
                    />
                  </div>
                )}

                {isTriggerActive && (
                  <div className="col-span-1 sm:col-span-1">
                    <label className="block text-[10px] text-[#9E917A] mb-0.5">Turn</label>
                    <input
                      type="number"
                      min="1"
                      value={item.duration || 1}
                      onChange={(e) => handleFieldChange(idx, 'duration', parseInt(e.target.value, 10) || 1)}
                      className="w-full bg-[#0D0C0B] border border-[#453C31] text-[#EDE6D6] text-center text-xs rounded py-1.5 outline-none"
                    />
                  </div>
                )}
              </div>

              {isBarrierGroup && (
                <div className="bg-[#0D0C0B] p-2.5 rounded border border-[#2E2821] flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-[#9E917A]">Trigger Anomalies:</span>
                    {BARRIER_ANOMALY_LIST.map((bName) => {
                      const active = activeBarriers.includes(bName);
                      const fallbackIcon = resolveStatIcon([`ANOMALY_${bName.toUpperCase()}`]);
                      return (
                        <button
                          key={bName}
                          type="button"
                          onClick={() => handleToggleBarrier(idx, bName)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold border transition-all ${
                            active
                              ? 'bg-[#292217] border-[#C8A464] text-[#E6C78A]'
                              : 'bg-[#18181C] border-[#383430] text-[#7A7267] hover:text-[#DFD5C0]'
                          }`}
                        >
                          <img
                            src={getBarrierIconUrl(bName)}
                            alt={bName}
                            className="w-4 h-4 object-contain"
                            onError={(e) => {
                              if (fallbackIcon && !e.currentTarget.dataset.retried) {
                                e.currentTarget.dataset.retried = '1';
                                e.currentTarget.src = fallbackIcon;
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
                    <div className="flex flex-wrap items-center gap-2 text-xs pt-2 border-t border-[#26211B]">
                      <span className="text-[#9E917A]">{barrierInfo.label}</span>
                      {barrierInfo.stats.map((st) => {
                        const iconUrl = resolveStatIcon(st.codes, st.fallbackIcon);
                        return (
                          <span
                            key={st.label}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border font-bold text-[11px] ${barrierInfo.color}`}
                          >
                            {iconUrl && <img src={iconUrl} alt={st.label} className="w-4 h-4 object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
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
          <p className="text-xs text-[#7D7260] italic text-center py-3">
            No ability rows added yet. Click "Add Ability Row" or load from JSON.
          </p>
        )}
      </div>
    </div>
  );
};

export default memo(FriendAbilityForm);