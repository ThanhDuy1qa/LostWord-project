import React, { useEffect, useMemo, useState } from 'react';
import {
  fetchFriendsListForCalc,
  fetchFriendForDamageCalc,
  fetchDefaultStoryCard,
  fetchAllStoryCardsForCalc,
  postEvaluateDamage,
} from '../services/damageCalcApi';
import { getBulletIconUrl } from '../utils/imageUtils';
import FriendSelectInput from '../components/FriendSelectInput';
import FriendCard from '../components/FriendCard';
import StoryCardItem from '../components/StoryCardItem';
import StoryCardSelectInput from '../components/storycard/StoryCardSelectInput';
import BuffSelectorPanel from '../components/calculator/BuffSelectorPanel';
import EnemyStatsPanel from '../components/calculator/EnemyStatsPanel';

const EMPTY_ALLY_BUFFS = {
  yangAtk: 0,
  yangAtkII: 0,
  yinAtk: 0,
  yinAtkII: 0,
  yangDef: 0,
  yangDefII: 0,
  yinDef: 0,
  yinDefII: 0,
  agi: 0,
  agiII: 0,
  critAtk: 0,
  critAtkII: 0,
  acc: 0,
  accII: 0,
};

const EMPTY_ENEMY_DEBUFFS = {
  enemyYangDefDown: 0,
  enemyYangDefDownII: 0,
  enemyYinDefDown: 0,
  enemyYinDefDownII: 0,
  critDefDown: 0,
  critDefDownII: 0,
};

