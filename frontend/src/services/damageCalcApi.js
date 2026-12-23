import { API_BASE_URL } from '../config/api';

export async function fetchFriendForDamageCalc(friendId) {
  const res = await fetch(`${API_BASE_URL}/damage/friend/${friendId}`);
  if (!res.ok) throw new Error('Không thể tải dữ liệu nhân vật');
  return res.json();
}

export async function fetchDefaultStoryCard(spellcardId) {
  const res = await fetch(`${API_BASE_URL}/damage/default-storycard/${spellcardId}`);
  if (!res.ok) throw new Error('Không thể tải Story Card mặc định');
  return res.json();
}

export async function postEvaluateDamage(payload) {
  const res = await fetch(`${API_BASE_URL}/damage/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Lỗi tính toán sát thương');
  return res.json();
}