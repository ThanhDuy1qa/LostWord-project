import { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import { friendService } from '../services/friendService';
import { buildFriendImageUrl } from '../utils/imageUtils';

const DEFAULT_FORM = {
  name: '',
  rarity_code: 'GENERAL',
  universe: 'L1',
  role: 'Attack',
  image_url: ''
};

export const useAddCharacter = () => {
  const [formData, setFormData] = useState(DEFAULT_FORM);
  const [message, setMessage] = useState('');
  const [rarityList, setRarityList] = useState([]);
  const [l1Names, setL1Names] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    const fetchData = async () => {
      try {
        const [friendsData, raritiesData] = await Promise.all([
          friendService.getAll(controller.signal),
          friendService.getRarities(controller.signal)
        ]);

        const l1Chars = (friendsData || [])
          .filter(f => f.universe === 'L1')
          .map(f => f.name);

        setL1Names([...new Set(l1Chars)]);
        setRarityList(raritiesData || []);
      } catch (error) {
        if (!axios.isCancel(error)) {
          console.error("Lỗi lấy dữ liệu từ DB:", error);
        }
      }
    };

    fetchData();
    return () => controller.abort();
  }, []);

  const handleChange = useCallback((e) => {
    const { name, value } = e.target;

    setFormData(prev => {
      const updated = { ...prev, [name]: value };
      if (name === 'name' || name === 'universe') {
        updated.image_url = buildFriendImageUrl(updated.name, updated.universe);
      }
      return updated;
    });

    if (name === 'name') {
      setShowSuggestions(value.trim().length > 0);
    }
  }, []);

  const handleSelectName = useCallback((selectedName) => {
    setFormData(prev => ({
      ...prev,
      name: selectedName,
      image_url: buildFriendImageUrl(selectedName, prev.universe)
    }));
    setShowSuggestions(false);
  }, []);

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();
    try {
      await friendService.create(formData);
      setMessage('✅ Thêm Nhân Vật thành công!');
      setFormData(DEFAULT_FORM);
      setShowSuggestions(false);
    } catch (error) {
      console.error("Lỗi thêm nhân vật:", error);
      setMessage('❌ Có lỗi xảy ra khi thêm nhân vật vào cơ sở dữ liệu.');
    }
  }, [formData]);

  const filteredNames = useMemo(() => {
    if (!formData.name.trim()) return [];
    const term = formData.name.toLowerCase();
    return l1Names.filter(name => name.toLowerCase().includes(term));
  }, [l1Names, formData.name]);

  return { 
    formData, message, showSuggestions, filteredNames, rarityList,
    setShowSuggestions, handleChange, handleSelectName, handleSubmit 
  };
};