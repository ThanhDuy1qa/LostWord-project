import { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config/api';

const DEFAULT_FORM = {
  name: '',
  rarity_code: 'GENERAL',
  universe: 'L1',
  role: 'Attack',
  image_url: '/image/friend/'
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
        const [friendRes, rarityRes] = await Promise.all([
          axios.get(`${API_BASE_URL}/friends`, { signal: controller.signal }),
          axios.get(`${API_BASE_URL}/friends/rarities`, { signal: controller.signal })
        ]);

        const l1Chars = friendRes.data
          .filter(f => f.universe === 'L1')
          .map(f => f.name);

        setL1Names([...new Set(l1Chars)]);
        setRarityList(rarityRes.data || []);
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
      if (name === 'name') {
        const cleanName = value.trim().replace(/\s+/g, '_');
        updated.image_url = cleanName ? `/image/friend/${cleanName}` : '/image/friend/';
      }
      return updated;
    });

    if (name === 'name') {
      setShowSuggestions(value.trim().length > 0);
    }
  }, []);

  const handleSelectName = useCallback((selectedName) => {
    const cleanName = selectedName.trim().replace(/\s+/g, '_');
    setFormData(prev => ({
      ...prev,
      name: selectedName,
      image_url: `/image/friend/${cleanName}`
    }));
    setShowSuggestions(false);
  }, []);

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API_BASE_URL}/friends`, formData);
      setMessage('✅ Thêm Nhân Vật thành công!');
      setFormData(DEFAULT_FORM);
      setShowSuggestions(false);
    } catch (error) {
      console.error("Lỗi thêm nhân vật:", error);
      setMessage('❌ Có lỗi xảy ra khi thêm nhân vật vào cơ sở dữ liệu.');
    }
  }, [formData]);

  // 🌟 Memoize kết quả lọc danh sách tên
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