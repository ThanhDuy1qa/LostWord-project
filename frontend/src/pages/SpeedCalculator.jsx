import React, { useMemo, useState } from 'react';
import {
  calcNetAgility,
  calcAgiMultiplier,
  calcBaseAgiNeededToGuarantee,
  calcBaseAgiNeededToHaveChance,
  calcEffectiveOutspeed,
  calcFreezeDelayChance,
  parseCardAgiExpression,
} from '../utils/speedCalc';
import { getBarrierIconUrl, toCloudImageUrl } from '../utils/imageUtils';

const AGI_ICON_URL = toCloudImageUrl('/image/effect/AgilityUp.webp');
const FREEZE_ICON_URL = getBarrierIconUrl('Freeze');

const DEFAULT_UNIT_A = {
  baseAgi: 1750,
  cardAgiExpr: '',
  agiRank1: 0,
  agiRank2: 0,
  freezeBarriers: 0,
  specialBuff: '',
};

const DEFAULT_UNIT_B = {
  baseAgi: 2070,
  cardAgiExpr: '',
  agiRank1: 0,
  agiRank2: 0,
  freezeBarriers: 0,
  specialBuff: '',
};

const clampRank = (val) => Math.max(-10, Math.min(10, Math.round(Number(val) || 0)));

function RankSlider({ label, value, onChange }) {
  const mult = Math.max(0.1, 1 + 0.3 * value);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-[#9E917A]">
        <span>{label}</span>
        <span className="tabular-nums">
          <strong
            className={
              value > 0 ? 'text-[#89A88E]' : value < 0 ? 'text-[#C98A8A]' : 'text-[#EDE6D6]'
            }
          >
            {value > 0 ? `+${value}` : value}
          </strong>{' '}
          <span className="text-[#7D7260]">({mult.toFixed(1)}x)</span>
        </span>
      </div>

      <div className="flex items-center gap-2">
        <span className="w-5 text-left text-[10px] font-bold tabular-nums text-[#7D7260]">-10</span>
        <input
          type="range"
          min={-10}
          max={10}
          step={1}
          value={value}
          onChange={(e) => onChange(clampRank(e.target.value))}
          className="h-1.5 flex-1 cursor-pointer appearance-none rounded-lg bg-[#2E2821] accent-[#C8A464]"
        />
        <span className="w-5 text-right text-[10px] font-bold tabular-nums text-[#7D7260]">+10</span>
      </div>
    </div>
  );
}

