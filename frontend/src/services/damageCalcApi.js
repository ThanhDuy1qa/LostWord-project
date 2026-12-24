import { API_BASE_URL } from '../config/api';

// Đổi '/calculator' nếu trong server.js bạn mount route này với tên khác
const BASE_URL = `${API_BASE_URL}/calculator`;

export async function fetchFriendsListForCalc() {
  const res = await fetch(`${BASE_URL}/damage/friends`);
  if (!res.ok) throw new Error(`HTTP ${res.status}: Không thể tải danh sách nhân vật`);
  return res.json();
}

export async function fetchFriendForDamageCalc(friendId) {
  const res = await fetch(`${BASE_URL}/damage/friend/${friendId}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}: Không thể tải dữ liệu nhân vật`);
  return res.json();
}

export async function fetchDefaultStoryCard(spellcardId) {
  const res = await fetch(`${BASE_URL}/damage/default-storycard/${spellcardId}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}: Không thể tải Story Card mặc định`);
  return res.json();
}

export async function postEvaluateDamage(payload) {
  const res = await fetch(`${BASE_URL}/damage/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: Lỗi tính toán sát thương`);
  return res.json();
}
export async function fetchAllStoryCardsForCalc() {
  const res = await fetch(`${BASE_URL}/damage/storycards`);
  if (!res.ok) throw new Error(`HTTP ${res.status}: Không thể tải danh sách Story Card`);
  return res.json();
}