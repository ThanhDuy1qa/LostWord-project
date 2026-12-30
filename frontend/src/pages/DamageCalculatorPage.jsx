import React, { useEffect, useMemo, useState } from 'react';
import {
  fetchFriendsListForCalc,
  fetchFriendForDamageCalc,
  fetchDefaultStoryCard,
  fetchAllStoryCardsForCalc,
  postEvaluateDamage,
} from '../services/damageCalcApi';
import FriendSelectInput from '../components/FriendSelectInput';
import FriendCard from '../components/FriendCard';
import StoryCardItem from '../components/StoryCardItem';
import StoryCardSelectInput from '../components/storycard/StoryCardSelectInput';
import BuffSelectorPanel from '../components/calculator/BuffSelectorPanel';
import EnemyStatsPanel from '../components/calculator/EnemyStatsPanel';
import BulletLineCard from '../frienddetail/BulletLineCard';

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
  const [enemyStats, setEnemyStats] = useState({
    yang_def: 6000,
    yin_def: 6000,
    ele_mult_override: 1,
    ele_mults: {
      Fire: 1,
      Water: 1,
      Wood: 1,
      Metal: 1,
      Earth: 1,
      Sun: 1,
      Moon: 1,
      Star: 1,
    },
  });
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
        enemy_stats: {
          ...enemyStats,
          yang_def: Math.max(1, Number(enemyStats.yang_def) || 1),
          yin_def: Math.max(1, Number(enemyStats.yin_def) || 1),
        },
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

  const activeSpell = useMemo(() => {
    return (
      (friendData?.spellcards || []).find(
        (sc) => String(sc.spellcard_id) === String(selectedSpellId)
      ) || null
    );
  }, [friendData, selectedSpellId]);

  // Ghép bullet_lines gốc (có đầy đủ properties/killers/scale) với kết quả tính damage
  const mergedLines = useMemo(() => {
    if (!result?.line_breakdown?.length) return [];
    const origByIndex = new Map(
      (activeSpell?.bullet_lines || []).map((bl) => [Number(bl.line_index), bl])
    );

    return result.line_breakdown.map((line) => {
      const orig = origByIndex.get(Number(line.line_index)) || {};
      return {
        bullet: {
          ...orig,
          ...line,
          // Đảm bảo luôn giữ properties & killers gốc nếu backend breakdown không trả về
          properties:
            Array.isArray(orig.properties) && orig.properties.length > 0
              ? orig.properties
              : line.properties || [],
          killers:
            Array.isArray(orig.killers) && orig.killers.length > 0
              ? orig.killers
              : line.killers || [],
        },
        lineShareObj: {
          share_percent: line.share_percent,
          raw_score: line.raw_score,
        },
      };
    });
  }, [result, activeSpell]);

  return (
    <div className="w-full space-y-4 px-3 py-4 sm:px-6 text-[#EDE6D6]">
      <h1 className="font-serif text-xl font-bold tracking-wide text-[#E6C78A]">
        Damage Calculator
      </h1>

      {/* 2-COLUMN FULL-WIDTH LAYOUT: ALLY | ENEMY */}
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
          {/* FriendCard Preview & Base Stats */}
          {friendData && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="w-36 shrink-0">
                <FriendCard friend={friendData} eager />
              </div>

              <div className="flex flex-1 flex-col gap-2">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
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

                {/* Hiển thị Ability liên quan đến sát thương */}
                {(() => {
                  const abMods = result?.ability_mods || friendData.ability_mods || {
                    effDmg: 0,
                    resDmg: 0,
                  };
                  if (abMods.effDmg === 0 && abMods.resDmg === 0) return null;

                  return (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#9E917A]">
                        Ability:
                      </span>
                      {abMods.effDmg !== 0 && (
                        <span className="rounded border border-[#4E6E54] bg-[#1E2E22] px-2 py-0.5 font-semibold text-[#89A88E]">
                          DMG to Effective {abMods.effDmg > 0 ? '+' : ''}
                          {abMods.effDmg}%
                        </span>
                      )}
                      {abMods.resDmg !== 0 && (
                        <span className="rounded border border-[#6E5836] bg-[#2B2216] px-2 py-0.5 font-semibold text-[#E6C78A]">
                          DMG to Resisted {abMods.resDmg > 0 ? '+' : ''}
                          {abMods.resDmg}%
                        </span>
                      )}
                    </div>
                  );
                })()}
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

      {/* DAMAGE RESULT DÙNG CHUNG BulletLineCard */}
      <div className="rounded-xl border border-[#6E5836] bg-[#141210]/80 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-sm font-bold uppercase tracking-wider text-[#E6C78A]">
              Total Damage
            </h3>
            {activeSpell && (
              <p className="text-[11px] text-[#9E917A]">
                #{activeSpell.card_index} · {activeSpell.card_title} ({activeSpell.target_type})
              </p>
            )}
          </div>
          <span className="text-2xl font-bold tabular-nums text-[#EDE6D6]">
            {loading ? 'Calculating...' : result ? result.total_damage.toLocaleString() : '—'}
          </span>
        </div>

        {mergedLines.length > 0 && (
          <div className="space-y-2">
            {mergedLines.map(({ bullet, lineShareObj }) => (
              <div
                key={bullet.line_index}
                className="flex flex-col gap-2 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <BulletLineCard
                    bullet={bullet}
                    lineShareObj={lineShareObj}
                    modeBadgeLabel="Damage Calc"
                  />
                </div>

                {/* Cột Score & Scale nổi bật bên phải */}
                <div className="flex shrink-0 flex-row items-center justify-between gap-2 rounded-lg border border-[#3B332A] bg-[#0D0C0B]/85 px-3 py-1.5 sm:w-36 sm:flex-col sm:items-end sm:justify-center sm:gap-0.5">
                  <span className="text-sm font-black tabular-nums text-[#EDE6D6]">
                    {Math.round(lineShareObj.raw_score).toLocaleString()}
                  </span>
                  
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

