import mongoose from 'mongoose';

const sportsCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    iconKey: {
      type: String,
      trim: true,
      default: 'sport',
    },
    bannerImage: {
      type: String,
      trim: true,
      default: '',
    },
    displayOrder: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

sportsCategorySchema.index({ isActive: 1, displayOrder: 1 });

export const SportsCategory = mongoose.model('SportsCategory', sportsCategorySchema);
