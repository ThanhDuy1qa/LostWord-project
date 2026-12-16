import React, { useState, useCallback, useMemo, memo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useEditFriendDetail } from '../hooks/useEditFriendDetail';
import CharacterSearchAutoFill from '../components/CharacterSearchAutoFill';
import FriendSelectInput from '../components/FriendSelectInput';
import { getCharacterImageUrl, getRoleIconUrl, getRebirthIconUrl } from '../utils/imageUtils';
import { REBIRTH_ICON_URL } from '../constants/friendDetailConfig';

import FriendStatsForm from '../frienddetail/FriendStatsForm';
import FriendSkillsForm from '../frienddetail/FriendSkillsForm';
import FriendAbilityForm from '../frienddetail/FriendAbilityForm';
import FriendPassivesForm from '../frienddetail/FriendPassivesForm';
import SpellCardHeaderForm from '../frienddetail/SpellCardHeaderForm';
import SpellCardBulletsForm from '../frienddetail/SpellCardBulletsForm';
import SpellCardPropertiesForm from '../frienddetail/SpellCardPropertiesForm';
import BulletLineCard from '../frienddetail/BulletLineCard';


const UnitTagsSection = memo(({ unitTags = [], onAddTag, onRemoveTag }) => {
  const [newTagInput, setNewTagInput] = useState('');

  const handleAdd = () => {
    if (!newTagInput.trim()) return;
    onAddTag(newTagInput.trim());
    setNewTagInput('');
  };

  return (
    <div className="bg-[#141210] p-4 rounded-xl border border-[#3B332A] flex flex-col gap-3 shadow-lg">
      <div className="flex items-center justify-between border-b border-[#2B251E] pb-2">
        <h3 className="text-sm font-serif font-bold text-[#E6C78A] uppercase tracking-wider">
          Unit Tags
        </h3>
        <span className="text-xs text-[#9E917A] tabular-nums">{unitTags.length} tags</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {unitTags.map((tag, tIdx) => (
          <span
            key={`${tag}-${tIdx}`}
            className="inline-flex items-center gap-1.5 bg-[#1C1A17] text-[#E6C78A] text-xs font-semibold pl-2.5 pr-1.5 py-1 rounded-md border border-[#453C31] hover:border-[#C8A464] transition-colors"
          >
            #{tag}
            <button
              type="button"
              onClick={() => onRemoveTag(tIdx)}
              aria-label={`Remove ${tag}`}
              className="text-[#E08B96] hover:text-white font-bold px-1 text-[11px]"
              title="Remove tag"
            >
              X
            </button>
          </span>
        ))}
        {unitTags.length === 0 && (
          <span className="text-xs text-[#7D7260] italic">No unit tags added yet.</span>
        )}
      </div>

      <div className="flex items-center gap-2 mt-1">
        <input
          type="text"
          value={newTagInput}
          onChange={(e) => setNewTagInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder="Enter new tag e.g. Magician, Youkai and press Enter"
          className="flex-grow bg-[#1C1A17] border border-[#453C31] focus:border-[#C8A464] rounded-lg px-3 py-2 text-xs text-[#EDE6D6] placeholder-[#7D7260] outline-none transition-colors"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="bg-[#292217] hover:bg-[#382E1F] text-[#E6C78A] font-bold border border-[#6E5836] text-xs px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap"
        >
          Add Tag
        </button>
      </div>
    </div>
  );
});

const EditFriendDetail = ({ characterId }) => {
  const navigate = useNavigate();
  const {
    charData,
    setCharData,
    effectDict,
    friendList,
    loading,
    message,
    autoNext,
    setAutoNext,
    filterParam,
    setFilterMode,
    currentIndex,
    totalFriends,
    isCurrentRebirth,
    toggleRebirthMode,
    goToNextCharacter,
    goToPrevCharacter,
    handleSave,
    applyCharacterData,
  } = useEditFriendDetail(characterId);

  const [activeScTab, setActiveScTab] = useState(0);
  const [quickSearchQuery, setQuickSearchQuery] = useState('');

  const skillEffectDict = useMemo(() => {
    const EXCLUDED_SKILL_CODES = new Set([
      'BARRIER_BOOST_ATK',
      'BARRIER_BOOST_DEF',
      'BARRIER_BOOST_SUPPORT',
      'BARRIER_CONVERT_P',
      'BARRIER_CONVERT_HP',
      'BARRIER_VOID',
      'BARRIER_REFLECT',
      'STAGE_EXP_UP',
      'FRIENDSHIP_UP',
      'DMG_REDUCTION',
    ]);

    return effectDict.filter(
      (item) => !EXCLUDED_SKILL_CODES.has(String(item.effect_code || '').toUpperCase())
    );
  }, [effectDict]);

  const spellCardEffectDict = useMemo(() => {
    const EXCLUDED_SC_CODES = new Set(['SKILL_CD_REDUCTION', 'SECRET_SEAL', 'SYSTEM_MODIFIER']);
    return skillEffectDict.filter((item) => {
      const code = String(item.effect_code || '').toUpperCase();
      return !EXCLUDED_SC_CODES.has(code) && !code.startsWith('FIELD_');
    });
  }, [skillEffectDict]);

  const abilityEffectDict = useMemo(() => {
    const EXCLUDED_ABILITY_CODES = new Set([
      'STAGE_EXP_UP',
      'FRIENDSHIP_UP',
      'DMG_REDUCTION',
      'SKILL_CD_REDUCTION',
      'SECRET_SEAL',
      'SYSTEM_MODIFIER',
    ]);

    return effectDict.filter((item) => {
      const code = String(item.effect_code || '').toUpperCase();
      return !EXCLUDED_ABILITY_CODES.has(code) && !code.startsWith('FIELD_');
    });
  }, [effectDict]);

  const spellCardEffectMap = useMemo(() => {
    const map = new Map();
    for (const item of spellCardEffectDict) {
      if (item?.effect_code) {
        map.set(String(item.effect_code).toUpperCase(), item);
      }
    }
    return map;
  }, [spellCardEffectDict]);

  const passiveEffectDict = useMemo(() => {
    const EXCLUDED_PASSIVE_CODES = new Set([
      'BARRIER_BOOST_ATK',
      'BARRIER_BOOST_DEF',
      'BARRIER_BOOST_SUPPORT',
      'BARRIER_CONVERT_P',
      'BARRIER_CONVERT_HP',
      'BARRIER_VOID',
      'BARRIER_REFLECT',
      'SKILL_CD_REDUCTION',
      'SECRET_SEAL',
      'SYSTEM_MODIFIER',
    ]);

    return effectDict.filter((item) => {
      const code = String(item.effect_code || '').toUpperCase();
      return !EXCLUDED_PASSIVE_CODES.has(code) && !code.startsWith('FIELD_');
    });
  }, [effectDict]);

  const handleAddTag = useCallback((tagVal) => {
    setCharData((prev) => {
      const currentTags = Array.isArray(prev.unit_tags) ? prev.unit_tags : [];
      if (currentTags.includes(tagVal)) return prev;
      return { ...prev, unit_tags: [...currentTags, tagVal] };
    });
  }, [setCharData]);

  const handleRemoveTag = useCallback((indexToRemove) => {
    setCharData((prev) => {
      const currentTags = Array.isArray(prev.unit_tags) ? prev.unit_tags : [];
      return {
        ...prev,
        unit_tags: currentTags.filter((_, idx) => idx !== indexToRemove),
      };
    });
  }, [setCharData]);

  const handleUpdateActiveScHeader = useCallback((updatedSc) => {
    setCharData((prev) => {
      const cardsList = Array.isArray(prev.spellCards) ? prev.spellCards : (prev.spellcards || []);
      const updatedCards = [...cardsList];
      updatedCards[activeScTab] = updatedSc;
      return {
        ...prev,
        spellCards: updatedCards,
        spellcards: updatedCards,
      };
    });
  }, [activeScTab, setCharData]);

  const handleUpdateBullet = useCallback((bIndex, updatedBullet) => {
    setCharData((prev) => {
      const cardsList = Array.isArray(prev.spellCards) ? prev.spellCards : (prev.spellcards || []);
      const updatedCards = [...cardsList];
      const targetSc = { ...updatedCards[activeScTab] };
      const bullets = [...(targetSc.bullets || targetSc.bullet_lines || [])];

      bullets[bIndex] = { ...bullets[bIndex], ...updatedBullet };
      targetSc.bullets = bullets;
      targetSc.bullet_lines = bullets;

      updatedCards[activeScTab] = targetSc;
      return {
        ...prev,
        spellCards: updatedCards,
        spellcards: updatedCards,
      };
    });
  }, [activeScTab, setCharData]);

  const handleSelectCharacter = useCallback((data) => {
    applyCharacterData(data, effectDict);
  }, [applyCharacterData, effectDict]);

  const handleJumpToFriend = useCallback((friendMeta) => {
    const targetId = friendMeta?.friend_id || friendMeta?.id || friendMeta?.name_id;
    if (!targetId) return;
    const filterQuery = filterParam && filterParam !== 'ALL' ? `?filter=${filterParam}` : '';
    navigate(`/edit-friend-detail/${targetId}${filterQuery}`);
  }, [filterParam, navigate]);

  const handleUpdateCode = useCallback((val) => {
    setCharData((prev) => ({ ...prev, code: val, universe: val }));
  }, [setCharData]);

  const handleUpdateName = useCallback((val) => {
    setCharData((prev) => ({ ...prev, name: val }));
  }, [setCharData]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0D0C0B] text-[#E6DEC8] flex justify-center items-center font-serif font-semibold">
        Loading character data...
      </div>
    );
  }

  const spellCardsList = charData?.spellCards || charData?.spellcards || [];
  const activeSc = spellCardsList[activeScTab] || spellCardsList[0];
  const isErrorMsg =
    message.toLowerCase().includes('error') ||
    message.toLowerCase().includes('failed') ||
    message.toLowerCase().includes('lỗi') ||
    message.toLowerCase().includes('không tìm thấy');


  return (
    <div className="min-h-screen bg-[#0D0C0B] text-[#EDE6D6] p-4 sm:p-6 flex justify-center">
      <div className="bg-[#141210] p-4 sm:p-6 rounded-xl border border-[#3B332A] w-full max-w-6xl shadow-2xl flex flex-col gap-5">
        
        {/* TOP BAR: BACK BUTTON, TITLE & CHARACTER NAVIGATION */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#2E2821]">
          <div className="flex items-center gap-3">
            <Link
              to="/manage-characters"
              className="bg-[#1C1A17] hover:bg-[#26221D] border border-[#453C31] hover:border-[#C8A464] text-[#DFD5C0] py-2 px-3.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              Back to Manage
            </Link>

            <div>
              <h2 className="text-lg sm:text-2xl font-bold text-[#E6C78A] font-serif tracking-wide">
                Character & Spell Card Editor
              </h2>
              <p className="text-xs text-[#9E917A]">
                Edit stats, skills, abilities, and spell card bullet properties
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            <select
              value={filterParam}
              onChange={(e) => setFilterMode(e.target.value)}
              className="bg-[#1C1A17] border border-[#453C31] focus:border-[#C8A464] text-[#DFD5C0] text-xs font-medium rounded-lg px-3 py-2 outline-none cursor-pointer"
            >
              <option value="ALL">All Characters</option>
              <option value="NO_DETAILS">Missing Details</option>
              <option value="MISSING_IMAGE">Missing Image</option>
              <option value="INCOMPLETE">Incomplete Data</option>
            </select>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goToPrevCharacter}
                disabled={currentIndex <= 0}
                className="px-3 py-2 bg-[#1C1A17] hover:bg-[#26221D] disabled:opacity-40 disabled:cursor-not-allowed border border-[#453C31] rounded-lg text-xs font-bold text-[#E6C78A] transition-colors"
              >
                Prev
              </button>

              {totalFriends > 0 && (
                <span className="text-xs text-[#9E917A] bg-[#0D0C0B] px-2.5 py-2 rounded-lg border border-[#2E2821] tabular-nums">
                  <strong className="text-[#E6C78A]">{currentIndex + 1}</strong> / {totalFriends}
                </span>
              )}

              <button
                type="button"
                onClick={goToNextCharacter}
                disabled={currentIndex === -1 || currentIndex >= totalFriends - 1}
                className="px-3 py-2 bg-[#1C1A17] hover:bg-[#26221D] disabled:opacity-40 disabled:cursor-not-allowed border border-[#453C31] rounded-lg text-xs font-bold text-[#E6C78A] transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        </div>

        {/* SEARCH & AUTO-FILL SECTION */}
        <div className="bg-[#1C1A17] p-4 rounded-xl border border-[#3B332A] flex flex-col gap-3.5 shadow-lg">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-serif font-semibold text-[#E6C78A] uppercase tracking-wider">
              1. Quick Jump to Character
            </label>
            <FriendSelectInput
              friendList={friendList}
              value={quickSearchQuery}
              onChange={setQuickSearchQuery}
              onSelectFriend={handleJumpToFriend}
              placeholder="Search by Name or Universe e.g. B3 Toyohime"
              inputClassName="!bg-[#0D0C0B]"
            />
          </div>

          <div className="border-t border-[#2E2821]" />

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-serif font-semibold text-[#C8A464] uppercase tracking-wider">
              2. Auto-Fill Character Data
            </label>
            <CharacterSearchAutoFill
              effectDict={effectDict}
              friendList={friendList}
              onSelectCharacter={handleSelectCharacter}
            />
          </div>
        </div>

        {/* NORMAL / REBIRTH MODE SWITCH */}
        <div
          className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 transition-colors ${
            isCurrentRebirth
              ? 'bg-[#211926] border-[#664675]'
              : 'bg-[#1C1A17] border-[#3B332A]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-serif font-bold text-[#B5A58A] uppercase tracking-wider">
              Character Version:
            </span>
            {isCurrentRebirth ? (
              <span className="inline-flex items-center gap-1.5 bg-[#2D1F36] text-[#E6C78A] border border-[#7A548C] text-xs px-2.5 py-1 rounded font-semibold shadow-sm">
                <img
                  src={REBIRTH_ICON_URL}
                  alt="Rebirth"
                  className="w-4 h-4 object-contain"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                Rebirth Version
              </span>
            ) : (
              <span className="bg-[#141210] text-[#DFD5C0] border border-[#453C31] text-xs px-2.5 py-1 rounded font-semibold">
                Normal Version
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 bg-[#0D0C0B] p-1 rounded-lg border border-[#2E2821]">
            <button
              type="button"
              onClick={() => toggleRebirthMode(false)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                !isCurrentRebirth
                  ? 'bg-[#C8A464] text-[#0D0C0B] font-bold shadow'
                  : 'text-[#9E917A] hover:text-[#EDE6D6]'
              }`}
            >
              Normal
            </button>

            <button
              type="button"
              onClick={() => toggleRebirthMode(true)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                isCurrentRebirth
                  ? 'bg-[#C8A464] text-[#0D0C0B] font-bold shadow'
                  : 'text-[#E6C78A] hover:bg-[#1C1A17]'
              }`}
            >
              <img
                src={REBIRTH_ICON_URL}
                alt="Rebirth"
                className="w-4 h-4 object-contain"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              Rebirth
            </button>
          </div>
        </div>

        {/* STICKY SAVE BAR */}
        <div className="sticky top-3 z-40 bg-[#1C1A17]/95 backdrop-blur-md p-3.5 rounded-xl border border-[#6E5836] flex flex-col sm:flex-row items-center justify-between gap-4 shadow-2xl">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-[#DFD5C0] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoNext}
                onChange={(e) => setAutoNext(e.target.checked)}
                className="w-4 h-4 accent-[#C8A464] rounded cursor-pointer"
              />
              Auto-advance to next character after saving
            </label>
            {message && (
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded border ${
                  isErrorMsg
                    ? 'bg-[#2B1717] text-[#E08B96] border-[#633232]'
                    : 'bg-[#16241B] text-[#84C7A0] border-[#3B664E]'
                }`}
              >
                {message}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={() => handleSave()}
              className="bg-[#16241B] hover:bg-[#1F3326] text-[#84C7A0] border border-[#3B664E] font-bold px-4 py-2 rounded-lg transition-colors text-xs sm:text-sm flex-1 sm:flex-none text-center"
            >
              Save Changes
            </button>

            <button
              type="button"
              onClick={() => handleSave({ forceGoNext: true })}
              className="bg-[#C8A464] hover:bg-[#D9B675] text-[#0D0C0B] font-serif font-bold px-5 py-2 rounded-lg shadow transition-colors text-xs sm:text-sm flex-1 sm:flex-none text-center"
            >
              Save & Next
            </button>
          </div>
        </div>

        {/* CHARACTER IDENTITY CARD */}
        <div
          className={`p-4 rounded-xl border flex flex-col md:flex-row gap-4 items-center transition-colors ${
            isCurrentRebirth
              ? 'bg-[#1E1824] border-[#664675]'
              : 'bg-[#1C1A17] border-[#3B332A]'
          }`}
        >
          <div className="flex items-center gap-3.5 bg-[#0D0C0B] p-3 rounded-lg border border-[#2E2821] w-full md:w-auto min-w-[260px]">
            <div className="relative w-16 h-20 shrink-0">
              <div className="w-full h-full bg-[#141210] rounded-lg overflow-hidden border border-[#453C31]">
                <img
                  src={getCharacterImageUrl(charData.universe || charData.code, charData.image_url)}
                  alt={charData.name || 'Character'}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = 'https://via.placeholder.com/100x120?text=No+Img';
                  }}
                />
              </div>

              {isCurrentRebirth && (
                <img
                  src={REBIRTH_ICON_URL}
                  alt="Rebirth"
                  title="Rebirth Version"
                  className="w-7 h-7 object-contain absolute -bottom-2 -right-2 drop-shadow-[0_2px_5px_rgba(0,0,0,0.95)] pointer-events-none"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              )}
            </div>

            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-[#C8A464] uppercase tracking-wider">
                  Universe: {charData.universe || charData.code || 'N/A'}
                </span>
                {isCurrentRebirth && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#E6C78A] bg-[#2D1F36] border border-[#7A548C] px-1.5 py-0.2 rounded">
                    Rebirth
                  </span>
                )}
              </div>
              <span className="text-sm font-serif font-bold text-[#EDE6D6] line-clamp-1">
                {charData.name || 'No Character Selected'}
              </span>
              {charData.role && (
                <div className="flex items-center gap-1.5 mt-0.5">
                  <img src={getRoleIconUrl(charData.role)} alt={charData.role} className="w-4 h-4 object-contain" />
                  <span className="text-xs text-[#9E917A]">{charData.role}</span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 flex-1 w-full">
            <div className="sm:col-span-4">
              <label className="block text-xs font-serif font-semibold text-[#B5A58A] mb-1.5">
                Universe Code
              </label>
              <input
                type="text"
                value={charData?.code || charData?.universe || ''}
                onChange={(e) => handleUpdateCode(e.target.value)}
                placeholder="e.g. L1, B3, A6"
                className="w-full bg-[#0D0C0B] border border-[#453C31] focus:border-[#C8A464] rounded-lg px-3.5 py-2 text-[#C8A464] font-bold text-sm outline-none transition-colors"
              />
            </div>

            <div className="sm:col-span-8">
              <label className="block text-xs font-serif font-semibold text-[#B5A58A] mb-1.5">
                Character Name
              </label>
              <input
                type="text"
                value={charData?.name || ''}
                onChange={(e) => handleUpdateName(e.target.value)}
                placeholder="Enter character name"
                className="w-full bg-[#0D0C0B] border border-[#453C31] focus:border-[#C8A464] rounded-lg px-3.5 py-2 text-[#E6C78A] font-serif font-semibold text-sm outline-none transition-colors"
              />
            </div>
          </div>
        </div>

        {/* UNIT TAGS */}
        <UnitTagsSection
          unitTags={charData.unit_tags || []}
          onAddTag={handleAddTag}
          onRemoveTag={handleRemoveTag}
        />

        {/* STATS FORM */}
        <FriendStatsForm
          stats={charData.stats}
          onChange={(newStats) => setCharData((prev) => ({ ...prev, stats: newStats }))}
        />

        {/* SKILLS FORM */}
        <FriendSkillsForm
          skills={charData.skills}
          effectDict={skillEffectDict}
          friendList={friendList}
          onChange={(newSkills) => setCharData((prev) => ({ ...prev, skills: newSkills }))}
        />

        {/* ABILITY FORM */}
        <FriendAbilityForm
          ability={charData.ability}
          switchEffect={charData.switch_effect}
          effectDict={abilityEffectDict}
          onChangeAbility={(newAbility) => setCharData((prev) => ({ ...prev, ability: newAbility }))}
          onChangeSwitchEffect={(newSwitch) => setCharData((prev) => ({ ...prev, switch_effect: newSwitch }))}
        />

        {/* PASSIVES FORM */}
        <FriendPassivesForm
          passives={charData.passives || []}
          effectDict={passiveEffectDict}
          onChangePassives={(newPassives) => setCharData((prev) => ({ ...prev, passives: newPassives }))}
        />

        {/* SPELL CARDS & BULLET LINES */}
        <div className="bg-[#1C1A17] p-4 rounded-xl border border-[#3B332A]">
          <h3 className="text-lg font-serif font-bold text-[#E6C78A] mb-3">
            Spell Cards & Bullet Lines
          </h3>

          <div className="flex gap-2 border-b border-[#332C24] pb-2 mb-4 overflow-x-auto">
            {spellCardsList.map((sc, idx) => (
              <button
                key={sc.id || idx}
                type="button"
                onClick={() => setActiveScTab(idx)}
                className={`px-4 py-2 rounded-t-lg font-serif font-bold text-xs transition-all whitespace-nowrap ${
                  activeScTab === idx
                    ? 'bg-[#292217] text-[#E6C78A] border-t-2 border-[#C8A464]'
                    : 'bg-[#0D0C0B] text-[#9E917A] hover:text-[#EDE6D6]'
                }`}
              >
                {sc.name || sc.card_title || sc.title || `Spell Card ${idx + 1}`}
              </button>
            ))}
          </div>

          {activeSc && (
            <div className="flex flex-col gap-6">
              <SpellCardHeaderForm
                spellCard={activeSc}
                scIndex={activeScTab}
                effectDict={spellCardEffectDict}
                onChange={handleUpdateActiveScHeader}
              />

              <div className="flex flex-col gap-4">
                  {(activeSc.bullets || activeSc.bullet_lines || []).map((bullet, bIndex) => (
                    <div
                      key={bullet.id || bIndex}
                      className="bg-[#0D0C0B] p-4 rounded-xl border border-[#2E2821] flex flex-col gap-3"
                    >
                      {/* LIVE PREVIEW GIỐNG TRANG DETAIL */}
                      <div className="flex flex-col gap-1.5 pb-2 border-b border-[#26211B]">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#9E917A]">
                          Detail Card Preview (Line {bIndex + 1})
                        </span>
                        <BulletLineCard
                          bullet={bullet}
                          bIndex={bIndex}
                          effectMap={spellCardEffectMap}
                          effectDict={spellCardEffectDict}
                        />
                      </div>

                      {/* FORM CHỈNH SỬA CHỈ SỐ & LOẠI ĐẠN */}
                      <SpellCardBulletsForm
                        bullet={bullet}
                        bIndex={bIndex}
                        effectDict={spellCardEffectDict}
                        effectMap={spellCardEffectMap}
                        onChange={(updatedB) => handleUpdateBullet(bIndex, updatedB)}
                      />

                      {/* FORM CHỈNH SỬA PROPERTIES */}
                      <SpellCardPropertiesForm
                        bullet={bullet}
                        bIndex={bIndex}
                        effectDict={spellCardEffectDict}
                        onChange={(updatedB) => handleUpdateBullet(bIndex, updatedB)}
                      />
                    </div>
                  ))}
                </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default EditFriendDetail;