export default function DamageCalculatorPage({ friendList: propFriendList = [] }) {
  const [friendList, setFriendList] = useState(Array.isArray(propFriendList) ? propFriendList : []);
  const [selectedFriendId, setSelectedFriendId] = useState('');
  const [friendData, setFriendData] = useState(null);
  const [customStats, setCustomStats] = useState({
    yang_atk: 0,
    yin_atk: 0,
    yang_def: 0,
    yin_def: 0,
    agility: 0,
  });

  const [selectedSpellId, setSelectedSpellId] = useState('');
  const [storyCardOptions, setStoryCardOptions] = useState([]);

  const [allStoryCards, setAllStoryCards] = useState([]);
  const [selectedStoryCardId, setSelectedStoryCardId] = useState('');
  const [selectedLuckOption, setSelectedLuckOption] = useState('');

  const [allyBuffs, setAllyBuffs] = useState(EMPTY_ALLY_BUFFS);
  const [enemyDebuffs, setEnemyDebuffs] = useState(EMPTY_ENEMY_DEBUFFS);
  const [enemyStats, setEnemyStats] = useState({ yang_def: 0, yin_def: 0, ele_mult_override: 1 });
  const [maxBoost, setMaxBoost] = useState(3);

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  // Load all Story Cards for free search & selection
  useEffect(() => {
    fetchAllStoryCardsForCalc()
      .then((data) => setAllStoryCards(Array.isArray(data) ? data : []))
      .catch(console.error);
  }, []);

  // Load Friends list
  useEffect(() => {
    if (Array.isArray(propFriendList) && propFriendList.length > 0) {
      setFriendList(propFriendList);
      return;
    }
    fetchFriendsListForCalc()
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.friends || data?.data || [];
        setFriendList(list);
      })
      .catch(console.error);
  }, [propFriendList]);

  // Select Friend -> load base stats & Spell Cards
  useEffect(() => {
    if (!selectedFriendId) {
      setFriendData(null);
      setSelectedSpellId('');
      return;
    }
    fetchFriendForDamageCalc(selectedFriendId)
      .then((data) => {
        setFriendData(data);
        setCustomStats({
          yang_atk: data.stats?.yang_atk ?? 0,
          yin_atk: data.stats?.yin_atk ?? 0,
          yang_def: data.stats?.yang_def ?? 0,
          yin_def: data.stats?.yin_def ?? 0,
          agility: data.stats?.agility ?? 0,
        });
        const firstSpell = data.spellcards?.[0];
        setSelectedSpellId(firstSpell ? String(firstSpell.spellcard_id) : '');
      })
      .catch(console.error);
  }, [selectedFriendId]);

  // Select Spell Card -> fetch recommended & default highest Raw DMG card
  useEffect(() => {
    if (!selectedSpellId) {
      setStoryCardOptions([]);
      setSelectedStoryCardId('');
      setSelectedLuckOption('');
      return;
    }
    fetchDefaultStoryCard(selectedSpellId)
      .then((res) => {
        const options =
          res.storycard_options || (res.default_storycard ? [res.default_storycard] : []);
        setStoryCardOptions(options);
        if (res.default_storycard) {
          setSelectedStoryCardId(String(res.default_storycard.storycard_id));
          setSelectedLuckOption(
            res.default_storycard.luck_option_pair?.option_index !== undefined
              ? String(res.default_storycard.luck_option_pair.option_index)
              : ''
          );
        }
      })
      .catch(console.error);
  }, [selectedSpellId]);

  // Auto-evaluate damage
  useEffect(() => {
    if (!selectedFriendId || !selectedSpellId) return;

    const timer = setTimeout(() => {
      setLoading(true);
      postEvaluateDamage({
        friend_id: Number(selectedFriendId),
        spellcard_id: Number(selectedSpellId),
        storycard_id: selectedStoryCardId ? Number(selectedStoryCardId) : null,
        luck_option_index: selectedLuckOption !== '' ? Number(selectedLuckOption) : null,
        custom_stats: customStats,
        external_buffs: { ...allyBuffs, ...enemyDebuffs },
        enemy_stats: enemyStats,
        mode: 'ZERO_BUFF',
        max_boost: maxBoost,
      })
        .then(setResult)
        .catch(console.error)
        .finally(() => setLoading(false));
    }, 150);

    return () => clearTimeout(timer);
  }, [
    selectedFriendId,
    selectedSpellId,
    selectedStoryCardId,
    selectedLuckOption,
    customStats,
    allyBuffs,
    enemyDebuffs,
    enemyStats,
    maxBoost,
  ]);

  const recommendedMap = useMemo(() => {
    const map = new Map();
    storyCardOptions.forEach((opt) => {
      map.set(String(opt.storycard_id), opt);
    });
    return map;
  }, [storyCardOptions]);

  const activeStoryCard =
    allStoryCards.find((c) => String(c.storycard_id) === String(selectedStoryCardId)) || null;

  const recommendedCardMeta = recommendedMap.get(String(selectedStoryCardId)) || null;

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 text-[#EDE6D6]">
      <h1 className="font-serif text-xl font-bold tracking-wide text-[#E6C78A]">
        Damage Calculator
      </h1>

      {/* 2-COLUMN LAYOUT: ALLY | ENEMY */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN: ALLY */}
        <div className="space-y-4 rounded-xl border border-[#3B332A] bg-[#141210]/70 p-4 lg:col-span-7">
          <h2 className="border-b border-[#2E2821] pb-2 font-serif text-sm font-bold uppercase tracking-wider text-[#E6C78A]">
            Ally
          </h2>

          {/* Friend, Spell Card & Boost */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="flex flex-col gap-1 text-xs font-semibold text-[#9E917A] sm:col-span-5">
              <span>Friend</span>
              <FriendSelectInput
                value={selectedFriendId}
                valueKey="id"
                friendList={friendList}
                placeholder="Search friend..."
                accentColor="gold"
                onSelect={(id) => setSelectedFriendId(id ? String(id) : '')}
                onClear={() => setSelectedFriendId('')}
              />
            </div>

            <label className="flex flex-col gap-1 text-xs font-semibold text-[#9E917A] sm:col-span-4">
              Spell Card
              <select
                value={selectedSpellId}
                onChange={(e) => setSelectedSpellId(e.target.value)}
                disabled={!friendData}
                className="h-8 rounded border border-[#6E5836] bg-[#0D0C0B] px-2 text-xs text-[#EDE6D6] disabled:opacity-50"
              >
                <option value="">-- Select Spell Card --</option>
                {(friendData?.spellcards || []).map((sc) => (
                  <option key={sc.spellcard_id} value={sc.spellcard_id}>
                    #{sc.card_index} · {sc.card_title} · {sc.target_type}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col gap-1 text-xs font-semibold text-[#9E917A] sm:col-span-3">
              <span>Boost</span>
              <div className="grid h-8 grid-cols-4 gap-1">
                {[0, 1, 2, 3].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setMaxBoost(p)}
                    className={`rounded border text-xs font-bold transition ${
                      maxBoost === p
                        ? 'border-[#C8A464] bg-[#2B2216] text-[#E6C78A]'
                        : 'border-[#3B332A] bg-[#0D0C0B] text-[#9E917A] hover:text-[#EDE6D6]'
                    }`}
                  >
                    {p}P
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* FriendCard Preview & Base Stats */}
          {friendData && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="w-36 shrink-0">
                <FriendCard friend={friendData} eager />
              </div>
              <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-3">
                {['yang_atk', 'yin_atk', 'yang_def', 'yin_def', 'agility'].map((key) => (
                  <label
                    key={key}
                    className="flex flex-col gap-1 text-[11px] font-semibold uppercase text-[#9E917A]"
                  >
                    {key.replace('_', ' ')}
                    <input
                      type="number"
                      value={customStats[key]}
                      onChange={(e) =>
                        setCustomStats({ ...customStats, [key]: Number(e.target.value) || 0 })
                      }
                      className="rounded-lg border border-[#3B332A] bg-[#0D0C0B] px-2 py-1.5 text-xs font-bold tabular-nums text-[#EDE6D6]"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Story Card Search & Preview */}
          <div className="space-y-2.5 rounded-lg border border-[#2E2821] bg-[#0D0C0B]/60 p-3">
            <div className="flex flex-col gap-1 text-xs font-semibold text-[#9E917A]">
              <span>Story Card</span>
              <StoryCardSelectInput
                value={selectedStoryCardId}
                storyCardList={allStoryCards}
                recommendedMap={recommendedMap}
                disabled={!selectedSpellId}
                onSelect={(id) => {
                  setSelectedStoryCardId(id);
                  setSelectedLuckOption('');
                }}
                onClear={() => {
                  setSelectedStoryCardId('');
                  setSelectedLuckOption('');
                }}
              />
            </div>

            {activeStoryCard?.luck_options?.length > 0 && (
              <select
                value={selectedLuckOption}
                onChange={(e) => setSelectedLuckOption(e.target.value)}
                className="w-full rounded border border-[#6E5836] bg-[#0D0C0B] px-2 py-1.5 text-xs text-[#E6C78A]"
              >
                <option value="">-- Select Luck Option --</option>
                {activeStoryCard.luck_options.map((opt) => (
                  <option key={opt.option_index} value={opt.option_index}>
                    Luck Option {opt.option_index}
                  </option>
                ))}
              </select>
            )}

            {activeStoryCard && (
              <div className="space-y-2">
                <StoryCardItem card={activeStoryCard} viewMode="detailed" eager />
                {recommendedCardMeta && (
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded border border-[#3E5242] bg-[#181B18] px-2 py-0.5 font-semibold text-[#89A88E]">
                      +{recommendedCardMeta.gain_percent}% Raw DMG
                    </span>
                    {(recommendedCardMeta.active_effects || []).map((tag, i) => (
                      <span
                        key={i}
                        className="rounded border border-[#6E5836] bg-[#2B2216] px-2 py-0.5 text-[#E6C78A]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <BuffSelectorPanel
            buffs={allyBuffs}
            onChange={setAllyBuffs}
            onReset={() => setAllyBuffs(EMPTY_ALLY_BUFFS)}
          />
        </div>

        {/* RIGHT COLUMN: ENEMY */}
        <div className="lg:col-span-5">
          <EnemyStatsPanel
            enemyStats={enemyStats}
            buffs={enemyDebuffs}
            onEnemyChange={setEnemyStats}
            onBuffChange={setEnemyDebuffs}
            onResetEnemyDebuffs={() => setEnemyDebuffs(EMPTY_ENEMY_DEBUFFS)}
          />
        </div>
      </div>

      {/* DAMAGE RESULT */}
      <div className="rounded-xl border border-[#6E5836] bg-[#141210]/80 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-serif text-sm font-bold uppercase tracking-wider text-[#E6C78A]">
            Total Damage
          </h3>
          <span className="text-2xl font-bold tabular-nums text-[#EDE6D6]">
            {loading ? 'Calculating...' : result ? result.total_damage.toLocaleString() : '—'}
          </span>
        </div>

        {result?.line_breakdown?.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#2E2821] text-[#9E917A]">
                <tr>
                  <th className="py-2">Line</th>
                  <th>P</th>
                  <th>Element</th>
                  <th>Bullet Type</th>
                  <th>Type</th> {/* <-- Thêm cột này */}
                  <th>PWR × Hit</th>
                  <th className="text-right">Score</th>
                  <th className="text-right">Share</th>
                </tr>
              </thead>
              <tbody>
                {result.line_breakdown.map((line) => (
                  <tr key={line.line_index} className="border-b border-[#26211B]">
                    <td className="py-2">#{line.line_index}</td>
                    <td>{line.boost_cost}P</td>
                    <td>{line.element}</td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <img
                          src={getBulletIconUrl(line.bullet_type)}
                          alt={line.bullet_type}
                          className="h-5 w-5 object-contain"
                        />
                        <span>{line.bullet_type}</span>
                      </div>
                    </td>
                    <td className="text-xs">
  {line.damage_type}
  {line.is_specular ? ' (SPEC)' : ''}
</td>
                    <td className="tabular-nums">
                      {line.pwr} × {line.bullet_count}
                    </td>
                    <td className="text-right tabular-nums">
                      {Math.round(line.raw_score).toLocaleString()}
                    </td>
                    <td className="text-right font-semibold tabular-nums text-[#E6C78A]">
                      {line.share_percent}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}