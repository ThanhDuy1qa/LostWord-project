import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { filterEffectsByContext } from '../utils/effectFilter';
import { buildStoryCardImageUrl } from '../utils/imageUtils';
import { storyCardService } from '../services/storyCardService';
import { validateStoryCardForm, applyEffectDefaults } from '../utils/storyCardFormUtils';

const localStoryCardModules = import.meta.glob('../data/scraped_cards.json', { eager: true });
const scrapedCards = localStoryCardModules['../data/scraped_cards.json']?.default || [];

const EMPTY_EFFECT = {
  effect_code: '', direction: 'UP', value: 1, target: 'SELF',
  duration: 1, role_lock: 'ALL', ui_group: '', tag: '', character_lock: '', luck_group: 0
};

const DEFAULT_FORM = {
  name: '', rarity: 5, type: '', image_url: ''
};

export const useAddStoryCard = () => {
  const [formData, setFormData] = useState(DEFAULT_FORM);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const [effectDict, setEffectDict] = useState([]);
  const [baseEffects, setBaseEffects] = useState([
    { ...EMPTY_EFFECT }, { ...EMPTY_EFFECT }, { ...EMPTY_EFFECT }
  ]);
  const [luckGroups, setLuckGroups] = useState([]);

  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [isRandomStat, setIsRandomStat] = useState(false);
  const [stat1, setStat1] = useState({ type: 'hp', value: 0, max_value: 0 });
  const [stat2, setStat2] = useState({ type: 'yang_atk', value: 0, max_value: 0 });


  useEffect(() => {
    const controller = new AbortController();

    storyCardService.getEffectDictionary(controller.signal)
      .then(data => setEffectDict(filterEffectsByContext(data || [], 'STORYCARD')))
      .catch(err => {
        if (!axios.isCancel(err)) console.error(err);
      });

    return () => controller.abort();
  }, []);

  const applyCardData = useCallback((matched) => {
  if (!matched) return false;

  setFormData(prev => ({
    ...prev,
    rarity: matched.rarity || prev.rarity,
    type: matched.type || prev.type
  }));

  if (matched.stat1) setStat1(matched.stat1);
  if (matched.stat2) setStat2(matched.stat2);

  if (matched.effects && matched.effects.length > 0) {
    let bases = matched.effects.map(eff => {
      const code = String(eff.effect_code || eff.code || '').trim().toUpperCase();
      const dictItem = effectDict.find(d => String(d.effect_code).toUpperCase() === code);
      return {
        ...EMPTY_EFFECT,
        ...eff,
        effect_code: code,
        ui_group: eff.ui_group || dictItem?.effect_group || '',
        value: eff.value !== undefined ? eff.value : 1,
        duration: eff.duration !== undefined ? eff.duration : 1,
        luck_group: 0
      };
    });

    while (bases.length < 3) bases.push({ ...EMPTY_EFFECT });
    setBaseEffects(bases);
  }
  return true;
}, [effectDict]);

  const handleNameChange = useCallback((value) => {
    setFormData(prev => ({
      ...prev,
      name: value,
      image_url: buildStoryCardImageUrl(value)
    }));

    if (value.trim().length > 0) {
      const term = value.trim().toLowerCase();
      const matches = scrapedCards.filter(c => c.name.toLowerCase().includes(term));
      setSuggestions(matches.slice(0, 8));
      setShowSuggestions(true);

      const exactMatch = scrapedCards.find(c => c.name.trim().toLowerCase() === term);
      if (exactMatch) applyCardData(exactMatch);
    } else {
      setSuggestions([]);
      setShowSuggestions(false);
    }
  }, [applyCardData]);

  const selectSuggestion = useCallback((card) => {
    setFormData(prev => ({
      ...prev,
      name: card.name,
      rarity: card.rarity || prev.rarity,
      type: card.type || prev.type,
      image_url: buildStoryCardImageUrl(card.name)
    }));
    setShowSuggestions(false);
    applyCardData(card);
  }, [applyCardData]);

  const handleChange = useCallback((e) => {
    const { name, value } = e.target;
    if (name === 'name') {
      handleNameChange(value);
    } else if (name === 'image_url') {
      setFormData(prev => ({ ...prev, image_url: buildStoryCardImageUrl(value) }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  }, [handleNameChange]);

  const addBaseEffect = useCallback(() => setBaseEffects(prev => [...prev, { ...EMPTY_EFFECT }]), []);
  const removeBaseEffect = useCallback((index) => setBaseEffects(prev => prev.filter((_, i) => i !== index)), []);

  const addLuckGroup = useCallback(() => setLuckGroups(prev => [...prev, [{ ...EMPTY_EFFECT }, { ...EMPTY_EFFECT }]]), []);
const removeLuckGroup = useCallback((groupIndex) => setLuckGroups(prev => prev.filter((_, i) => i !== groupIndex)), []);
  
  const handleBaseChange = useCallback((index, field, value) => {
    setBaseEffects((prev) =>
      prev.map((eff, i) => (i === index ? applyEffectDefaults(eff, field, value, effectDict) : eff))
    );
  }, [effectDict]);

  const handleLuckChange = useCallback((groupIndex, effectIndex, field, value) => {
    setLuckGroups((prev) =>
      prev.map((group, gIdx) =>
        gIdx !== groupIndex
          ? group
          : group.map((eff, eIdx) =>
              eIdx === effectIndex ? applyEffectDefaults(eff, field, value, effectDict) : eff
            )
      )
    );
  }, [effectDict]);

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();

    const validationErrors = validateStoryCardForm({
      formData,
      isRandomStat,
      stat1,
      stat2,
      baseEffects,
      luckGroups,
    });
    if (validationErrors.length > 0) {
      setMessage(`⚠️ ${validationErrors[0]}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    try {
      setLoading(true);
      const statsPayload = { is_random: isRandomStat };
      if (isRandomStat) {
        statsPayload.stat1 = { type: stat1.type, min: stat1.value, max: stat1.max_value };
        statsPayload.stat2 = { type: stat2.type, min: stat2.value, max: stat2.max_value };
      } else {
        statsPayload.normal_stats = { hp: 0, yin_atk: 0, yang_atk: 0, yin_def: 0, yang_def: 0, agility: 0 };
        statsPayload.normal_stats[stat1.type] = stat1.value || 0;
        statsPayload.normal_stats[stat2.type] = stat2.value || 0;
      }

      const allEffectsPayload = [
        ...baseEffects.map(e => ({ ...e, luck_group: 0 })),
        ...luckGroups.flatMap((group, index) => group.map(e => ({ ...e, luck_group: index + 1 })))
      ].filter(eff => eff.effect_code !== '');

      const payload = { ...formData, effects: allEffectsPayload, stats: statsPayload };
      await storyCardService.create(payload);

      setMessage('✅ Thêm Story Card thành công!');
      setFormData(DEFAULT_FORM);
      setBaseEffects([{ ...EMPTY_EFFECT }, { ...EMPTY_EFFECT }, { ...EMPTY_EFFECT }]);
      setLuckGroups([]);
      setStat1({ type: 'hp', value: 0, max_value: 0 });
      setStat2({ type: 'yang_atk', value: 0, max_value: 0 });

      const timer = setTimeout(() => setMessage(''), 3000);
      return () => clearTimeout(timer);
    } catch (error) {
      console.error(error);
      setMessage('❌ Có lỗi xảy ra khi thêm Story Card.');
    } finally {
      setLoading(false);
    }
  }, [formData, isRandomStat, stat1, stat2, baseEffects, luckGroups]);

  return {
    formData, message, loading, effectDict,
    isRandomStat, setIsRandomStat, stat1, setStat1, stat2, setStat2,
    baseEffects, addBaseEffect, removeBaseEffect, handleBaseChange,
    luckGroups, addLuckGroup, removeLuckGroup, handleLuckChange,
    suggestions, showSuggestions, setShowSuggestions, handleNameChange, selectSuggestion,
    handleChange, handleSubmit
  };
};