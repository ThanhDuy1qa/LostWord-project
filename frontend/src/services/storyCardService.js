import axios from 'axios';
import { API_BASE_URL } from '../config/api';

export const storyCardService = {
  // Lấy danh sách tất cả Story Cards
  getAll: (signal) => 
    axios.get(`${API_BASE_URL}/storycards`, { signal }).then(res => res.data),

  // Lấy thông tin 1 Story Card
  getById: (id, signal) => 
    axios.get(`${API_BASE_URL}/storycards/${id}`, { signal }).then(res => res.data),

  // Lấy chỉ số (Stats) của Story Card
  getStats: (id, signal) => 
    axios.get(`${API_BASE_URL}/storycards/${id}/stats`, { signal }).then(res => res.data),

  // Lấy hiệu ứng (Effects) của Story Card
  getEffects: (id, signal) => 
    axios.get(`${API_BASE_URL}/storycards/${id}/effects`, { signal }).then(res => res.data),

  // Lấy từ điển hiệu ứng dùng chung (cho cả StoryCard và Friend)
  getEffectDictionary: (signal) => 
    axios.get(`${API_BASE_URL}/storycards/dictionary/effects`, { signal }).then(res => res.data),

  // Lấy danh sách nhân vật (Friend + Spell Card: LW / AoE / ST) hưởng lợi nhất từ Story Card
  getBestUsers: (id, params = {}, signal) =>
    axios
      .get(`${API_BASE_URL}/storycards/${id}/best-users`, { params, signal })
      .then((res) => res.data),

  // Tạo mới Story Card
  create: (payload) => 
    axios.post(`${API_BASE_URL}/storycards`, payload).then(res => res.data),

  // Cập nhật Story Card
  update: (id, payload) => 
    axios.put(`${API_BASE_URL}/storycards/${id}`, payload).then(res => res.data),

  // Cập nhật thứ tự sắp xếp
  updateOrder: (id, sortOrder) => 
    axios.patch(`${API_BASE_URL}/storycards/${id}/order`, { sort_order: sortOrder }).then(res => res.data),

  // Xóa Story Card
  delete: (id) => 
    axios.delete(`${API_BASE_URL}/storycards/${id}`).then(res => res.data),
};