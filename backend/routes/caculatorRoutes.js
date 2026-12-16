const express = require('express');
const router = express.Router();
const caculatorController = require('../controllers/caculatorController');

router.get('/spellcard/:spellcardId', caculatorController.getSpellCardRecommendations);
router.get('/storycard/:storycardId', caculatorController.getStoryCardBestUsers);

module.exports = router;