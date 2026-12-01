import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import scrapedCards from '../data/scraped_cards.json';
import { sanitizePathString } from '../utils/pathSanitizer';
import { API_BASE_URL } from '../config/api';
import { filterEffectsByContext } from '../utils/effectFilter';

const EMPTY_EFFECT = { 
  effect_code: '', direction: 'UP', value: 1, target: 'SELF', 
  duration: 1, role_lock: 'ALL', ui_group: '', tag: '', character_lock: '', luck_group: 0 
};

export const useEditStoryCard = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  
  const [formData, setFormData] = useState({ name: '', rarity: 5, type: '', image_url: '' });
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  
  const [allCardsList, setAllCardsList] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [originalImageUrl, setOriginalImageUrl] = useState('');
  const [saveAction, setSaveAction] = useState('stay'); 

  const [effectDict, setEffectDict] = useState([]); 
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [baseEffects, setBaseEffects] = useState([]); 
  const [luckGroups, setLuckGroups] = useState([]);   

  const [isRandomStat, setIsRandomStat] = useState(false);
  const [randomRange, setRandomRange] = useState({ min: 0, max: 0 });
  const [stat1, setStat1] = useState({ type: 'hp', value: 0 });
  const [stat2, setStat2] = useState({ type: 'yang_atk', value: 0 });

  // Phase 1: Lấy Từ điển hiệu ứng & Danh sách Thẻ dùng chung
  useEffect(() => {
    const controller = new AbortController();

    const fetchInitData = async () => {
      try {
        const [dictRes, cardsRes] = await Promise.all([
          axios.get(`${API_BASE_URL}/storycards/dictionary/effects`, { signal: controller.signal }),
          axios.get(`${API_BASE_URL}/storycards`, { signal: controller.signal })
        ]);
        setEffectDict(filterEffectsByContext(dictRes.data || [], 'STORYCARD'));
        setAllCardsList(cardsRes.data || []);
      } catch (err) {
        if (!axios.isCancel(err)) console.error(err);
      }
    };

    fetchInitData();
    return () => controller.abort();
  }, []);

  // 🌟 Phase 2: Sửa lỗi Crash - Gọi đủ 2 API lấy Effects và Stats theo `id`
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();

    const fetchCardDetail = async () => {
      try {
        setLoading(true);
        const [effectsRes, statsRes] = await Promise.all([
          axios.get(`${API_BASE_URL}/storycards/${id}/effects`, { signal: controller.signal }),
          axios.get(`${API_BASE_URL}/storycards/${id}/stats`, { signal: controller.signal })
        ]);

        const index = allCardsList.findIndex(c => String(c.storycard_id) === String(id));
        setCurrentIndex(index);

        if (index !== -1) {
          const cardToEdit = allCardsList[index];
          setFormData({ name: cardToEdit.name, rarity: cardToEdit.rarity, type: cardToEdit.type, image_url: cardToEdit.image_url });
          setOriginalImageUrl(cardToEdit.image_url);
        }

        // Xử lý Effects
        if (effectsRes.data && effectsRes.data.length > 0) {
          let bases = effectsRes.data.filter(e => e.luck_group === 0 || !e.luck_group);
          const lucks = effectsRes.data.filter(e => e.luck_group > 0);
          while (bases.length < 3) bases.push({ ...EMPTY_EFFECT });
          setBaseEffects(bases);

          const grouped = [];
          lucks.forEach(eff => {
            const groupIndex = eff.luck_group - 1; 
            if (!grouped[groupIndex]) grouped[groupIndex] = [];
            grouped[groupIndex].push(eff);
          });
          setLuckGroups(grouped.filter(Boolean));
        } else {
          setBaseEffects([{ ...EMPTY_EFFECT }, { ...EMPTY_EFFECT }, { ...EMPTY_EFFECT }]);
          setLuckGroups([]);
        }

        // Xử lý Stats an toàn
        if (statsRes.data && statsRes.data.data) {
          const isRand = statsRes.data.is_random;
          const dbData = statsRes.data.data;
          setIsRandomStat(isRand);
          
          if (isRand) {
            setStat1({ type: dbData.stat1_type || 'hp', value: dbData.stat1_min || 0, max_value: dbData.stat1_max || 0 });
            setStat2({ type: dbData.stat2_type || 'yang_atk', value: dbData.stat2_min || 0, max_value: dbData.stat2_max || 0 });
          } else {
            const activeStats = [];
            ['hp', 'yin_atk', 'yang_atk', 'yin_def', 'yang_def', 'agility'].forEach(key => {
              if (dbData[key] > 0 || dbData[key] < 0) activeStats.push({ type: key, value: dbData[key], max_value: 0 });
            });
            setStat1(activeStats[0] || { type: 'hp', value: 0, max_value: 0 });
            setStat2(activeStats[1] || { type: 'yang_atk', value: 0, max_value: 0 });
          }
        } else {
          setIsRandomStat(false); 
          setStat1({ type: 'hp', value: 0, max_value: 0 }); 
          setStat2({ type: 'yang_atk', value: 0, max_value: 0 });
        }

      } catch (error) {
        if (!axios.isCancel(error)) setMessage('❌ Lỗi kết nối khi tải thẻ.');
      } finally {
        setLoading(false);
      }
    };

    fetchCardDetail();
    return () => controller.abort();
  }, [id, allCardsList]);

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
      let bases = matched.effects.map(eff => ({
        ...EMPTY_EFFECT,
        ...eff,
        value: eff.value !== undefined ? eff.value : 1,
        duration: eff.duration !== undefined ? eff.duration : 1,
        luck_group: 0
      }));

      while (bases.length < 3) bases.push({ ...EMPTY_EFFECT });
      setBaseEffects(bases);
    }
    return true;
  }, []);

  const handleNameChange = useCallback((value) => {
    const safeFileName = sanitizePathString(value.trim().replace(/\s+/g, '_'));

    setFormData(prev => ({ 
      ...prev, 
      name: value, 
      image_url: `/image/storycard/${safeFileName}` 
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
    const safeFileName = sanitizePathString(card.name.trim().replace(/\s+/g, '_'));
    setFormData(prev => ({
      ...prev,
      name: card.name,
      rarity: card.rarity || prev.rarity,
      type: card.type || prev.type,
      image_url: `/image/storycard/${safeFileName}`
    }));
    setShowSuggestions(false);
    applyCardData(card); 
  }, [applyCardData]);

  const handleNavigate = useCallback((direction) => {
    setMessage('');
    if (currentIndex === -1) return; 
    if (direction === 'prev' && currentIndex > 0) navigate(`/edit-storycard/${allCardsList[currentIndex - 1].storycard_id}`);
    else if (direction === 'next' && currentIndex < allCardsList.length - 1) navigate(`/edit-storycard/${allCardsList[currentIndex + 1].storycard_id}`);
  }, [currentIndex, allCardsList, navigate]);

  const handleChange = useCallback((e) => {
    const { name, value } = e.target;
    if (name === 'name') {
      handleNameChange(value);
    } else if (name === 'image_url') {
      const rawFileName = value.split('/').pop().replace(/\.webp$/i, '');
      const safeFileName = sanitizePathString(rawFileName.trim().replace(/\s+/g, '_'));
      setFormData(prev => ({ ...prev, image_url: `/image/storycard/${safeFileName}` }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  }, [handleNameChange]);

  const addBaseEffect = useCallback(() => setBaseEffects(prev => [...prev, { ...EMPTY_EFFECT }]), []);
  const removeBaseEffect = useCallback((index) => setBaseEffects(prev => prev.filter((_, i) => i !== index)), []);

  const handleBaseChange = useCallback((index, field, value) => {
    setBaseEffects(prev => prev.map((eff, i) => {
      if (i !== index) return eff;
      const updated = { ...eff };

      if (field === 'ui_group') { 
        updated.ui_group = value; 
        updated.effect_code = ''; 
      } else if (field === 'effect_code') {
        updated.effect_code = value;
        const dictItem = effectDict.find(d => d.effect_code === value);
        if (dictItem) {
          updated.ui_group = dictItem.effect_group;
          if (dictItem.effect_group === 'Bullet Modifier' || dictItem.effect_group === 'Elemental Modifier') {
            updated.value = 50; updated.duration = 1;
          }
        }
      } else {
        updated[field] = value;
      }
      return updated;
    }));
  }, [effectDict]);

  const addLuckGroup = useCallback(() => setLuckGroups(prev => [...prev, [{ ...EMPTY_EFFECT }, { ...EMPTY_EFFECT }]]), []);
  const removeLuckGroup = useCallback((groupIndex) => setLuckGroups(prev => prev.filter((_, i) => i !== groupIndex)), []);

  const handleLuckChange = useCallback((groupIndex, effectIndex, field, value) => {
    setLuckGroups(prev => prev.map((group, gIdx) => {
      if (gIdx !== groupIndex) return group;
      return group.map((eff, eIdx) => {
        if (eIdx !== effectIndex) return eff;
        const updated = { ...eff };

        if (field === 'ui_group') { 
          updated.ui_group = value; 
          updated.effect_code = ''; 
        } else if (field === 'effect_code') {
          updated.effect_code = value;
          const dictItem = effectDict.find(d => d.effect_code === value);
          if (dictItem) {
            updated.ui_group = dictItem.effect_group;
            if (dictItem.effect_group === 'Bullet Modifier' || dictItem.effect_group === 'Elemental Modifier') {
              updated.value = 50; updated.duration = 1;
            }
          }
        } else {
          updated[field] = value;
        }
        return updated;
      });
    }));
  }, [effectDict]);

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();
    try {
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
        ...baseEffects.map(e => ({...e, luck_group: 0})),
        ...luckGroups.flatMap((group, index) => group.map(e => ({...e, luck_group: index + 1}))) 
      ].filter(eff => eff.effect_code !== '');

      const payload = { ...formData, effects: allEffectsPayload, stats: statsPayload };
      await axios.put(`${API_BASE_URL}/storycards/${id}`, payload);
      
      setOriginalImageUrl(formData.image_url); 
      if (saveAction === 'next') {
        setMessage('✅ Lưu thành công! Đang qua thẻ kế tiếp...');
        const timer = setTimeout(() => {
          if (currentIndex !== -1 && currentIndex < allCardsList.length - 1) navigate(`/edit-storycard/${allCardsList[currentIndex + 1].storycard_id}`);
          else navigate('/manage-storycards');
        }, 1000);
        return () => clearTimeout(timer);
      } else if (saveAction === 'list') {
        setMessage('✅ Lưu thành công! Đang về trang quản lý...');
        const timer = setTimeout(() => navigate('/manage-storycards'), 1000);
        return () => clearTimeout(timer);
      } else { 
        setMessage('✅ Lưu thành công!'); 
        const timer = setTimeout(() => setMessage(''), 3000); 
        return () => clearTimeout(timer);
      }
    } catch (error) { 
      setMessage('❌ Có lỗi xảy ra khi lưu.'); 
    }
  }, [id, formData, isRandomStat, stat1, stat2, baseEffects, luckGroups, saveAction, currentIndex, allCardsList, navigate]);

  return {
    formData, message, loading, currentIndex, allCardsList, originalImageUrl, saveAction, setSaveAction, 
    handleNavigate, handleChange, handleSubmit, navigate, effectDict,
    isRandomStat, setIsRandomStat, randomRange, setRandomRange, stat1, setStat1, stat2, setStat2,
    baseEffects, addBaseEffect, removeBaseEffect, handleBaseChange,
    luckGroups, addLuckGroup, removeLuckGroup, handleLuckChange,
    suggestions, showSuggestions, setShowSuggestions, handleNameChange, selectSuggestion
  };
};