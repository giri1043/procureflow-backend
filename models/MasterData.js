const mongoose = require('mongoose');

const MasterDataSchema = new mongoose.Schema({
  category: {
    type: String,
    required: true,
    trim: true,
  },
  label: {
    type: String,
    required: true,
    trim: true,
  },
  value: {
    type: String,
    required: true,
    trim: true,
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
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

MasterDataSchema.index({ category: 1, value: 1 }, { unique: true });

module.exports = mongoose.model('MasterData', MasterDataSchema);
