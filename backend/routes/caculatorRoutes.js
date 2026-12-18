const express = require('express');
const router = express.Router();
const calculatorController = require('../controllers/calculatorController');

router.get('/spellcard/:spellcardId', calculatorController.getSpellCardRecommendations);
router.get('/storycard/:storycardId', calculatorController.getStoryCardBestUsers);

module.exports = router;