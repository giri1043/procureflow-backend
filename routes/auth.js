const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const { body, validationResult } = require('express-validator');

// Validation middleware
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array().map(err => ({ field: err.param, message: err.msg })) });
  }
  next();
};

// @desc    Register user
// @route   POST /api/auth/signup
// @access  Public
router.post('/signup', [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  validate
], async (req, res) => {
  const { name, email, username, password, role, employeeId, departmentId, phone } = req.body;

  try {
    // Check if email already exists
    let userByEmail = await User.findOne({ email });
    if (userByEmail) {
      return res.status(400).json({ message: 'Email already exists' });
    }

    const finalUsername = username || email.split('@')[0];
    let userByUsername = await User.findOne({ username: finalUsername });
    if (userByUsername) {
      return res.status(400).json({ message: 'Username already exists' });
    }

    if (employeeId) {
      let userById = await User.findOne({ employeeId });
      if (userById) {
        return res.status(400).json({ message: 'Employee ID already exists' });
      }
    }

    // Role normalization to match enum
    const validRoles = ['SuperAdmin', 'Admin', 'FinanceAdmin', 'ProcurementManager', 'Requester', 'Approver', 'Employee', 'Director', 'CEO', 'ProjectManager', 'StoreKeeper', 'DepartmentHead'];
    let normalizedRole = role || 'Employee';
    
    const match = validRoles.find(r => r.toLowerCase() === normalizedRole.toLowerCase());
    if (match) {
      normalizedRole = match;
    }

    const status = normalizedRole === 'Employee' ? 'pending' : 'approved';

    const user = new User({
      name,
      email,
      username: finalUsername,
      password,
      role: normalizedRole,
      employeeId,
      departmentId,
      phone,
      status,
    });

    await user.save();

    if (status === 'pending') {
      return res.status(201).json({ 
        message: 'Signup request submitted. Access will be granted after approval.',
        status: 'pending' 
      });
    }

    const payload = {
      user: {
        id: user.id,
        role: user.role,
        departmentId: user.departmentId,
        status: user.status,
      },
    };

    jwt.sign(
      payload,
      process.env.JWT_SECRET,
      { expiresIn: '24h' },
      (err, token) => {
        if (err) {
          console.error('JWT Signing Error:', err);
          return res.status(500).json({ message: 'Error signing token' });
        }
        res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, employeeId: user.employeeId, departmentId: user.departmentId } });
      }
    );
  } catch (err) {
    console.error('Signup Error:', err);
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

// @desc    Authenticate user & get token
// @route   POST /api/auth/login
// @access  Public
router.post('/login', [
  body('email').isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').exists().withMessage('Password is required'),
  validate
], async (req, res) => {
  const { email, password } = req.body;

  try {
    let user = await User.findOne({ email });

    if (!user) {
      return res.status(400).json({ message: 'Invalid Credentials' });
    }

    const isMatch = await user.matchPassword(password);

    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid Credentials' });
    }

    if (user.status !== 'approved') {
      return res.status(403).json({ message: 'Your account is pending approval or has been rejected.' });
    }

    const payload = {
      user: {
        id: user.id,
        role: user.role,
        departmentId: user.departmentId,
        status: user.status,
      },
    };

    jwt.sign(
      payload,
      process.env.JWT_SECRET,
      { expiresIn: '24h' },
      (err, token) => {
        if (err) {
          console.error('JWT Signing Error:', err);
          return res.status(500).json({ message: 'Error signing token' });
        }
        res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, employeeId: user.employeeId, departmentId: user.departmentId, status: user.status } });
      }
    );
  } catch (err) {
    console.error('Login Error:', err);
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

// @desc    Get current user
// @route   GET /api/auth/me
// @access  Private
const protect = require('../middleware/auth');
router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json(user);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

module.exports = router;
