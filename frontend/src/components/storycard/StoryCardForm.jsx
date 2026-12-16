import React, { useMemo } from 'react';
import { findFriendByKey } from '../../utils/friendParsers';
import { getStoryCardImageUrl } from '../../utils/imageUtils';
import StoryCardEffectRow from './StoryCardEffectRow';

const StoryCardForm = ({
  mode = 'add',
  formData,
  message,
  originalImageUrl = '',
  friendList = [],
  effectDict = [],
  // Autocomplete tên thẻ
  suggestions = [],
  showSuggestions = false,
  setShowSuggestions,
  handleNameChange,
  selectSuggestion,
  // Điều hướng & tùy chọn lưu (mode === 'edit')
  currentIndex = -1,
  allCardsList = [],
  handleNavigate,
  saveAction = 'stay',
  setSaveAction,
  // Stats & Effects
  isRandomStat,
  setIsRandomStat,
  stat1,
  setStat1,
  stat2,
  setStat2,
  baseEffects = [],
  addBaseEffect,
  removeBaseEffect,
  handleBaseChange,
  luckGroups = [],
  addLuckGroup,
  removeLuckGroup,
  handleLuckChange,
  handleChange,
  handleSubmit,
  onCancel,
}) => {
  const isEdit = mode === 'edit';
  const accentFocusClass = isEdit ? 'focus:border-[#419ec0]' : 'focus:border-[#e1c16e]';

  const handleFocus = (e) => e.target.select();

  const activeLockedChar = useMemo(() => {
    const baseFound = baseEffects.find(
      (e) => e.character_lock !== null && e.character_lock !== undefined && String(e.character_lock).trim() !== ''
    )?.character_lock;
    if (baseFound !== undefined) return String(baseFound);

    const luckFound = luckGroups
      .flatMap((g) => g)
      .find(
        (e) => e.character_lock !== null && e.character_lock !== undefined && String(e.character_lock).trim() !== ''
      )?.character_lock;
    return luckFound !== undefined ? String(luckFound) : '';
  }, [baseEffects, luckGroups]);

  const lockedFriendMeta = useMemo(() => {
    return findFriendByKey(friendList, activeLockedChar);
  }, [friendList, activeLockedChar]);

  const hasAnyCharLock = useMemo(() => {
    return (
      Boolean(activeLockedChar) ||
      baseEffects.some((e) => e.role_lock === 'CHAR') ||
      luckGroups.some((g) => g.some((e) => e.role_lock === 'CHAR'))
    );
  }, [activeLockedChar, baseEffects, luckGroups]);

  const handleStatFocus = (e) => {
    e.target.select();
  };

  const handleStatNumberChange = (stat, setStat, key, rawVal) => {
    // Cho phép xóa trắng ô để gõ lại từ đầu mà không tự nhảy về 0
    if (rawVal === '') {
      setStat({ ...stat, [key]: '' });
      return;
    }
    // Tự động cắt bỏ số 0 đứng đầu (vd: "0150" -> "150", giữ nguyên "0" hoặc số âm "-50")
    const cleaned = rawVal.replace(/^(-?)0+(?=\d)/, '$1');
    const num = parseInt(cleaned, 10);
    setStat({ ...stat, [key]: Number.isNaN(num) ? 0 : num });
  };

  const handleStatBlur = (stat, setStat, key) => {
    // Nếu người dùng rời khỏi ô mà vẫn để trống thì trả về 0
    if (stat[key] === '' || stat[key] === null || stat[key] === undefined) {
      setStat({ ...stat, [key]: 0 });
    }
  };

  const previewUrl = isEdit
    ? formData.image_url || originalImageUrl
    : formData.image_url;

  return (
    <div className="min-h-screen bg-[#0f0f12] text-white p-8 flex justify-center items-start">
      <div className="bg-[#1a1a20] p-8 rounded-xl border border-gray-700 w-full max-w-7xl shadow-2xl flex flex-col gap-6">
        <div className="relative flex flex-col md:block items-center">
          <h2 className="text-3xl font-bold text-[#e1c16e] mb-2 text-center font-serif">
            {isEdit ? '❖ Chỉnh Sửa Story Card ❖' : '❖ Thêm Story Card Mới ❖'}
          </h2>
          {message && <div className="text-center font-bold text-yellow-400 mt-2">{message}</div>}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-8">
          <div className="flex flex-col md:flex-row gap-8">
            {/* CỘT TRÁI */}
            <div className="w-full md:w-1/3 flex flex-col items-center">
              <div className="w-full aspect-[4/3] bg-black rounded-xl overflow-hidden border-2 border-gray-600 shadow-lg relative">
                <img
                  src={getStoryCardImageUrl(previewUrl)}
                  alt="Preview"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.target.onerror = null;
                    const fallbackLabel = isEdit ? '⚠ Không tìm thấy ảnh' : '⚠ Xem trước ảnh';
                    e.target.src = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='300' viewBox='0 0 400 300'%3E%3Crect width='400' height='300' fill='%23151518'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23e1c16e' font-size='18' font-family='sans-serif'%3E${encodeURIComponent(fallbackLabel)}%3C/text%3E%3C/svg%3E`;
                  }}
                />
                <div className="absolute bottom-0 left-0 w-full bg-black/70 text-center text-xs py-2 px-1 font-mono text-gray-300 break-all">
                  {previewUrl}
                </div>
              </div>

              <p className="mt-4 text-center text-yellow-500 font-bold text-xl">
                {'★'.repeat(formData.rarity)}
              </p>

              {/* Hiển thị badge nhân vật đang bị Character Lock (nếu có) */}
              {activeLockedChar && (
                <div className="mt-3 w-full bg-[#121216] border border-amber-600/70 rounded-lg p-2.5 flex items-center gap-3">
                  {lockedFriendMeta?.avatarUrl && (
                    <img
                      src={lockedFriendMeta.avatarUrl}
                      alt={lockedFriendMeta.name}
                      className="w-10 h-10 object-cover rounded border border-amber-500/60 shrink-0 bg-black/40"
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] uppercase tracking-wider text-amber-400 font-bold">
                      🔒 Character Lock
                    </div>
                    <div className="text-xs font-bold text-white truncate">
                      {lockedFriendMeta?.name || activeLockedChar}
                    </div>
                    {lockedFriendMeta?.universe && (
                      <div className="text-[11px] text-gray-400 truncate">
                        Vũ trụ: {lockedFriendMeta.universe}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {isEdit && handleNavigate && (
                <div className="flex w-full justify-between mt-6 gap-2">
                  <button
                    onClick={() => handleNavigate('prev')}
                    disabled={currentIndex <= 0}
                    type="button"
                    className="px-3 py-2 bg-gray-800 hover:bg-[#419ec0] disabled:opacity-50 disabled:cursor-not-allowed rounded text-sm transition-colors flex-1 font-bold"
                  >
                    ⬅ Trước
                  </button>
                  <button
                    onClick={() => handleNavigate('next')}
                    disabled={currentIndex === -1 || currentIndex >= allCardsList.length - 1}
                    type="button"
                    className="px-3 py-2 bg-gray-800 hover:bg-[#419ec0] disabled:opacity-50 disabled:cursor-not-allowed rounded text-sm transition-colors flex-1 font-bold"
                  >
                    Sau ➡
                  </button>
                </div>
              )}
            </div>

            {/* CỘT PHẢI */}
            <div className="w-full md:w-2/3 flex flex-col gap-4">
              <div className="relative">
                <label className="block text-gray-400 mb-1 text-sm">Tên Thẻ (Name)</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={(e) =>
                    handleNameChange ? handleNameChange(e.target.value) : handleChange(e)
                  }
                  onFocus={() => {
                    if (handleNameChange && formData.name.trim()) {
                      handleNameChange(formData.name);
                    }
                  }}
                  onBlur={() => {
                    if (setShowSuggestions) {
                      setTimeout(() => setShowSuggestions(false), 200);
                    }
                  }}
                  required
                  placeholder={isEdit ? 'Nhập tên thẻ để tìm kiếm...' : 'Nhập tên thẻ...'}
                  className={`w-full bg-[#0f0f12] border border-gray-600 rounded p-2 ${accentFocusClass} outline-none text-sm`}
                />

                {showSuggestions && suggestions.length > 0 && selectSuggestion && (
                  <ul className="absolute z-50 left-0 right-0 top-full mt-1 bg-[#1a1a20] border border-gray-600 rounded-md shadow-2xl max-h-60 overflow-y-auto">
                    {suggestions.map((card, idx) => (
                      <li
                        key={idx}
                        onMouseDown={() => selectSuggestion(card)}
                        className="px-4 py-2 hover:bg-[#419ec0]/20 hover:text-[#419ec0] cursor-pointer text-sm text-gray-200 flex justify-between items-center border-b border-gray-800 last:border-none"
                      >
                        <span className="font-semibold">{card.name}</span>
                        <span className="text-xs text-yellow-500 font-mono">
                          {'★'.repeat(card.rarity || 5)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="block text-gray-400 mb-1 text-sm">Độ Hiếm</label>
                  <select
                    name="rarity"
                    value={formData.rarity}
                    onChange={handleChange}
                    className={`w-full bg-[#0f0f12] border border-gray-600 rounded p-2 ${accentFocusClass} outline-none text-yellow-500 text-sm`}
                  >
                    {[1, 2, 3, 4, 5].map((num) => (
                      <option key={num} value={num}>
                        {num} Sao
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex-1">
                  <label className="block text-gray-400 mb-1 text-sm">Loại (Type)</label>
                  <div className="flex items-center gap-2">
                    <select
                      name="type"
                      value={formData.type}
                      onChange={handleChange}
                      className={`flex-grow bg-[#0f0f12] border border-gray-600 rounded p-2 ${accentFocusClass} outline-none text-sm`}
                    >
                      <option value="">-- Chọn Loại --</option>
                      <option value="Bamboo">Bamboo</option>
                      <option value="Orchid">Orchid</option>
                      <option value="Chrysanthemum">Chrysanthemum</option>
                      <option value="Plum">Plum</option>
                    </select>

                    {formData.type && (
                      <div
                        className="w-10 h-10 bg-[#0f0f12] rounded border border-gray-600 flex items-center justify-center p-1 shrink-0"
                        title={`Loại: ${formData.type}`}
                      >
                        <img
                          src={`/image/type/${formData.type}.png`}
                          alt={formData.type}
                          className="w-full h-full object-contain"
                          onError={(e) => {
                            if (!e.target.dataset.triedWebp) {
                              e.target.dataset.triedWebp = 'true';
                              e.target.src = `/image/type/${formData.type}.webp`;
                            } else {
                              e.target.onerror = null;
                            }
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-gray-400 mb-1 text-sm">
                  {isEdit ? 'Đường Dẫn Ảnh Mới' : 'Đường Dẫn Ảnh DB'}
                </label>
                <input
                  type="text"
                  name="image_url"
                  value={formData.image_url}
                  onChange={handleChange}
                  required
                  className={`w-full bg-[#0f0f12] border border-gray-600 rounded p-2 ${accentFocusClass} text-gray-300 outline-none text-sm`}
                />
              </div>

              {/* STATS */}
              <div className="mt-4 border-t border-gray-700 pt-4">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="text-base font-bold text-[#c09641]">Chỉ Số Bổ Sung (Stats)</h3>
                  <label className="flex items-center gap-2 cursor-pointer text-sm text-pink-400 font-bold bg-pink-900/30 px-3 py-1 rounded border border-pink-800 transition-colors hover:bg-pink-900/50">
                    <input
                      type="checkbox"
                      checked={isRandomStat}
                      onChange={(e) => setIsRandomStat(e.target.checked)}
                      className="accent-pink-500 w-4 h-4"
                    />
                    🎲 EX Card (Chỉ số dao động)
                  </label>
                </div>

                <div className="flex flex-col sm:flex-row gap-4">
                  <div className={`flex flex-col ${isRandomStat ? 'gap-5' : 'lg:flex-row gap-4'}`}>
                    {[
                      { stat: stat1, setStat: setStat1 },
                      { stat: stat2, setStat: setStat2 },
                    ].map(({ stat, setStat }, idx) => (
                      <div
                        key={idx}
                        className={`flex-1 flex flex-col gap-2 bg-[#25252d] p-3 rounded border transition-colors ${
                          isRandomStat
                            ? 'border-pink-700/50 shadow-[0_0_10px_rgba(236,72,153,0.1)]'
                            : 'border-gray-600'
                        }`}
                      >
                        <select
                          value={stat.type}
                          onChange={(e) => setStat({ ...stat, type: e.target.value })}
                          className={`w-full bg-[#0f0f12] border border-gray-600 rounded p-2 ${accentFocusClass} outline-none text-sm font-semibold text-gray-200`}
                        >
                          <option value="hp">HP</option>
                          <option value="yin_atk">Yin ATK</option>
                          <option value="yang_atk">Yang ATK</option>
                          <option value="yin_def">Yin DEF</option>
                          <option value="yang_def">Yang DEF</option>
                          <option value="agility">Agility</option>
                        </select>
                        <div className="flex items-center gap-2">
                          {isRandomStat && (
                            <span className="text-xs text-pink-400 font-mono font-bold w-8">MIN:</span>
                          )}
                          <input
                            type="number"
                            value={stat.value}
                            onFocus={handleStatFocus}
                            onBlur={() => handleStatBlur(stat, setStat, 'value')}
                            step="5"
                            onChange={(e) => handleStatNumberChange(stat, setStat, 'value', e.target.value)}
                            className={`flex-1 bg-[#0f0f12] border border-gray-600 rounded p-2 ${accentFocusClass} outline-none text-center font-bold ${
                              isRandomStat ? 'text-pink-400' : 'text-yellow-500'
                            }`}
                          />
                          {isRandomStat && (
                            <>
                              <span className="text-xs text-pink-400 font-mono font-bold w-8 text-right pr-1">
                                MAX:
                              </span>
                              <input
                                type="number"
                                value={stat.max_value}
                                onFocus={handleStatFocus}
                                onBlur={() => handleStatBlur(stat, setStat, 'max_value')}
                                step="5"
                                onChange={(e) => handleStatNumberChange(stat, setStat, 'max_value', e.target.value)}
                                className="flex-1 bg-[#0f0f12] border border-pink-500 outline-none text-center text-pink-400 font-bold"
                              />
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* HIỆU ỨNG */}
          <div className="border-t border-gray-700 pt-6">
            <div className="mb-8 bg-[#1f1f26] p-4 rounded-lg border border-gray-600 shadow-md">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xl font-bold text-gray-200">Hiệu Ứng Chung (Base Effects)</h3>
                <button
                  type="button"
                  onClick={addBaseEffect}
                  className="bg-green-600 hover:bg-green-700 text-white text-sm py-1.5 px-3 rounded shadow transition-colors font-bold"
                >
                  + Thêm Hiệu Ứng Chung
                </button>
              </div>
              <div className="space-y-3">
                {baseEffects.length === 0 && (
                  <p className="text-gray-500 italic text-sm text-center py-2">
                    Chưa có hiệu ứng chung nào.
                  </p>
                )}
                {baseEffects.map((eff, index) => (
                  <StoryCardEffectRow
                    key={`base-${index}`}
                    eff={eff}
                    effectDict={effectDict}
                    friendList={friendList}
                    hasAnyCharLock={hasAnyCharLock}
                    activeLockedChar={activeLockedChar}
                    onChange={(f, v) => handleBaseChange(index, f, v)}
                    onRemove={() => removeBaseEffect(index)}
                    rowKey={`base-${index}`}
                  />
                ))}
              </div>
            </div>

            <div className="bg-[#2a2015] p-4 rounded-lg border border-yellow-700 shadow-[0_0_15px_rgba(234,179,8,0.1)]">
              <div className="flex justify-between items-center mb-4 border-b border-yellow-800 pb-2">
                <h3 className="text-xl font-bold text-[#e1c16e]">Tùy Chọn Luck Effects (EX)</h3>
                <button
                  type="button"
                  onClick={addLuckGroup}
                  className="bg-yellow-600 hover:bg-yellow-700 text-white text-sm py-1.5 px-3 rounded shadow transition-colors font-bold"
                >
                  + Thêm Nhóm Luck
                </button>
              </div>

              <div className="space-y-6">
                {luckGroups.length === 0 && (
                  <p className="text-yellow-700/50 italic text-sm text-center py-2">
                    Không có hiệu ứng Luck nào. Thẻ này là thẻ thường.
                  </p>
                )}

                {luckGroups.map((group, gIndex) => (
                  <div
                    key={`group-${gIndex}`}
                    className="bg-[#1f1a14] rounded border border-yellow-800 p-3 relative"
                  >
                    <div className="flex justify-between items-center mb-3">
                      <span className="text-yellow-500 font-bold font-mono tracking-widest px-2 py-0.5 bg-yellow-900/40 rounded">
                        LUCK OPTION #{gIndex + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeLuckGroup(gIndex)}
                        className="text-xs text-red-400 hover:text-red-300 hover:underline"
                      >
                        [Xóa Tùy Chọn Này]
                      </button>
                    </div>
                    <div className="space-y-2">
                      {group.map((eff, eIndex) => (
                        <StoryCardEffectRow
                          key={`luck-${gIndex}-${eIndex}`}
                          eff={eff}
                          effectDict={effectDict}
                          friendList={friendList}
                          hasAnyCharLock={hasAnyCharLock}
                          activeLockedChar={activeLockedChar}
                          onChange={(f, v) => handleLuckChange(gIndex, eIndex, f, v)}
                          onRemove={null}
                          rowKey={`luck-${gIndex}-${eIndex}`}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* NÚT LƯU & HÀNH ĐỘNG */}
          <div className="mt-2 border-t border-gray-700 pt-6">
            {isEdit && setSaveAction && (
              <div className="flex justify-center flex-wrap gap-8 mb-6">
                <label className="flex items-center gap-2 text-sm cursor-pointer hover:text-[#419ec0] transition-colors text-gray-300">
                  <input
                    type="radio"
                    name="saveAction"
                    value="stay"
                    checked={saveAction === 'stay'}
                    onChange={(e) => setSaveAction(e.target.value)}
                    className="accent-[#419ec0] w-4 h-4"
                  />
                  Lưu & Ở lại trang này
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer hover:text-[#419ec0] transition-colors text-gray-300">
                  <input
                    type="radio"
                    name="saveAction"
                    value="next"
                    checked={saveAction === 'next'}
                    onChange={(e) => setSaveAction(e.target.value)}
                    className="accent-[#419ec0] w-4 h-4"
                  />
                  Lưu xong qua thẻ kế tiếp
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer hover:text-[#419ec0] transition-colors text-gray-300">
                  <input
                    type="radio"
                    name="saveAction"
                    value="list"
                    checked={saveAction === 'list'}
                    onChange={(e) => setSaveAction(e.target.value)}
                    className="accent-[#419ec0] w-4 h-4"
                  />
                  Lưu xong về trang Quản lý
                </label>
              </div>
            )}

            <div className="flex justify-center gap-6 max-w-2xl mx-auto">
              <button
                type="button"
                onClick={onCancel}
                className="w-1/3 border border-gray-500 hover:bg-gray-800 text-white font-bold py-3 px-4 rounded transition-colors text-lg"
              >
                Hủy
              </button>
              <button
                type="submit"
                className={`w-2/3 font-bold py-3 px-4 rounded transition-colors shadow-lg text-lg tracking-wide ${
                  isEdit
                    ? 'bg-[#419ec0] hover:bg-[#2c728c] text-white shadow-[#419ec0]/20'
                    : 'bg-[#e1c16e] hover:bg-[#c0a256] text-black shadow-[#e1c16e]/20'
                }`}
              >
                {isEdit ? 'LƯU THAY ĐỔI' : 'THÊM STORY CARD'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default StoryCardForm;