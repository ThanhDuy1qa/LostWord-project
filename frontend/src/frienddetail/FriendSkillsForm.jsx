import React, { memo, useMemo } from 'react';
import EffectRowItem from './EffectRowItem';
import FriendSelectInput from '../components/FriendSelectInput';
import { filterEffectsByContext } from '../utils/effectFilter';

const createBaseEffect = (overrides = {}) => ({
  trigger_type: 'NORMAL',
  ui_group: 'Status Buff',
  effect_group: 'Status Buff',
  effect_code: '',
  direction: 'UP',
  base_value: 0,
  value: 1,
  target: 'SELF',
  duration: 3,
  is_infinite: 0,
  sync_from_stat: '',
  sync_to_stat: '',
  effect_text: '',
  ...overrides,
});

const DEFAULT_SKILLS = [1, 2, 3].map((n) => ({
  name: `Skill ${n}`,
  skill_name: `Skill ${n}`,
  cd: 3,
  cooldown: 3,
  is_x_change: false,
  x_change_from: '',
  effects: [],
}));

const FriendSkillsForm = ({ skills = [], effectDict = [], onChange, friendList = [] }) => {
  const currentSkills = Array.isArray(skills) && skills.length > 0 ? skills : DEFAULT_SKILLS;
  const skillEffectDict = useMemo(() => filterEffectsByContext(effectDict, 'SKILL'), [effectDict]);

  const mutateSkill = (sIdx, updater) => {
    const updated = [...currentSkills];
    updated[sIdx] = updater(updated[sIdx]);
    onChange(updated);
  };

  const updateSkillField = (sIdx, field, value) => {
    mutateSkill(sIdx, (sk) => ({
      ...sk,
      [field]: value,
      ...(field === 'name' ? { skill_name: value } : {}),
      ...(field === 'cd' ? { cooldown: parseInt(value, 10) || 0 } : {}),
    }));
  };

  const insertEffectAt = (sIdx, newEffect, insertAfterIdx = null) => {
    mutateSkill(sIdx, (sk) => {
      const effects = [...(sk.effects || [])];
      if (insertAfterIdx === null) effects.push(newEffect);
      else effects.splice(insertAfterIdx + 1, 0, newEffect);
      return { ...sk, effects };
    });
  };

  const removeSkillEffect = (sIdx, eIdx) => {
    mutateSkill(sIdx, (sk) => {
      const effects = [...(sk.effects || [])];
      const removedCode = String(effects[eIdx]?.effect_code || '').toUpperCase();
      let deleteCount = 1;
      if (removedCode === 'FIELD_EFFECT' || removedCode === 'SECRET_SEAL') {
        while (
          eIdx + deleteCount < effects.length &&
          (effects[eIdx + deleteCount]?.trigger_type === 'FIELD_BREAK' ||
            String(effects[eIdx + deleteCount]?.effect_code || '').toUpperCase() === 'SYSTEM_MODIFIER')
        ) {
          deleteCount++;
        }
      }
      effects.splice(eIdx, deleteCount);
      return { ...sk, effects };
    });
  };

  const firstDict = skillEffectDict[0] || {};
  const defaultGroup = firstDict.effect_group || firstDict.ui_group || 'Status Buff';

  return (
    <div className="bg-[#1C1A17] p-4 rounded-xl border border-[#3B332A]">
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-lg font-serif font-bold text-[#E6C78A]">Skill Effects</h3>
        {currentSkills.length === 3 ? (
          <button
            type="button"
            onClick={() =>
              onChange([
                ...currentSkills,
                { name: 'X-Change Skill', skill_name: 'X-Change Skill', cd: 8, cooldown: 8, is_x_change: true, x_change_from: '', effects: [] },
              ])
            }
            className="bg-[#281E30] hover:bg-[#382A42] text-[#D4BEE6] border border-[#5E4673] text-xs px-3 py-1.5 rounded font-bold shadow"
          >
            Add Skill 4 X-Change
          </button>
        ) : currentSkills.length > 3 ? (
          <button
            type="button"
            onClick={() => onChange(currentSkills.slice(0, 3))}
            className="bg-[#2B1717] hover:bg-[#472222] text-[#E08B96] border border-[#633232] text-xs px-3 py-1.5 rounded font-bold shadow"
          >
            X X-Change
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4">
        {currentSkills.map((skill, sIdx) => {
          const isXChange = Boolean(skill.is_x_change);
          return (
            <div
              key={skill.id || skill.skill_index || `skill-${sIdx}`}
              className={`p-3 rounded-lg border transition-all ${
                isXChange ? 'bg-[#1B1621] border-[#5E4673]' : 'bg-[#141210] border-[#2E2821]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between border-b border-[#2E2821] pb-2 mb-3 gap-2">
                <input
                  type="text"
                  value={skill.name || skill.skill_name || ''}
                  onChange={(e) => updateSkillField(sIdx, 'name', e.target.value)}
                  className={`bg-transparent font-bold text-sm border-b border-transparent hover:border-[#453E36] outline-none w-1/3 min-w-[150px] ${
                    isXChange ? 'text-[#D4BEE6]' : 'text-[#E6C78A]'
                  }`}
                  placeholder="Skill Name"
                />

                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-[#C8A464] font-bold">CD:</span>
                    <input
                      type="number"
                      value={skill.cd ?? skill.cooldown ?? 3}
                      onChange={(e) => updateSkillField(sIdx, 'cd', e.target.value)}
                      className="w-12 bg-[#0D0C0B] border border-[#453C31] rounded text-center text-xs text-[#E6C78A] font-bold p-1 outline-none"
                    />
                    <span className="text-xs text-[#9E917A]">turns</span>
                  </div>

                  <label className="flex items-center gap-1.5 cursor-pointer bg-[#0D0C0B] px-2 py-1 rounded border border-[#5E4673] select-none hover:border-[#8D68B8]">
                    <input
                      type="checkbox"
                      checked={isXChange}
                      onChange={(e) =>
                        mutateSkill(sIdx, (sk) => ({
                          ...sk,
                          is_x_change: e.target.checked,
                          x_change_from: e.target.checked ? (sk.x_change_from || '') : '',
                        }))
                      }
                      className="accent-[#8D68B8] cursor-pointer"
                    />
                    <span className="text-xs text-[#D4BEE6] font-bold">X-Change Skill</span>
                  </label>

                  {isXChange && (
                    <div className="flex items-center gap-1.5 bg-[#221A29] px-2 py-1 rounded border border-[#5E4673] min-w-[230px]">
                      <span className="text-xs text-[#D4BEE6] font-semibold whitespace-nowrap">Switch from:</span>
                      <FriendSelectInput
                        value={skill.x_change_from || ''}
                        friendList={friendList}
                        placeholder="Select Friend"
                        accentColor="purple"
                        size="md"
                        onSelect={(charName) => updateSkillField(sIdx, 'x_change_from', charName)}
                        onClear={() => updateSkillField(sIdx, 'x_change_from', '')}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {(skill.effects || []).map((eff, eIdx) => (
                  <EffectRowItem
                    key={eff.id || eff.effect_index || `eff-${sIdx}-${eIdx}`}
                    eff={eff}
                    effectDict={skillEffectDict}
                    isSkill={true}
                    onChange={(val) =>
                      mutateSkill(sIdx, (sk) => {
                        const effects = [...(sk.effects || [])];
                        effects[eIdx] = val;
                        return { ...sk, effects };
                      })
                    }
                    onRemove={() => removeSkillEffect(sIdx, eIdx)}
                    onAddBreak={() =>
                      insertEffectAt(
                        sIdx,
                        createBaseEffect({
                          trigger_type: 'FIELD_BREAK',
                          ui_group: defaultGroup,
                          effect_group: defaultGroup,
                          effect_code: firstDict.effect_code || '',
                          direction: 'DOWN',
                          target: 'ENEMIES',
                          duration: 2,
                        }),
                        eIdx
                      )
                    }
                    onAddSystemMod={() =>
                      insertEffectAt(
                        sIdx,
                        createBaseEffect({
                          ui_group: 'FIELD',
                          effect_group: 'FIELD',
                          effect_code: 'SYSTEM_MODIFIER',
                          direction: 'DOWN',
                          value: 3,
                          target: 'ALLIES',
                          duration: eff.duration ?? 3,
                          field_stat: 'MAX_BARRIERS',
                          effect_text: 'Max Barriers',
                        }),
                        eIdx
                      )
                    }
                  />
                ))}

                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <button
                    type="button"
                    onClick={() =>
                      insertEffectAt(
                        sIdx,
                        createBaseEffect({
                          ui_group: defaultGroup,
                          effect_group: defaultGroup,
                          effect_code: firstDict.effect_code || '',
                        })
                      )
                    }
                    className="text-xs text-[#DFD5C0] hover:text-white font-semibold border border-[#453C31] rounded px-2.5 py-1 bg-[#1C1A17] hover:bg-[#29241E]"
                  >
                    Add Skill Effect
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      insertEffectAt(
                        sIdx,
                        createBaseEffect({
                          ui_group: 'Field Effect',
                          effect_group: 'Field Effect',
                          effect_code: 'FIELD_EFFECT',
                          base_value: -50,
                          value: 50,
                          target: 'FIELD',
                          field_stat: 'YANG_ATK',
                        })
                      )
                    }
                    className="text-xs text-[#E6C78A] hover:text-[#F5DFB0] font-semibold border border-[#6E5836] rounded px-2.5 py-1 bg-[#292217] hover:bg-[#382E1F]"
                  >
                    Add Field
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      insertEffectAt(
                        sIdx,
                        createBaseEffect({
                          ui_group: 'FIELD',
                          effect_group: 'FIELD',
                          effect_code: 'SECRET_SEAL',
                          value: 200,
                          target: 'ALLIES',
                          field_stat: 'YIN_ATK',
                          effect_text: 'Secret Seal',
                        })
                      )
                    }
                    className="text-xs text-[#D4BEE6] hover:text-white font-semibold border border-[#5E4673] rounded px-2.5 py-1 bg-[#281E30] hover:bg-[#382A42]"
                  >
                    Add Secret Seal
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default memo(FriendSkillsForm);