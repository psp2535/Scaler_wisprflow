const express = require('express');
const router = express.Router();
const { authenticateToken, requireRetailer } = require('../middleware/auth');
const voice = require('../controllers/voiceKhataController');

// Bolo Khata - voice-first bookkeeping (works without any API key)
router.get('/status', voice.status);
router.use(authenticateToken, requireRetailer);
router.post('/parse', voice.parse);
router.post('/execute', voice.execute);
router.get('/tips', voice.tips);
router.get('/khata', voice.khata);
router.post('/proof', voice.saveProof);
router.get('/proof/:id', voice.getProof);

module.exports = router;