function UnitPanel({ title, unit, accentClass, onChange }) {
  const cardAgiExpr = unit?.cardAgiExpr ?? '';
  const cardAgi = useMemo(() => parseCardAgiExpression(cardAgiExpr), [cardAgiExpr]);
  const agiRank1 = clampRank(unit?.agiRank1 ?? 0);
  const agiRank2 = clampRank(unit?.agiRank2 ?? 0);
  const freezeBarriers = Number(unit?.freezeBarriers) || 0;

  const netAgi = useMemo(
    () =>
      calcNetAgility({
        baseAgi: unit?.baseAgi ?? 0,
        cardAgi,
        agiRank1,
        agiRank2,
        freezeBarriers,
        specialBuff: unit?.specialBuff ?? '',
      }),
    [unit?.baseAgi, unit?.specialBuff, cardAgi, agiRank1, agiRank2, freezeBarriers]
  );

  const handleFreezeToggle = (level) => {
    const next = freezeBarriers === level ? 0 : level;
    onChange({ ...unit, freezeBarriers: next });
  };

  const totalMult = calcAgiMultiplier({ agiRank1, agiRank2, freezeBarriers });

  return (
    <div className="space-y-3 rounded-xl border border-[#3B332A] bg-[#141210]/70 p-4">
      {/* Header + Net AGI */}
      <div className="flex items-center justify-between border-b border-[#2E2821] pb-2">
        <h2 className={`font-serif text-sm font-bold uppercase tracking-wider ${accentClass}`}>
          {title}
        </h2>
        <div className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums text-[#EDE6D6]">
          <img
            src={AGI_ICON_URL}
            alt="AGI"
            className="h-4 w-4 object-contain"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <span className="text-[#9E917A]">Net AGI:</span>
          <span className={`text-sm ${accentClass}`}>{netAgi.toFixed(1)}</span>
        </div>
      </div>

      {/* Base AGI + Card AGI (ô nhập tự do, không mẫu sẵn) */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase text-[#9E917A]">
          <span className="inline-flex items-center gap-1">
            <img
              src={AGI_ICON_URL}
              alt="AGI"
              className="h-3.5 w-3.5 object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            Base AGI
          </span>
          <input
            type="number"
            inputMode="numeric"
            value={unit?.baseAgi ?? 0}
            onChange={(e) => onChange({ ...unit, baseAgi: Number(e.target.value) || 0 })}
            className="h-9 rounded-lg border border-[#3B332A] bg-[#0D0C0B] px-2.5 py-1.5 text-xs font-bold tabular-nums text-[#EDE6D6] outline-none focus:border-[#C8A464]"
          />
        </label>

        <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase text-[#9E917A]">
          <span className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1">
              <img
                src={AGI_ICON_URL}
                alt="AGI"
                className="h-3.5 w-3.5 object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              Card AGI
            </span>
            <span className="tabular-nums text-[#E6C78A]">= {cardAgi}</span>
          </span>
          <input
            type="text"
            value={cardAgiExpr}
            onChange={(e) => onChange({ ...unit, cardAgiExpr: e.target.value })}
            placeholder="0"
            className="h-9 rounded-lg border border-[#3B332A] bg-[#0D0C0B] px-2.5 py-1.5 text-xs font-bold tabular-nums text-[#E6C78A] placeholder:font-normal placeholder:text-[#574E42] outline-none focus:border-[#C8A464]"
          />
        </label>
      </div>

      {/* AGI Rank I & II Sliders */}
      <div className="space-y-3 rounded-lg border border-[#2E2821] bg-[#0D0C0B]/50 p-3">
        <RankSlider
          label="AGI Rank I"
          value={agiRank1}
          onChange={(val) => onChange({ ...unit, agiRank1: val })}
        />
        <RankSlider
          label="AGI Rank II"
          value={agiRank2}
          onChange={(val) => onChange({ ...unit, agiRank2: val })}
        />
      </div>

      {/* Freeze Barrier (0–5) + Special Buff */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="flex flex-col gap-1 text-[11px] font-semibold uppercase text-[#9E917A]">
          <span className="inline-flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <img
                src={FREEZE_ICON_URL}
                alt="Freeze"
                className="h-4 w-4 object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              Freeze Barriers
            </span>
            <span className="tabular-nums text-[#A2D2FF]">{freezeBarriers}/5</span>
          </span>

          <div className="flex h-9 items-center gap-1 rounded-lg border border-[#3B332A] bg-[#0D0C0B] px-1.5">
            <button
              type="button"
              onClick={() => onChange({ ...unit, freezeBarriers: 0 })}
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold transition ${
                freezeBarriers === 0
                  ? 'bg-[#2E2821] text-[#EDE6D6]'
                  : 'text-[#7D7260] hover:text-[#EDE6D6]'
              }`}
            >
              0
            </button>
            {[1, 2, 3, 4, 5].map((lv) => {
              const isActive = lv <= freezeBarriers;
              return (
                <button
                  key={lv}
                  type="button"
                  onClick={() => handleFreezeToggle(lv)}
                  title={`Freeze ${lv} barrier${lv > 1 ? 's' : ''}`}
                  className={`flex h-7 flex-1 items-center justify-center rounded border transition ${
                    isActive
                      ? 'border-[#5FA8D3] bg-[#13293D]/85'
                      : 'border-transparent opacity-30 hover:opacity-75'
                  }`}
                >
                  <img
                    src={FREEZE_ICON_URL}
                    alt={`Freeze ${lv}`}
                    className="h-5 w-5 object-contain"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase text-[#9E917A]">
          Special Buff (Chưa tính)
          <input
            type="text"
            value={unit?.specialBuff ?? ''}
            onChange={(e) => onChange({ ...unit, specialBuff: e.target.value })}
            placeholder="Coming soon..."
            className="h-9 rounded-lg border border-[#2E2821] bg-[#0D0C0B]/60 px-2.5 py-1.5 text-xs text-[#9E917A] placeholder:text-[#574E42] outline-none"
          />
        </label>
      </div>

      {/* Tóm tắt nhanh */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2E2821] bg-[#0D0C0B]/60 px-3 py-1.5 text-[11px] text-[#9E917A]">
        <span>
          Total Base:{' '}
          <strong className="tabular-nums text-[#EDE6D6]">
            {(Number(unit?.baseAgi) || 0) + cardAgi}
          </strong>
        </span>
        <span>
          Mult:{' '}
          <strong className="tabular-nums text-[#E6C78A]">{totalMult.toFixed(3)}x</strong>
        </span>
        {freezeBarriers > 0 && (
          <span className="inline-flex items-center gap-1 text-[#A2D2FF]">
            <img
              src={FREEZE_ICON_URL}
              alt="Freeze"
              className="h-3.5 w-3.5 object-contain"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            Delay: <strong>{calcFreezeDelayChance(freezeBarriers)}%</strong>
          </span>
        )}
      </div>
    </div>
  );
}

export default function SpeedCalculatorPage() {
  const [unitA, setUnitA] = useState(DEFAULT_UNIT_A);
  const [unitB, setUnitB] = useState(DEFAULT_UNIT_B);

  const netA = useMemo(
    () =>
      calcNetAgility({
        ...unitA,
        cardAgi: parseCardAgiExpression(unitA?.cardAgiExpr ?? ''),
      }),
    [unitA]
  );

  const netB = useMemo(
    () =>
      calcNetAgility({
        ...unitB,
        cardAgi: parseCardAgiExpression(unitB?.cardAgiExpr ?? ''),
      }),
    [unitB]
  );

  const outcome = useMemo(() => {
    const res = calcEffectiveOutspeed(
      netA,
      netB,
      unitA?.freezeBarriers ?? 0,
      unitB?.freezeBarriers ?? 0
    );
    let note = 'RNG range (Net AGI diff < 20%)';
    if (res.status === 'A_GUARANTEED') note = 'AGI check: Unit 1 ≥ 1.2x';
    if (res.status === 'B_GUARANTEED') note = 'AGI check: Unit 2 ≥ 1.2x';
    if (res.status === 'TIE') note = 'AGI check: Exact tie (50 / 50)';
    if (res.delayChanceA > 0 || res.delayChanceB > 0) {
      note += ' · Includes Freeze Delay';
    }
    return {
      ...res,
      chanceA: res.finalChanceA,
      chanceB: res.finalChanceB,
      note,
    };
  }, [netA, netB, unitA?.freezeBarriers, unitB?.freezeBarriers]);

  const multA = useMemo(() => calcAgiMultiplier(unitA), [unitA]);
  const multB = useMemo(() => calcAgiMultiplier(unitB), [unitB]);

  const needA = useMemo(
    () => calcBaseAgiNeededToGuarantee(netA, netB, multA),
    [netA, netB, multA]
  );
  const needB = useMemo(
    () => calcBaseAgiNeededToGuarantee(netB, netA, multB),
    [netB, netA, multB]
  );

  const chanceNeedA = useMemo(
    () => calcBaseAgiNeededToHaveChance(netA, netB, multA),
    [netA, netB, multA]
  );
  const chanceNeedB = useMemo(
    () => calcBaseAgiNeededToHaveChance(netB, netA, multB),
    [netB, netA, multB]
  );

  return (
    <div className="w-full space-y-4 px-3 py-4 text-[#EDE6D6] sm:px-6">
      <div className="flex items-center gap-2.5">
        <img
          src={AGI_ICON_URL}
          alt="AGI"
          className="h-7 w-7 object-contain"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <h1 className="font-serif text-xl font-bold tracking-wide text-[#E6C78A]">
          Speed / Outspeed Calculator
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <UnitPanel
          title="Unit 1"
          unit={unitA}
          accentClass="text-[#E6C78A]"
          onChange={setUnitA}
        />
        <UnitPanel
          title="Unit 2"
          unit={unitB}
          accentClass="text-[#89A88E]"
          onChange={setUnitB}
        />
      </div>

      {/* Kết quả so sánh */}
      <div className="space-y-3 rounded-xl border border-[#6E5836] bg-[#141210]/80 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif text-sm font-bold uppercase tracking-wider text-[#E6C78A]">
            Outspeed Probability
          </h3>
          <span className="text-xs text-[#9E917A]">{outcome.note}</span>
        </div>

        {/* Thanh tỉ lệ */}
        <div className="flex h-9 w-full overflow-hidden rounded-lg border border-[#3B332A] bg-[#0D0C0B] text-xs font-black tabular-nums">
          <div
            style={{ width: `${outcome.chanceA}%` }}
            className="flex items-center justify-start bg-[#2B2216] px-3 text-[#E6C78A] transition-all duration-200"
          >
            {outcome.chanceA >= 12 && `Unit 1: ${outcome.chanceA.toFixed(2)}%`}
          </div>
          <div
            style={{ width: `${outcome.chanceB}%` }}
            className="flex items-center justify-end bg-[#1E2E22] px-3 text-[#89A88E] transition-all duration-200"
          >
            {outcome.chanceB >= 12 && `Unit 2: ${outcome.chanceB.toFixed(2)}%`}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
          {/* Unit 1 */}
          <div className="rounded-lg border border-[#3B332A] bg-[#0D0C0B]/70 px-3 py-2">
            <span className="text-[#9E917A]">Unit 1 outspeeds Unit 2: </span>
            <strong className="tabular-nums text-[#E6C78A]">{outcome.chanceA.toFixed(2)}%</strong>

            {chanceNeedA.netNeeded > 0 && (
              <p className="mt-0.5 text-[11px] text-[#9E917A]">
                Need <strong className="tabular-nums text-[#E6C78A]">+{chanceNeedA.baseNeeded}</strong> Base/Card AGI{' '}
                <span className="opacity-75">(+{chanceNeedA.netNeeded.toFixed(1)} Net AGI)</span> to get &gt;0% chance
              </p>
            )}
            {needA.netNeeded > 0 && (
              <p className="mt-0.5 text-[11px] text-[#9E917A]">
                Need <strong className="tabular-nums text-[#E6C78A]">+{needA.baseNeeded}</strong> Base/Card AGI{' '}
                <span className="opacity-75">(+{needA.netNeeded.toFixed(1)} Net AGI)</span> for 1.2x AGI check
              </p>
            )}
            {outcome.delayChanceA > 0 && (
              <p className="mt-0.5 text-[11px] text-[#A2D2FF]">
                {needA.netNeeded === 0
                  ? `Already ≥ 1.2x AGI · Clear Freeze (${outcome.delayChanceA}% delay) to guarantee 100%`
                  : `Clear Freeze (${outcome.delayChanceA}% delay) to guarantee 100%`}
              </p>
            )}
          </div>

          {/* Unit 2 */}
          <div className="rounded-lg border border-[#3B332A] bg-[#0D0C0B]/70 px-3 py-2">
            <span className="text-[#9E917A]">Unit 2 outspeeds Unit 1: </span>
            <strong className="tabular-nums text-[#89A88E]">{outcome.chanceB.toFixed(2)}%</strong>

            {chanceNeedB.netNeeded > 0 && (
              <p className="mt-0.5 text-[11px] text-[#9E917A]">
                Need <strong className="tabular-nums text-[#89A88E]">+{chanceNeedB.baseNeeded}</strong> Base/Card AGI{' '}
                <span className="opacity-75">(+{chanceNeedB.netNeeded.toFixed(1)} Net AGI)</span> to get &gt;0% chance
              </p>
            )}
            {needB.netNeeded > 0 && (
              <p className="mt-0.5 text-[11px] text-[#9E917A]">
                Need <strong className="tabular-nums text-[#89A88E]">+{needB.baseNeeded}</strong> Base/Card AGI{' '}
                <span className="opacity-75">(+{needB.netNeeded.toFixed(1)} Net AGI)</span> for 1.2x AGI check
              </p>
            )}
            {outcome.delayChanceB > 0 && (
              <p className="mt-0.5 text-[11px] text-[#A2D2FF]">
                {needB.netNeeded === 0
                  ? `Already ≥ 1.2x AGI · Clear Freeze (${outcome.delayChanceB}% delay) to guarantee 100%`
                  : `Clear Freeze (${outcome.delayChanceB}% delay) to guarantee 100%`}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}