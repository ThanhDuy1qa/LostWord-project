import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { API_BASE_URL } from '../config/api';

export const useEditCharacter = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  
  const [formData, setFormData] = useState({
    name: '', rarity_code: '', universe: '', role: '', image_url: ''
  });
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  
  const [rarityList, setRarityList] = useState([]);
  const [allFriendsList, setAllFriendsList] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [l1Names, setL1Names] = useState([]); 
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [originalImageUrl, setOriginalImageUrl] = useState('');
  const [saveAction, setSaveAction] = useState('next'); 

  // 🌟 Phase 1: Lấy danh sách dùng chung 1 lần duy nhất khi mount
  useEffect(() => {
    const controller = new AbortController();

    const fetchInitData = async () => {
      try {
        const [friendsRes, rarityRes] = await Promise.all([
          axios.get(`${API_BASE_URL}/friends`, { signal: controller.signal }),
          axios.get(`${API_BASE_URL}/friends/rarities`, { signal: controller.signal })
        ]);

        const allFriends = friendsRes.data || [];
        setAllFriendsList(allFriends);
        setRarityList(rarityRes.data || []);

        const l1Chars = allFriends.filter(f => f.universe === 'L1').map(f => f.name);
        setL1Names([...new Set(l1Chars)]);
      } catch (error) {
        if (!axios.isCancel(error)) {
          setMessage('❌ Lỗi kết nối đến máy chủ.');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchInitData();
    return () => controller.abort();
  }, []);

  // 🌟 Phase 2: Cập nhật Form khi `id` hoặc `allFriendsList` thay đổi (Không fetch lại API)
  useEffect(() => {
    if (allFriendsList.length === 0) return;

    const index = allFriendsList.findIndex(f => String(f.friend_id) === String(id));
    setCurrentIndex(index);

    if (index !== -1) {
      const charToEdit = allFriendsList[index];
      setFormData({
        name: charToEdit.name || '',
        rarity_code: charToEdit.rarity_code || '',
        universe: charToEdit.universe || '',
        role: charToEdit.role || '',
        image_url: charToEdit.image_url || ''
      });
      setOriginalImageUrl(charToEdit.image_url || '');
    } else {
      setMessage('❌ Không tìm thấy nhân vật.');
    }
  }, [id, allFriendsList]);

  const handleNavigate = useCallback((direction) => {
    setMessage('');
    if (currentIndex === -1) return; 
    
    if (direction === 'prev' && currentIndex > 0) {
      navigate(`/edit-character/${allFriendsList[currentIndex - 1].friend_id}`);
    } else if (direction === 'next' && currentIndex < allFriendsList.length - 1) {
      navigate(`/edit-character/${allFriendsList[currentIndex + 1].friend_id}`);
    }
  }, [currentIndex, allFriendsList, navigate]);

  const handleChange = useCallback((e) => {
    const { name, value } = e.target;

    setFormData(prev => {
      const updated = { ...prev, [name]: value };

      if (name === 'name' || name === 'universe') {
        const cleanName = (name === 'name' ? value : prev.name).trim().replace(/\s+/g, '_');
        const cleanUniverse = (name === 'universe' ? value : prev.universe).trim().replace(/\s+/g, '_');

        if (cleanName && cleanUniverse) {
          updated.image_url = `/image/friend/${cleanName}_${cleanUniverse}`;
        } else if (cleanName) {
          updated.image_url = `/image/friend/${cleanName}`;
        }
      }
      return updated;
    });

    if (name === 'name') setShowSuggestions(value.trim().length > 0);
  }, []);

  const handleSelectName = useCallback((selectedName) => {
    setFormData(prev => {
      const cleanName = selectedName.trim().replace(/\s+/g, '_');
      const cleanUniverse = prev.universe ? prev.universe.trim().replace(/\s+/g, '_') : '';
      const newImageUrl = cleanUniverse ? `/image/friend/${cleanName}_${cleanUniverse}` : `/image/friend/${cleanName}`;

      return {
        ...prev,
        name: selectedName,
        image_url: newImageUrl
      };
    });
    setShowSuggestions(false);
  }, []);

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault();
    try {
      await axios.put(`${API_BASE_URL}/friends/${id}`, formData);
      setOriginalImageUrl(formData.image_url); 

      if (saveAction === 'next') {
        setMessage('✅ Lưu thành công! Đang qua nhân vật kế tiếp...');
        const timer = setTimeout(() => {
          if (currentIndex !== -1 && currentIndex < allFriendsList.length - 1) {
            navigate(`/edit-character/${allFriendsList[currentIndex + 1].friend_id}`);
          } else {
            navigate('/manage-characters');
          }
        }, 1000);
        return () => clearTimeout(timer);
      } else {
        setMessage('✅ Lưu thành công! Đang về trang quản lý...');
        const timer = setTimeout(() => navigate('/manage-characters'), 1000);
        return () => clearTimeout(timer);
      }
    } catch (error) {
      setMessage('❌ Có lỗi xảy ra khi lưu.');
    }
  }, [id, formData, saveAction, currentIndex, allFriendsList, navigate]);

  const filteredNames = useMemo(() => {
    if (!formData.name.trim()) return [];
    const term = formData.name.toLowerCase();
    return l1Names.filter(name => name.toLowerCase().includes(term));
  }, [l1Names, formData.name]);

  return {
    formData, message, loading, currentIndex, allFriendsList, showSuggestions,
    originalImageUrl, saveAction, filteredNames, rarityList,
    setSaveAction, setShowSuggestions, handleNavigate, handleChange, handleSelectName, handleSubmit, navigate
  };
};