import React, { memo } from 'react';
import EffectRowItem from './EffectRowItem';

const SpellCardHeaderForm = ({ spellCard = {}, scIndex, effectDict = [], onChange }) => {
  const handleFieldChange = (field, value) => {
    onChange({
      ...spellCard,
      [field]: value
    });
  };

  const addEffect = (type) => {
    const field = type === 'PRE' ? 'pre_effects' : 'post_effects';
    const currentList = Array.isArray(spellCard[field]) ? spellCard[field] : [];
    
    const firstDict = Array.isArray(effectDict) && effectDict.length > 0 ? effectDict[0] : {};
    const groupName = firstDict.effect_group || firstDict.ui_group || 'Status Buff';

    const newEffect = {
      ui_group: groupName,
      effect_group: groupName,
      effect_code: firstDict.effect_code || '',
      direction: 'UP',
      value: 1,
      target: 'SELF',
      duration: 3,
      is_infinite: 0,
      sync_from_stat: '',
      sync_to_stat: '',
      effect_text: ''
    };

    onChange({
      ...spellCard,
      [field]: [...currentList, newEffect]
    });
  };

  const updateEffect = (type, eIndex, updatedEff) => {
    const field = type === 'PRE' ? 'pre_effects' : 'post_effects';
    const currentList = [...(spellCard[field] || [])];
    currentList[eIndex] = updatedEff;
    
    onChange({
      ...spellCard,
      [field]: currentList
    });
  };

  const removeEffect = (type, eIndex) => {
    const field = type === 'PRE' ? 'pre_effects' : 'post_effects';
    const currentList = (spellCard[field] || []).filter((_, i) => i !== eIndex);
    
    onChange({
      ...spellCard,
      [field]: currentList
    });
  };

  return (
    <div className="bg-[#141210] p-4 rounded-lg border border-[#3B332A] flex flex-col gap-5">
      
      {/* SPELL CARD TITLE & TARGET TYPE */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-b border-[#2E2821] pb-4">
        <div>
          <label className="block text-xs font-semibold text-[#B5A58A] mb-1">Spell Card Name</label>
          <input
            type="text"
            value={spellCard.card_title || spellCard.title || spellCard.name || ''}
            onChange={(e) => handleFieldChange('card_title', e.target.value)}
            className="w-full bg-[#0D0C0B] border border-[#453C31] rounded p-2 text-[#E6C78A] font-bold text-sm outline-none focus:border-[#C8A464]"
            placeholder="Enter Spell Card name"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#B5A58A] mb-1">Target Type</label>
          <select
            value={spellCard.target_type || 'Solo'}
            onChange={(e) => handleFieldChange('target_type', e.target.value)}
            className="w-full bg-[#0D0C0B] border border-[#453C31] rounded p-2 text-[#E6C78A] font-bold text-sm outline-none cursor-pointer"
          >
            <option value="Solo">Solo</option>
            <option value="All">All</option>
          </select>
        </div>
      </div>

      {/* PRE & POST EFFECTS */}
      <div className="flex flex-col gap-5">
        
        {/* PRE-ATTACK EFFECTS */}
        <div className="bg-[#1A1713] p-3.5 rounded-lg border border-[#4D3E29]">
          <h4 className="text-xs font-bold text-[#E6C78A] uppercase tracking-wider mb-3">
            Pre-Attack Effects
          </h4>
          <div className="flex flex-col gap-2.5">
            {(spellCard.pre_effects || []).map((eff, eIdx) => {
              const itemKey = eff.id || eff.effect_index || `pre-${eIdx}`;
              return (
                <EffectRowItem
                  key={itemKey}
                  eff={eff}
                  effectDict={effectDict}
                  onChange={(val) => updateEffect('PRE', eIdx, val)}
                  onRemove={() => removeEffect('PRE', eIdx)}
                />
              );
            })}
            <button
              type="button"
              onClick={() => addEffect('PRE')}
              className="mt-1 text-xs text-[#E6C78A] hover:text-[#F5DFB0] font-semibold border border-[#6E5836] rounded px-3 py-1.5 w-max bg-[#292217] hover:bg-[#382E1F] transition-all"
            >
              Add Pre-Effect
            </button>
          </div>
        </div>

        {/* POST-ATTACK EFFECTS */}
        <div className="bg-[#1A1713] p-3.5 rounded-lg border border-[#4D3B59]">
          <h4 className="text-xs font-bold text-[#D4BEE6] uppercase tracking-wider mb-3">
            Post-Attack Effects
          </h4>
          <div className="flex flex-col gap-2.5">
            {(spellCard.post_effects || []).map((eff, eIdx) => {
              const itemKey = eff.id || eff.effect_index || `post-${eIdx}`;
              return (
                <EffectRowItem
                  key={itemKey}
                  eff={eff}
                  effectDict={effectDict}
                  onChange={(val) => updateEffect('POST', eIdx, val)}
                  onRemove={() => removeEffect('POST', eIdx)}
                />
              );
            })}
            <button
              type="button"
              onClick={() => addEffect('POST')}
              className="mt-1 text-xs text-[#D4BEE6] hover:text-white font-semibold border border-[#5E4673] rounded px-3 py-1.5 w-max bg-[#281E30] hover:bg-[#382A42] transition-all"
            >
              Add Post-Effect
            </button>
          </div>
        </div>

      </div>

    </div>
  );
};

export default memo(SpellCardHeaderForm);