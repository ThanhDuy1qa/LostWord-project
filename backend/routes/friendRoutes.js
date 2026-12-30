const express = require('express');
const router = express.Router();
const { adminOnly } = require('../middleware/adminOnly');
const { 
  getAllFriends, 
  addFriend, 
  updateSortOrder, 
  updateFriend, 
  deleteFriend, 
  getRarities,
  getFriendSuggestions,
  getFriendJsonData,
  getFriendById,
  updateFriendDetails,
  getBulletPropertiesDict,
  getFriendsSearchIndex
} = require('../controllers/friendController');

// --- CÁC API CÔNG KHAI (READ-ONLY) ---
router.get('/', getAllFriends);
router.get('/rarities', getRarities);
router.get('/bullet-properties-dict', getBulletPropertiesDict);
router.get('/suggestions', getFriendSuggestions);
router.get('/search-index', getFriendsSearchIndex);


router.get('/:id/details', getFriendById);
router.get('/:id', getFriendById);

// --- CÁC API QUẢN TRỊ (Chỉ chạy khi ENABLE_ADMIN_API=true) ---
router.get('/json/:filename', adminOnly, getFriendJsonData);
router.post('/', adminOnly, addFriend);
router.put('/:id/details', adminOnly, updateFriendDetails);
router.post('/:id/save', adminOnly, updateFriendDetails);
router.put('/:id', adminOnly, updateFriend); 
router.patch('/:id/order', adminOnly, updateSortOrder);
router.delete('/:id', adminOnly, deleteFriend);

module.exports = router;