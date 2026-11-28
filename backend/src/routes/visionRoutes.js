const express = require('express');
const router  = express.Router();
const { requireAiKey } = require('../middleware/requireAiKey');
const { authenticateToken } = require('../middleware/auth');
const visionController = require('../controllers/visionController');

// POST /api/vision/identify
router.post('/identify', authenticateToken, requireAiKey('GEMINI_API_KEY', 'AI product recognition'), visionController.identifyProduct);

module.exports = router;
