import React, { useEffect, useState } from 'react';
import {
  fetchFriendForDamageCalc,
  fetchDefaultStoryCard,
  postEvaluateDamage,
} from '../services/damageCalcApi';
import BuffSelectorPanel from '../components/calculator/BuffSelectorPanel';
import EnemyStatsPanel from '../components/calculator/EnemyStatsPanel';

const EMPTY_BUFFS = {
  yangAtk: 0,
  yinAtk: 0,
  yangDef: 0,
  yinDef: 0,
  agi: 0,
  critAtk: 0,
  acc: 0,
  enemyYangDefDown: 0,
  enemyYinDefDown: 0,
  critDefDown: 0,
};

export default function DamageCalculatorPage({ friendList = [] }) {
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
  const [defaultCard, setDefaultCard] = useState(null);

  const [buffs, setBuffs] = useState(EMPTY_BUFFS);
  const [enemyStats, setEnemyStats] = useState({ yang_def: 0, yin_def: 0 });
  const [mode, setMode] = useState('ZERO_BUFF');
  const [maxBoost, setMaxBoost] = useState(3);

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const safeFriendList = Array.isArray(friendList)
  ? friendList
  : Array.isArray(friendList?.data)
  ? friendList.data
  : Array.isArray(friendList?.friends)
  ? friendList.friends
  : [];

  // 1. Chọn nhân vật -> tải stat gốc & danh sách Spell Card
  useEffect(() => {
    if (!selectedFriendId) return;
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

  // 2. Chọn Spell Card -> lấy mặc định Story Card Raw Damage cao nhất
  useEffect(() => {
    if (!selectedSpellId) {
      setDefaultCard(null);
      return;
    }
    fetchDefaultStoryCard(selectedSpellId)
      .then((res) => setDefaultCard(res.default_storycard || null))
      .catch(console.error);
  }, [selectedSpellId]);

  // 3. Tự động gọi API tính sát thương (debounce 200ms khi kéo slider)
  useEffect(() => {
    if (!selectedFriendId || !selectedSpellId) return;

    const timer = setTimeout(() => {
      setLoading(true);
      postEvaluateDamage({
        friend_id: Number(selectedFriendId),
        spellcard_id: Number(selectedSpellId),
        storycard_id: defaultCard?.storycard_id || null,
        luck_option_index: defaultCard?.luck_option_pair?.option_index ?? null,
        custom_stats: customStats,
        external_buffs: buffs,
        enemy_stats: enemyStats,
        mode,
        max_boost: maxBoost,
      })
        .then(setResult)
        .catch(console.error)
        .finally(() => setLoading(false));
    }, 200);

    return () => clearTimeout(timer);
  }, [selectedFriendId, selectedSpellId, defaultCard, customStats, buffs, enemyStats, mode, maxBoost]);

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4 text-white">
      <h1 className="text-xl font-bold text-amber-300">Damage Calculator</h1>

      {/* Chọn nhân vật & Spell Card */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-white/10 bg-black/40 p-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs text-gray-300">
          Nhân vật
          <select
            value={selectedFriendId}
            onChange={(e) => setSelectedFriendId(e.target.value)}
            className="rounded border border-white/15 bg-black/60 px-2 py-1.5 text-white"
          >
            <option value="">-- Chọn nhân vật --</option>
            {safeFriendList.map((f) => (
  <option key={f.friend_id} value={f.friend_id}>
    [{f.universe}] {f.name}
  </option>
))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs text-gray-300">
          Spell Card
          <select
            value={selectedSpellId}
            onChange={(e) => setSelectedSpellId(e.target.value)}
            disabled={!friendData}
            className="rounded border border-white/15 bg-black/60 px-2 py-1.5 text-white disabled:opacity-50"
          >
            <option value="">-- Chọn Spell Card --</option>
            {(friendData?.spellcards || []).map((sc) => (
              <option key={sc.spellcard_id} value={sc.spellcard_id}>
                #{sc.card_index} - {sc.card_title} ({sc.target_type})
              </option>
            ))}
          </select>
        </label>

        {defaultCard && (
          <div className="col-span-full text-xs text-emerald-300">
            Story Card mặc định (Raw DMG cao nhất): <strong>{defaultCard.name}</strong> (+{defaultCard.gain_percent}%)
          </div>
        )}
      </div>

      {/* Stat nhân vật (tự điền, cho phép sửa tay) */}
      <div className="grid grid-cols-2 gap-3 rounded-lg border border-white/10 bg-black/40 p-4 sm:grid-cols-5">
        {['yang_atk', 'yin_atk', 'yang_def', 'yin_def', 'agility'].map((key) => (
          <label key={key} className="flex flex-col gap-1 text-xs uppercase text-gray-300">
            {key.replace('_', ' ')}
            <input
              type="number"
              value={customStats[key]}
              onChange={(e) => setCustomStats({ ...customStats, [key]: Number(e.target.value) || 0 })}
              className="rounded border border-white/15 bg-black/60 px-2 py-1 text-white"
            />
          </label>
        ))}
      </div>

      <BuffSelectorPanel buffs={buffs} onChange={setBuffs} onReset={() => setBuffs(EMPTY_BUFFS)} />
      <EnemyStatsPanel
        enemyStats={enemyStats}
        mode={mode}
        maxBoost={maxBoost}
        onEnemyChange={setEnemyStats}
        onModeChange={setMode}
        onMaxBoostChange={setMaxBoost}
      />

      {/* Kết quả */}
      <div className="rounded-lg border border-amber-500/30 bg-black/50 p-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-amber-300">Kết quả sát thương</h3>
          <span className="text-lg font-bold text-white">
            {loading ? 'Đang tính...' : result ? result.total_damage.toLocaleString() : '—'}
          </span>
        </div>

        {result?.line_breakdown?.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-gray-400">
                <tr>
                  <th className="py-1.5">Line</th>
                  <th>P</th>
                  <th>Element</th>
                  <th>Type</th>
                  <th>PWR × Hit</th>
                  <th className="text-right">Score</th>
                  <th className="text-right">Đóng góp</th>
                </tr>
              </thead>
              <tbody>
                {result.line_breakdown.map((line) => (
                  <tr key={line.line_index} className="border-b border-white/5">
                    <td className="py-1.5">#{line.line_index}</td>
                    <td>{line.boost_cost}P</td>
                    <td>{line.element}</td>
                    <td>{line.bullet_type}</td>
                    <td>
                      {line.pwr} × {line.bullet_count}
                    </td>
                    <td className="text-right">{Math.round(line.raw_score).toLocaleString()}</td>
                    <td className="text-right text-amber-300">{line.share_percent}%</td>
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