// src/frienddetail/RebirthComparisonSection.jsx
import React, { memo } from 'react';
import { toCloudImageUrl, getRebirthIconUrl } from '../utils/imageUtils';
import {
  BARRIER_STAT_MAP,
  ABILITY_TRIGGER_LABELS,
  PASSIVE_TRIGGER_LABELS,
} from '../constants/friendDetailConfig';
import { formatLabel, formatNumberClean } from '../utils/friendDetailHelpers';
import { resolveEffectIcon, ensureWebp } from '../utils/iconResolver';
import SkillEffectsDisplay from './SkillEffectsDisplay';
import BulletLineCard from './BulletLineCard';

const REBIRTH_ICON_URL = getRebirthIconUrl();

const AbilityItemCard = ({ item, idx, effectMap, effectDict }) => {
  const upperCode = String(item.effect_code || '').toUpperCase();
  const triggerType = String(item.trigger_type || 'PASSIVE').toUpperCase();
  const isPassiveDefault = triggerType === 'PASSIVE';
  const isBoostOrGraze = triggerType === 'ON_BOOST' || triggerType === 'ON_GRAZE';

  const isBarrierGroup = upperCode.startsWith('BARRIER_');
  const isElementGroup = upperCode.startsWith('DMG_TO_') || upperCode.startsWith('DMG_FROM_');
  const showBarrierValue =
    upperCode === 'BARRIER_CONVERT_P' || upperCode === 'BARRIER_CONVERT_HP';

  const dictMatch = effectMap.get(upperCode);
  const effectLabel = dictMatch?.effect_name || formatLabel(upperCode);
  const triggerLabel = ABILITY_TRIGGER_LABELS[triggerType] || formatLabel(triggerType);

  const activeBarriers = (item.barrier_types || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const barrierInfo = BARRIER_STAT_MAP[upperCode];

  const iconUrl =
    !isBarrierGroup && !isElementGroup
      ? resolveEffectIcon({
          eff: item,
          dictMatch,
          dictList: effectDict,
          context: 'PASSIVE',
        }).src
      : '';

  const signedValue = `${item.direction === 'DOWN' ? '-' : '+'}${formatNumberClean(
    item.value ?? 0
  )}${isElementGroup || upperCode === 'BARRIER_CONVERT_HP' ? '%' : ''}`;

  return (
    <div className="bg-[#0D0C0B]/65 p-2.5 rounded-lg border border-[#332C24]/80 flex flex-col gap-1.5 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-extrabold text-[#C8A464]">#{idx + 1}</span>

        {!isPassiveDefault && (
          <span className="bg-[#1C1A17] border border-[#5E4673] text-[#D4BEE6] text-[11px] font-bold rounded px-2 py-0.5">
            {triggerLabel}
          </span>
        )}

        {!isBarrierGroup && !isElementGroup && item.target && (
          <span className="text-cyan-300 font-bold">[{item.target}]</span>
        )}

        {iconUrl && (
          <img
            src={iconUrl}
            alt={upperCode}
            className="w-4 h-4 object-contain"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        )}

        <span className="font-bold text-[#EDE6D6]">{effectLabel}</span>

        {(!isBarrierGroup || showBarrierValue) && (
          <span
            className={`font-extrabold ${
              item.direction === 'DOWN' ? 'text-[#E08B96]' : 'text-[#84C7A0]'
            }`}
          >
            {signedValue}
          </span>
        )}

        {!isBoostOrGraze && Number(item.duration) > 0 && (
          <span className="text-[#DFD5C0]">({item.duration}T)</span>
        )}
      </div>

      {isBarrierGroup && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#26211B]">
          {activeBarriers.map((bName) => (
            <span
              key={bName}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-bold border bg-[#292217]/80 border-[#C8A464] text-[#E6C78A]"
            >
              <img
                src={toCloudImageUrl(`/image/barrier/${bName}.webp`)}
                alt={bName}
                className="w-3.5 h-3.5 object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <span>{bName}</span>
            </span>
          ))}
          {barrierInfo && (
            <span className="text-[11px] text-[#9E917A]">{barrierInfo.label}</span>
          )}
        </div>
      )}
    </div>
  );
};

const PassiveItemCard = ({ item, idx, effectMap }) => {
  const upperCode = String(item.effect_code || '').toUpperCase();
  const triggerType = String(item.trigger_type || 'PASSIVE').toUpperCase();
  const isPassiveDefault = triggerType === 'PASSIVE';
  const isDmgReduction = upperCode === 'DMG_REDUCTION';

  const dictMatch = effectMap.get(upperCode);
  const rawIcon =
    item.direction === 'DOWN' && dictMatch?.icon_down_url
      ? dictMatch.icon_down_url
      : dictMatch?.icon_up_url;
  const iconUrl = ensureWebp(rawIcon);

  const baseLabel = isDmgReduction
    ? item.condition_text
      ? `DMG Reduction from ${item.condition_text}`
      : 'DMG Reduction from Any DMG'
    : dictMatch?.effect_name || formatLabel(upperCode);

  const signedValue = `${item.direction === 'DOWN' ? '-' : '+'}${formatNumberClean(
    item.value ?? 0
  )}${isDmgReduction ? '%' : ''}`;

  return (
    <div className="bg-[#0D0C0B]/65 p-2.5 rounded-lg border border-[#332C24]/80 flex flex-wrap items-center gap-1.5 text-xs">
      <span className="font-extrabold text-[#C8A464]">P{idx + 1}</span>

      {iconUrl && (
        <img
          src={iconUrl}
          alt={upperCode}
          className="w-4 h-4 object-contain"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      )}

      {!isPassiveDefault && (
        <span className="bg-[#1C1A17] border border-[#6E5836] text-[#E6C78A] text-[11px] font-bold rounded px-1.5 py-0.5">
          {PASSIVE_TRIGGER_LABELS[triggerType] || formatLabel(triggerType)}
        </span>
      )}

      <span className="text-cyan-300 font-bold">[{item.target || 'SELF'}]</span>
      <span className="font-bold text-[#EDE6D6]">{baseLabel}</span>
      <span
        className={`font-extrabold ${
          item.direction === 'DOWN' ? 'text-[#E08B96]' : 'text-[#84C7A0]'
        }`}
      >
        {signedValue}
      </span>

      {!isDmgReduction && item.condition_text && (
        <span className="text-[11px] text-[#D4BEE6] bg-[#1C1A17] border border-[#453C31] px-1.5 py-0.5 rounded">
          {item.condition_text}
        </span>
      )}

      {item.hp_condition && (
        <span className="text-[11px] text-[#F0A8B1] font-bold bg-[#2B1717] border border-[#633232] px-1.5 py-0.5 rounded">
          HP {item.hp_condition}
        </span>
      )}

      {Number(item.duration) > 0 && <span className="text-[#DFD5C0]">({item.duration}T)</span>}
      <span className="text-[#8EC5DB] font-semibold">({item.chance ?? 100}%)</span>
    </div>
  );
};

const RebirthComparisonSection = ({
  loading,
  comparison,
  normalName,
  rebirthName,
  effectDict = [],
  effectMap,
  onSelectMode,
}) => {
  const visibleSpellDiffs = (comparison?.spellDiffs || []).filter(
    (sc) => sc.preChanged || sc.changedBulletCount > 0 || sc.postChanged
  );

  return (
    <div className="animate-page-enter flex flex-col gap-4">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#231B2B]/80 via-[#1C1A17]/80 to-[#292217]/80 backdrop-blur-md border border-[#7A548C] rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#2D1F36] border border-[#7A548C] flex items-center justify-center shrink-0">
            <img src={REBIRTH_ICON_URL} alt="Rebirth" className="w-6 h-6 object-contain" />
          </div>
          <div>
            <h2 className="text-base sm:text-xl font-serif font-bold text-[#E6C78A]">
              Rebirth Upgrade Comparison
            </h2>
            <p className="text-xs sm:text-sm text-[#DFD5C0] flex flex-wrap items-center gap-1.5">
              <span>{normalName}</span>
              <span className="text-[#C8A464] font-bold">to</span>
              <span className="text-[#D4BEE6] font-bold">{rebirthName}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectMode('NORMAL')}
            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#141210]/85 hover:bg-[#26221D] text-[#DFD5C0] border border-[#453C31] hover:border-[#C8A464] transition-colors cursor-pointer"
          >
            View Normal Profile
          </button>
          <button
            type="button"
            onClick={() => onSelectMode('REBIRTH')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#2D1F36] hover:bg-[#3D294A] text-[#E6C78A] border border-[#7A548C] hover:border-[#C8A464] transition-colors cursor-pointer"
          >
            <img src={REBIRTH_ICON_URL} alt="Rebirth" className="w-3.5 h-3.5 object-contain" />
            <span>View Rebirth Profile</span>
          </button>
        </div>
      </div>

      {loading || !comparison ? (
        <div className="bg-[#1C1A17]/40 backdrop-blur-sm border border-[#3B332A]/70 rounded-xl py-16 text-center text-[#E6C78A] font-serif text-base animate-pulse">
          Loading Rebirth comparison data...
        </div>
      ) : (
        <>
          {/* 1. STATS CHANGES */}
          <div className="bg-[#1C1A17]/35 backdrop-blur-sm p-4 sm:p-5 rounded-xl border border-[#3B332A]/70 flex flex-col gap-3">
            <h3 className="text-sm sm:text-base font-serif font-bold uppercase tracking-wider text-[#E6C78A] border-b border-[#2E2821]/70 pb-2">
              1. Base Stats Changes
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {comparison.statDiffs.map((st) => (
                <div
                  key={st.key}
                  className={`border rounded-xl p-3 flex flex-col justify-between gap-1.5 ${
                    st.diff > 0
                      ? 'bg-[#171E19]/80 border-[#3B664E]'
                      : 'bg-[#141210]/65 border-[#332C24]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold uppercase text-[#9E917A]">
                      {st.label}
                    </span>
                    <span
                      className={`text-[11px] font-black px-1.5 py-0.5 rounded tabular-nums ${
                        st.diff > 0
                          ? 'bg-[#16241B] text-[#84C7A0] border border-[#3B664E]'
                          : st.diff < 0
                          ? 'bg-[#2B1717] text-[#E08B96] border border-[#633232]'
                          : 'bg-[#1C1A17] text-[#8C8270]'
                      }`}
                    >
                      {st.diff > 0
                        ? `+${st.diff.toLocaleString()}`
                        : st.diff === 0
                        ? '0'
                        : st.diff.toLocaleString()}
                    </span>
                  </div>

                  <div className="text-xs text-[#B8AE9A] tabular-nums flex items-center gap-1.5">
                    <span>{st.before.toLocaleString()}</span>
                    <span className="text-[#C8A464] font-bold">to</span>
                    <strong className="text-[#EDE6D6] text-sm sm:text-base">
                      {st.after.toLocaleString()}
                    </strong>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2. SKILL UPGRADES */}
          <div className="bg-[#1C1A17]/35 backdrop-blur-sm p-4 sm:p-5 rounded-xl border border-[#3B332A]/70 flex flex-col gap-3">
            <h3 className="text-sm sm:text-base font-serif font-bold uppercase tracking-wider text-[#E6C78A] border-b border-[#2E2821]/70 pb-2">
              2. Skill Upgrades ({comparison.skillDiffs.length} Changed)
            </h3>

            {comparison.skillDiffs.length === 0 ? (
              <p className="text-xs sm:text-sm text-[#9E917A] bg-[#141210]/50 border border-[#2E2821] rounded-lg p-3.5">
                No changes to Skill effects or cooldowns.
              </p>
            ) : (
              <div className="flex flex-col gap-3.5">
                {comparison.skillDiffs.map((sk) => {
                  const beforeCd = sk.before?.cooldown ?? sk.before?.cd ?? '-';
                  const afterCd = sk.after?.cooldown ?? sk.after?.cd ?? '-';
                  const cdChanged = String(beforeCd) !== String(afterCd);
                  const skillTitle =
                    sk.after?.skill_name ||
                    sk.after?.name ||
                    sk.before?.skill_name ||
                    sk.before?.name ||
                    `Skill ${sk.index}`;

                  return (
                    <div
                      key={sk.index}
                      className="bg-[#141210]/60 border border-[#3B332A] rounded-xl p-3.5 sm:p-4 flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2E2821] pb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-serif font-bold text-sm sm:text-base text-[#E6C78A]">
                            Skill {sk.index}: {skillTitle}
                          </span>
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-[#2D1F36] text-[#FDE047] border border-[#7A548C]">
                            Upgraded
                          </span>
                        </div>
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-md border ${
                            cdChanged
                              ? 'bg-[#1B241E] border-[#3B664E] text-[#84C7A0]'
                              : 'bg-[#0D0C0B]/80 border-[#453C31] text-[#D4BEE6]'
                          }`}
                        >
                          CD: {beforeCd}T to <strong>{afterCd}T</strong>
                        </span>
                      </div>

                      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                        <div className="bg-[#141210]/85 border border-[#2E2821] rounded-xl p-3 flex flex-col gap-2">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#9E917A] border-b border-[#26211B] pb-1">
                            Before Rebirth
                          </div>
                          <SkillEffectsDisplay
                            effects={sk.before?.effects || []}
                            effectDict={effectDict}
                          />
                        </div>

                        <div className="bg-[#1B1622]/85 border border-[#C8A464]/80 rounded-xl p-3 flex flex-col gap-2 shadow-[0_0_15px_rgba(200,164,100,0.12)]">
                          <div className="flex items-center justify-between border-b border-[#433252] pb-1">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#FDE047]">
                              After Rebirth
                            </span>
                            <img src={REBIRTH_ICON_URL} alt="Rebirth" className="w-4 h-4 object-contain" />
                          </div>
                          <SkillEffectsDisplay
                            effects={sk.after?.effects || []}
                            effectDict={effectDict}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3 & 4. ABILITY & PASSIVES */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="bg-[#1C1A17]/35 backdrop-blur-sm border border-[#3B332A]/70 rounded-xl p-4 sm:p-5 flex flex-col gap-3">
              <h3 className="text-sm sm:text-base font-serif font-bold uppercase tracking-wider text-[#E6C78A] border-b border-[#2E2821]/70 pb-2">
                3. Ability & Switch Effect
              </h3>
              {!comparison.abilityChanged ? (
                <p className="text-xs sm:text-sm text-[#9E917A]">No changes.</p>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="bg-[#141210]/85 p-3 rounded-xl border border-[#2E2821] flex flex-col gap-2">
                    <span className="text-[11px] font-bold uppercase text-[#9E917A]">
                      Before Rebirth
                    </span>
                    {comparison.beforeSwitch && (
                      <div className="text-xs text-[#DFD5C0] bg-[#1C1A17] px-2.5 py-1.5 rounded border border-[#332C24]">
                        Switch: {comparison.beforeSwitch}
                      </div>
                    )}
                    {comparison.beforeAbilities.map((ab, i) => (
                      <AbilityItemCard
                        key={i}
                        item={ab}
                        idx={i}
                        effectMap={effectMap}
                        effectDict={effectDict}
                      />
                    ))}
                  </div>

                  <div className="bg-[#1B1622]/85 p-3 rounded-xl border border-[#C8A464]/80 flex flex-col gap-2">
                    <span className="text-[11px] font-bold uppercase text-[#FDE047]">
                      After Rebirth
                    </span>
                    {comparison.afterSwitch && (
                      <div className="text-xs text-[#E6C78A] bg-[#281E30] px-2.5 py-1.5 rounded border border-[#5E4673]">
                        Switch: {comparison.afterSwitch}
                      </div>
                    )}
                    {comparison.afterAbilities.map((ab, i) => (
                      <AbilityItemCard
                        key={i}
                        item={ab}
                        idx={i}
                        effectMap={effectMap}
                        effectDict={effectDict}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-[#1C1A17]/35 backdrop-blur-sm border border-[#3B332A]/70 rounded-xl p-4 sm:p-5 flex flex-col gap-3">
              <h3 className="text-sm sm:text-base font-serif font-bold uppercase tracking-wider text-[#E6C78A] border-b border-[#2E2821]/70 pb-2">
                4. Passives
              </h3>
              {!comparison.passiveChanged ? (
                <p className="text-xs sm:text-sm text-[#9E917A]">No changes.</p>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="bg-[#141210]/85 p-3 rounded-xl border border-[#2E2821] flex flex-col gap-2">
                    <span className="text-[11px] font-bold uppercase text-[#9E917A]">
                      Before Rebirth
                    </span>
                    {comparison.beforePassives.map((p, i) => (
                      <PassiveItemCard key={i} item={p} idx={i} effectMap={effectMap} />
                    ))}
                  </div>

                  <div className="bg-[#1B1622]/85 p-3 rounded-xl border border-[#C8A464]/80 flex flex-col gap-2">
                    <span className="text-[11px] font-bold uppercase text-[#FDE047]">
                      After Rebirth
                    </span>
                    {comparison.afterPassives.map((p, i) => (
                      <PassiveItemCard key={i} item={p} idx={i} effectMap={effectMap} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 5. SPELL CARDS & BULLET LINES UPGRADES */}
          <div className="bg-[#1C1A17]/35 backdrop-blur-sm p-4 sm:p-5 rounded-xl border border-[#3B332A]/70 flex flex-col gap-3">
            <h3 className="text-sm sm:text-base font-serif font-bold uppercase tracking-wider text-[#E6C78A] border-b border-[#2E2821]/70 pb-2">
              5. Spell Cards & Bullet Lines ({visibleSpellDiffs.length} Changed)
            </h3>

            {visibleSpellDiffs.length === 0 ? (
              <p className="text-xs sm:text-sm text-[#9E917A] bg-[#141210]/50 border border-[#2E2821] rounded-lg p-3.5">
                No changes to Spell Card bullet lines or pre/post effects.
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                {visibleSpellDiffs.map((sc) => {
                  const beforeBullets = sc.before?.bullets || sc.before?.bullet_lines || [];
                  const afterBullets = sc.after?.bullets || sc.after?.bullet_lines || [];
                  const hasBulletChanges = sc.changedBulletCount > 0;
                  const showPreEffects =
                    sc.preChanged &&
                    (sc.before?.pre_effects?.length > 0 || sc.after?.pre_effects?.length > 0);
                  const showPostEffects =
                    sc.postChanged &&
                    (sc.before?.post_effects?.length > 0 || sc.after?.post_effects?.length > 0);

                  return (
                    <div
                      key={sc.index}
                      className="bg-[#141210]/60 border border-[#3B332A] rounded-xl p-3.5 sm:p-4 flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2E2821] pb-2">
                        <span className="font-serif font-bold text-sm sm:text-base text-[#E6C78A]">
                          Spell {sc.index}: {sc.title}
                        </span>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {hasBulletChanges && (
                            <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FDE047] text-[#111215]">
                              {sc.changedBulletCount} Bullet Line{sc.changedBulletCount > 1 ? 's' : ''} Upgraded
                            </span>
                          )}
                          {showPreEffects && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#292217] text-[#F2D49B] border border-[#7A6038]">
                              Pre-Effect Changed
                            </span>
                          )}
                          {showPostEffects && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#281E30] text-[#E1CCF2] border border-[#6B4E8A]">
                              Post-Effect Changed
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
                        {/* BEFORE REBIRTH */}
                        <div className="bg-[#141210]/85 border border-[#2E2821] rounded-xl p-3 flex flex-col gap-2.5">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#9E917A] border-b border-[#26211B] pb-1">
                            Before Rebirth
                          </span>

                          {showPreEffects && (
                            <div className="bg-[#1E1A14]/65 p-2.5 rounded-lg border border-[#7A6038]/70">
                              <div className="text-[10px] font-bold uppercase text-[#F2D49B] mb-1.5">
                                Pre-Attack Effects
                              </div>
                              {sc.before?.pre_effects?.length > 0 ? (
                                <SkillEffectsDisplay
                                  effects={sc.before.pre_effects}
                                  effectDict={effectDict}
                                />
                              ) : (
                                <p className="text-xs text-[#9E917A] italic">None</p>
                              )}
                            </div>
                          )}

                          {hasBulletChanges && beforeBullets.length > 0 && (
                            <div className="flex flex-col gap-2">
                              {beforeBullets.map((b, bIdx) => (
                                <BulletLineCard
                                  key={b.id || bIdx}
                                  bullet={b}
                                  bIndex={bIdx}
                                  effectMap={effectMap}
                                  effectDict={effectDict}
                                  compact
                                />
                              ))}
                            </div>
                          )}

                          {showPostEffects && (
                            <div className="bg-[#1B1622]/65 p-2.5 rounded-lg border border-[#6B4E8A]/70">
                              <div className="text-[10px] font-bold uppercase text-[#E1CCF2] mb-1.5">
                                Post-Attack Effects
                              </div>
                              {sc.before?.post_effects?.length > 0 ? (
                                <SkillEffectsDisplay
                                  effects={sc.before.post_effects}
                                  effectDict={effectDict}
                                />
                              ) : (
                                <p className="text-xs text-[#9E917A] italic">None</p>
                              )}
                            </div>
                          )}
                        </div>

                        {/* AFTER REBIRTH */}
                        <div className="bg-[#1B1622]/85 border border-[#C8A464]/80 rounded-xl p-3 flex flex-col gap-2.5">
                          <div className="flex items-center justify-between border-b border-[#433252] pb-1">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#FDE047]">
                              After Rebirth
                            </span>
                            <img src={REBIRTH_ICON_URL} alt="Rebirth" className="w-4 h-4 object-contain" />
                          </div>

                          {showPreEffects && (
                            <div className="p-2.5 rounded-lg border bg-[#292115]/90 border-[#FDE047] ring-1 ring-[#FDE047]/60">
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[10px] font-bold uppercase text-[#F2D49B]">
                                  Pre-Attack Effects
                                </span>
                                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-[#FDE047] text-[#111215]">
                                  Upgraded
                                </span>
                              </div>
                              {sc.after?.pre_effects?.length > 0 ? (
                                <SkillEffectsDisplay
                                  effects={sc.after.pre_effects}
                                  effectDict={effectDict}
                                />
                              ) : (
                                <p className="text-xs text-[#9E917A] italic">None</p>
                              )}
                            </div>
                          )}

                          {hasBulletChanges && afterBullets.length > 0 && (
                            <div className="flex flex-col gap-2.5">
                              {afterBullets.map((b, bIdx) => {
                                const lineDiff = sc.lineHighlights?.find((h) => h.lineIndex === bIdx);
                                return (
                                  <BulletLineCard
                                    key={b.id || bIdx}
                                    bullet={b}
                                    bIndex={bIdx}
                                    effectMap={effectMap}
                                    effectDict={effectDict}
                                    compact
                                    rebirthDiff={lineDiff}
                                  />
                                );
                              })}
                            </div>
                          )}

                          {showPostEffects && (
                            <div className="p-2.5 rounded-lg border bg-[#261B33]/90 border-[#FDE047] ring-1 ring-[#FDE047]/60">
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[10px] font-bold uppercase text-[#E1CCF2]">
                                  Post-Attack Effects
                                </span>
                                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-[#FDE047] text-[#111215]">
                                  Upgraded
                                </span>
                              </div>
                              {sc.after?.post_effects?.length > 0 ? (
                                <SkillEffectsDisplay
                                  effects={sc.after.post_effects}
                                  effectDict={effectDict}
                                />
                              ) : (
                                <p className="text-xs text-[#9E917A] italic">None</p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default memo(RebirthComparisonSection);