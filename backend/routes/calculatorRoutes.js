const express = require('express');
const router = express.Router();
const calculatorController = require('../controllers/calculatorController');

// Route cũ (Xếp hạng / Gợi ý)
router.get('/spellcard/:spellcardId', calculatorController.getSpellCardRecommendations);
router.get('/storycard/:storycardId', calculatorController.getStoryCardBestUsers);

// Route mới (Damage Calculator)
router.get('/damage/friend/:friendId', calculatorController.getFriendForDamageCalc);
router.get('/damage/default-storycard/:spellcardId', calculatorController.getDefaultStoryCardForSpell);
// (Tùy chọn) Nếu bạn muốn tính toán ở Backend thay vì tính realtime ở Frontend:
router.post('/damage/evaluate', calculatorController.evaluateDamage);
router.get('/damage/friends', calculatorController.getFriendsListForCalc);
router.get('/damage/storycards', calculatorController.getAllStoryCardsForCalc);
module.exports = router;
