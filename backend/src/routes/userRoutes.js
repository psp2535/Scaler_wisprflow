/**
 * User Routes - API endpoints for user management
 * Protected routes with JWT authentication
 */

const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { authenticateToken } = require('../middleware/auth');
const { validateProfileUpdate } = require('../middleware/validation');

// All user routes require authentication
router.use(authenticateToken);

// There is no admin role, so a user may only read or change their own account.
const selfOnly = (req, res, next) => {
  if (String(req.params.id) !== String(req.user._id)) {
    return res.status(403).json({ success: false, message: 'You can only access your own account' });
  }
  next();
};
const noUserListing = (req, res) => res.status(403).json({ success: false, message: 'Listing all users is not allowed' });

// User routes
router.get('/', noUserListing);
router.get('/:id', selfOnly, userController.getUserById);
router.put('/:id', selfOnly, validateProfileUpdate, userController.updateUser);
router.delete('/:id', selfOnly, userController.deleteUser);

module.exports = router;
