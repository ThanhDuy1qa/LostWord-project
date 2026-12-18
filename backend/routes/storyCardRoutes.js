const express = require('express');
const router = express.Router();
const { 
  getAllStoryCards, addStoryCard, updateStoryCard, updateSortOrder, deleteStoryCard,
  getEffectDictionary, getStoryCardEffects, getStoryCardStats, getStoryCardById
} = require('../controllers/storyCardController');

// Destructuring đúng tên hàm và đúng tên file calculatorController
const { getStoryCardBestUsers } = require('../controllers/calculatorController');

// 1. CÁC ROUTE TĨNH PHẢI NẰM TRÊN CÙNG
router.get('/dictionary/effects', getEffectDictionary);
router.get('/', getAllStoryCards);
router.post('/', addStoryCard);

// 2. CÁC ROUTE CÓ BIẾN /:id NẰM BÊN DƯỚI
router.get('/:id', getStoryCardById);
router.get('/:id/effects', getStoryCardEffects);
router.get('/:id/stats', getStoryCardStats);
router.get('/:storycardId/best-users', getStoryCardBestUsers);
router.put('/:id', updateStoryCard);
router.patch('/:id/order', updateSortOrder);
router.delete('/:id', deleteStoryCard);

module.exports = router;
