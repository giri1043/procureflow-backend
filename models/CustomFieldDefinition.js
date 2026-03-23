const mongoose = require('mongoose');

const CustomFieldDefinitionSchema = new mongoose.Schema({
  entityType: {
    type: String,
    required: true,
    trim: true,
  },
  fieldName: {
    type: String,
    required: true,
    trim: true,
  },
  label: {
    type: String,
    required: true,
    trim: true,
  },
  fieldType: {
    type: String,
    required: true,
    trim: true,
  },
  options: [String], // Only for fieldType: 'select'
  required: {
    type: Boolean,
    default: false,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('CustomFieldDefinition', CustomFieldDefinitionSchema);
