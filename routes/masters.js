const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const MasterData = require('../models/MasterData');
const CustomFieldDefinition = require('../models/CustomFieldDefinition');

const { body, param, query, validationResult } = require('express-validator');

// Validation middleware
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array().map(err => ({ field: err.param, message: err.msg })) });
  }
  next();
};

// --- Master Data Routes ---

// @route   GET /api/masters/data
// @desc    Get all master data or by category
router.get('/data', [
  query('category').optional().trim().isString(),
  validate
], async (req, res) => {
  try {
    const { category } = req.query;
    const queryObj = { isActive: true };
    if (category) queryObj.category = category;
    
    const data = await MasterData.find(queryObj).sort({ category: 1, label: 1 });
    res.json(data || []);
  } catch (err) {
    console.error('Error in GET /api/masters/data:', err);
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

// @route   POST /api/masters/data
// @desc    Add new master data entry
router.post('/data', [
  auth,
  body('category').trim().notEmpty().withMessage('Category is required'),
  body('label').trim().notEmpty().withMessage('Label is required'),
  body('value').trim().notEmpty().withMessage('Value is required'),
  validate
], async (req, res) => {
  const { category, label, value, metadata } = req.body;
  try {
    const idempotencyKey = req.header('x-idempotency-key');
    let entry = await MasterData.findOne({ category, value });
    if (entry) return res.status(400).json({ msg: 'Entry already exists' });

    entry = new MasterData({ category, label, value, metadata });
    await entry.save();
    res.json(entry);
  } catch (err) {
    console.error('Error in POST /api/masters/data:', err);
    res.status(500).send('Internal Server Error');
  }
});

// @route   DELETE /api/masters/data/:id
// @desc    Delete (deactivate) master data entry
router.delete('/data/:id', [
  auth,
  param('id').isMongoId().withMessage('Invalid ID'),
  validate
], async (req, res) => {
  try {
    const entry = await MasterData.findById(req.params.id);
    if (!entry) return res.status(404).json({ msg: 'Entry not found' });
    
    entry.isActive = false;
    await entry.save();
    res.json({ msg: 'Entry removed' });
  } catch (err) {
    console.error('Error in DELETE /api/masters/data:', err);
    res.status(500).send('Internal Server Error');
  }
});

// --- Custom Field Routes ---

// @route   GET /api/masters/custom-fields
// @desc    Get all custom field definitions or by entity
router.get('/custom-fields', [
  query('entityType').optional().trim().isString(),
  validate
], async (req, res) => {
  try {
    const { entityType } = req.query;
    const queryObj = { isActive: true };
    if (entityType) queryObj.entityType = entityType;
    
    const fields = await CustomFieldDefinition.find(queryObj);
    res.json(fields || []);
  } catch (err) {
    console.error('Error in GET /api/masters/custom-fields:', err);
    res.status(500).json({ message: 'Internal Server Error' });
  }
});

// @route   POST /api/masters/custom-fields
// @desc    Add new custom field definition
router.post('/custom-fields', [
  auth,
  body('entityType').trim().notEmpty(),
  body('fieldName').trim().notEmpty(),
  body('label').trim().notEmpty(),
  body('fieldType').trim().notEmpty(),
  validate
], async (req, res) => {
  try {
    const field = new CustomFieldDefinition(req.body);
    await field.save();
    res.json(field);
  } catch (err) {
    console.error('Error in POST /api/masters/custom-fields:', err);
    res.status(500).send('Internal Server Error');
  }
});

// @route   DELETE /api/masters/custom-fields/:id
// @desc    Delete custom field definition
router.delete('/custom-fields/:id', auth, async (req, res) => {
  try {
    const field = await CustomFieldDefinition.findById(req.params.id);
    if (!field) return res.status(404).json({ msg: 'Field not found' });
    
    field.isActive = false;
    await field.save();
    res.json({ msg: 'Field removed' });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

module.exports = router;
