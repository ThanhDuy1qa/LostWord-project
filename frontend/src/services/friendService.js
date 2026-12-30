import axios from 'axios';
import { API_BASE_URL } from '../config/api';

export const friendService = {
  // Lấy danh sách tất cả nhân vật
  getAll: (signal) => 
    axios.get(`${API_BASE_URL}/friends`, { signal }).then(res => res.data),

  getSearchIndex: (signal) =>
    axios.get(`${API_BASE_URL}/friends/search-index`, { signal }).then((res) => res.data),

  // Lấy danh sách độ hiếm (Rarities)
  getRarities: (signal) => 
    axios.get(`${API_BASE_URL}/friends/rarities`, { signal }).then(res => res.data),

  // Lấy thông tin cơ bản 1 nhân vật
  getById: (id, signal) => 
    axios.get(`${API_BASE_URL}/friends/${id}`, { signal }).then(res => res.data),

  // Lấy chi tiết chỉ số/kỹ năng 1 nhân vật
  getDetails: (id, signal) => 
    axios.get(`${API_BASE_URL}/friends/${id}/details`, { signal }).then(res => res.data),

  // Tạo mới nhân vật (ví dụ bản Rebirth)
  create: (payload) => 
    axios.post(`${API_BASE_URL}/friends`, payload).then(res => res.data),

  // Cập nhật thông tin cơ bản nhân vật
  updateBasic: (id, payload) => 
    axios.put(`${API_BASE_URL}/friends/${id}`, payload).then(res => res.data),

  // Cập nhật chi tiết chỉ số/kỹ năng nhân vật
  updateDetails: (id, payload) => 
    axios.put(`${API_BASE_URL}/friends/${id}/details`, payload).then(res => res.data),

  // Cập nhật thứ tự sắp xếp
  updateOrder: (id, sortOrder) => 
    axios.patch(`${API_BASE_URL}/friends/${id}/order`, { sort_order: sortOrder }).then(res => res.data),

  // Xóa nhân vật
  delete: (id) => 
    axios.delete(`${API_BASE_URL}/friends/${id}`).then(res => res.data),
};