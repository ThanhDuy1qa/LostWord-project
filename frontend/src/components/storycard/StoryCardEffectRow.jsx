import React, { memo, useMemo } from 'react';

const StoryCardEffectRow = memo(({ 
  eff, 
  effectDict = [], 
  hasAnyCharLock, 
  activeLockedChar, 
  onChange, 
  onRemove, 
  rowKey 
}) => {
  const handleFocus = (e) => e.target.select();

  // 🌟 Memoize Icon URL
  const iconSrc = useMemo(() => {
    if (!eff.effect_code) return null;
    const dictItem = effectDict.find(d => d.effect_code === eff.effect_code);
    if (!dictItem) return null;
    const rawUrl = eff.direction === 'UP' ? dictItem.icon_up_url : dictItem.icon_down_url;
    if (!rawUrl) return null;
    return rawUrl.endsWith('.webp') ? rawUrl : `${rawUrl}.webp`;
  }, [eff.effect_code, eff.direction, effectDict]);

  // 🌟 Memoize Nhóm hiệu ứng duy nhất
  const uniqueGroups = useMemo(() => {
    return [...new Set(effectDict.map(d => d.effect_group).filter(Boolean))];
  }, [effectDict]);

  const currentGroup = eff.ui_group || (eff.effect_code ? effectDict.find(d => d.effect_code === eff.effect_code)?.effect_group : '');
  const isBuff = currentGroup === 'Status Buff';
  const isModifier = currentGroup === 'Bullet Modifier' || currentGroup === 'Elemental Modifier';
  const isSpiritPowerUp = eff.effect_code === 'SPIRIT_POWER_UP';
  const isCharLocked = eff.role_lock === 'CHAR' || Boolean(eff.character_lock);
  const canShowCharLock = isBuff || hasAnyCharLock || isCharLocked;

  // 🌟 Memoize Danh sách hiệu ứng đã lọc & sắp xếp theo Nhóm
  const sortedEffects = useMemo(() => {
    if (!currentGroup) return [];
    return effectDict
      .filter(d => d.effect_group === currentGroup)
      .sort((a, b) => {
        const aIsRank2 = a.effect_code.endsWith('_II') || a.effect_name.includes(' II');
        const bIsRank2 = b.effect_code.endsWith('_II') || b.effect_name.includes(' II');
        if (aIsRank2 && !bIsRank2) return 1;
        if (!aIsRank2 && bIsRank2) return -1;
        return a.effect_name.localeCompare(b.effect_name);
      });
  }, [currentGroup, effectDict]);

  const handleDirectionChange = (e) => {
    const newDir = e.target.value;
    onChange('direction', newDir);
    if (currentGroup === 'Status Buff') {
      if (newDir === 'DOWN') {
        onChange('target', 'ENEMY');
      } else if (newDir === 'UP' && eff.target === 'ENEMY') {
        onChange('target', 'SELF');
      }
    }
  };

  const handleEffectCodeChange = (e) => {
    const newCode = e.target.value;
    onChange('effect_code', newCode);
    const dictItem = effectDict.find(d => d.effect_code === newCode);
    if (dictItem && dictItem.effect_group === 'Status Buff' && eff.direction === 'DOWN') {
      onChange('target', 'ENEMY');
    }
  };

  return (
    <div key={rowKey} className="flex flex-wrap lg:flex-nowrap gap-2 items-center justify-between bg-[#25252d] p-2.5 rounded border border-gray-600 relative overflow-hidden group">
      {/* ICON */}
      <div className="w-8 h-8 flex-shrink-0 bg-gray-800 rounded flex items-center justify-center border border-gray-600 overflow-hidden">
        {iconSrc ? (
          <img 
            src={iconSrc} 
            alt="Icon" 
            loading="lazy" 
            className="w-full h-full object-contain" 
            onError={(e) => { e.target.style.display = 'none'; }} 
          />
        ) : (
          <span className="text-xs text-gray-500">?</span>
        )}
      </div>

      {/* NHÓM HIỆU ỨNG */}
      <select 
        value={currentGroup} 
        onChange={(e) => onChange('ui_group', e.target.value)} 
        className="w-[125px] flex-shrink-0 bg-[#0f0f12] border border-gray-600 rounded p-1.5 focus:border-[#e1c16e] outline-none text-xs text-gray-300"
      >
        <option value="">-- Chọn Nhóm --</option>
        {uniqueGroups.map(groupName => (
          <option key={groupName} value={groupName}>{groupName}</option>
        ))}
      </select>

      {/* MÃ HIỆU ỨNG */}
      <select 
        value={eff.effect_code} 
        onChange={handleEffectCodeChange} 
        disabled={!currentGroup} 
        className={`flex-grow min-w-[130px] bg-[#0f0f12] border border-gray-600 rounded p-1.5 outline-none text-xs text-[#e1c16e] font-semibold ${!currentGroup ? 'opacity-50 cursor-not-allowed' : 'focus:border-[#e1c16e]'}`}
      >
        <option value="">-- Chọn Hiệu ứng --</option>
        {sortedEffects.map(dict => (
          <option key={dict.effect_code} value={dict.effect_code} className="text-white">
            {dict.effect_name}
          </option>
        ))}
      </select>

      {/* KHÓA CLASS / KHÓA NV */}
      {currentGroup === 'Tag Modifier' ? (
        <input 
          type="text" 
          placeholder="Tag (VD: Tengu)" 
          value={eff.tag || ''} 
          onChange={(e) => onChange('tag', e.target.value)} 
          className="w-[110px] flex-shrink-0 bg-blue-900/30 border border-blue-500 rounded p-1.5 outline-none text-xs text-center text-blue-300 placeholder-blue-700 focus:bg-[#0f0f12]" 
        />
      ) : (
        <div className="flex items-center gap-1 flex-shrink-0">
          <select 
            value={isCharLocked ? 'CHAR' : (eff.role_lock || 'ALL')} 
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'CHAR') {
                onChange('role_lock', 'CHAR');
                if (!eff.character_lock && activeLockedChar) {
                  onChange('character_lock', activeLockedChar);
                }
              } else {
                onChange('role_lock', val);
                onChange('character_lock', '');
              }
            }} 
            disabled={!isBuff && !canShowCharLock} 
            className={`w-[105px] bg-[#0f0f12] border border-gray-600 rounded p-1.5 outline-none text-xs text-center ${
              !isBuff && !canShowCharLock ? 'opacity-30 cursor-not-allowed' : 'focus:border-[#e1c16e]'
            } ${isCharLocked ? 'text-purple-400 font-bold border-purple-500' : 'text-pink-400'}`}
          >
            {isBuff ? (
              <>
                <option value="ALL">Mọi Class</option>
                <option value="Attack">ATK ONLY</option>
                <option value="Defense">DEF ONLY</option>
                <option value="Support">SUP ONLY</option>
                <option value="Heal">HEAL ONLY</option>
                <option value="Speed">SPD ONLY</option>
                <option value="Destroy">DES ONLY</option>
                <option value="Technical">TEC ONLY</option>
                <option value="Debuff">DBF ONLY</option>
                <option value="CHAR">👤 KHÓA NV</option>
              </>
            ) : (
              <>
                <option value="ALL">Mọi Class</option>
                {canShowCharLock && <option value="CHAR">👤 KHÓA NV</option>}
              </>
            )}
          </select>

          {isCharLocked && (
            <input 
              type="text" 
              placeholder="Tên NV (VD: L80 Parsee)" 
              value={eff.character_lock || ''} 
              onChange={(e) => onChange('character_lock', e.target.value)} 
              className="w-[120px] bg-purple-900/40 border border-purple-500 rounded p-1.5 outline-none text-xs text-center text-purple-200 placeholder-purple-500 focus:bg-[#0f0f12] font-semibold" 
            />
          )}
        </div>
      )}

      {/* HƯỚNG TĂNG/GIẢM */}
      <select 
        value={eff.direction || 'UP'} 
        onChange={handleDirectionChange} 
        className="w-[85px] flex-shrink-0 bg-[#0f0f12] border border-gray-600 rounded p-1.5 focus:border-[#e1c16e] outline-none text-xs text-center"
      >
        <option value="UP">Tăng(UP)</option>
        <option value="DOWN">Giảm(DW)</option>
      </select>

      {/* TRỊ SỐ */}
      <div className="flex items-center gap-1 w-[70px] flex-shrink-0">
        <span className="text-[10px] text-gray-400 leading-none">Trị số:</span>
        <input 
          type="number" 
          value={eff.value !== undefined ? eff.value : ''} 
          onFocus={handleFocus} 
          step={isModifier ? 5 : (isSpiritPowerUp ? 0.05 : 1)} 
          onChange={(e) => onChange('value', e.target.value)} 
          className="w-full bg-[#0f0f12] border border-gray-600 rounded p-1 focus:border-[#e1c16e] outline-none text-xs text-center font-bold" 
        />
      </div>

      {/* MỤC TIÊU */}
      <select 
        value={eff.target || 'SELF'} 
        onChange={(e) => onChange('target', e.target.value)} 
        className="w-[95px] flex-shrink-0 bg-[#0f0f12] border border-gray-600 rounded p-1.5 focus:border-[#e1c16e] outline-none text-xs text-center"
      >
        <option value="SELF">Bản thân</option>
        <option value="TARGET">Mục tiêu</option>
        <option value="PARTY">Toàn Đội</option>
        <option value="ENEMY">Toàn Địch</option>
      </select>

      {/* SỐ TURN */}
      <div className="flex items-center gap-1 w-[65px] flex-shrink-0">
        <span className="text-[10px] text-gray-400">Turn:</span>
        <input 
          type="number" 
          value={eff.duration || 1} 
          onFocus={handleFocus} 
          onChange={(e) => onChange('duration', parseInt(e.target.value, 10) || 0)} 
          className="w-full bg-[#0f0f12] border border-gray-600 rounded p-1 focus:border-[#e1c16e] outline-none text-xs text-center" 
        />
      </div>

      {/* NÚT XÓA */}
      {onRemove && (
        <button 
          type="button" 
          onClick={onRemove} 
          className="flex-shrink-0 bg-red-900/50 hover:bg-red-600 text-red-200 hover:text-white px-2 py-1 rounded transition-colors" 
          title="Xóa dòng này"
        >
          ✕
        </button>
      )}
    </div>
  );
});

export default StoryCardEffectRow;