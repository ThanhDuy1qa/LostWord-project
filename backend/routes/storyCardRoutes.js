const express = require('express');
const router = express.Router();
const { adminOnly } = require('../middleware/adminOnly');
const { 
  getAllStoryCards, addStoryCard, updateStoryCard, updateSortOrder, deleteStoryCard,
  getEffectDictionary, getStoryCardEffects, getStoryCardStats, getStoryCardById
} = require('../controllers/storyCardController');

const { getStoryCardBestUsers } = require('../controllers/calculatorController');

// --- CÁC API CÔNG KHAI (READ-ONLY) ---
router.get('/dictionary/effects', getEffectDictionary);
router.get('/', getAllStoryCards);
router.get('/:id', getStoryCardById);
router.get('/:id/effects', getStoryCardEffects);
router.get('/:id/stats', getStoryCardStats);
router.get('/:storycardId/best-users', getStoryCardBestUsers);

// --- CÁC API QUẢN TRỊ (Chỉ chạy khi ENABLE_ADMIN_API=true) ---
router.post('/', adminOnly, addStoryCard);
router.put('/:id', adminOnly, updateStoryCard);
router.patch('/:id/order', adminOnly, updateSortOrder);
router.delete('/:id', adminOnly, deleteStoryCard);

module.exports = router;