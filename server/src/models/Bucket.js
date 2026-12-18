import mongoose from 'mongoose';

const bucketSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Bucket name is required.'],
      trim: true,
      minlength: [2, 'Bucket name must be at least 2 characters.'],
      maxlength: [80, 'Bucket name must be at most 80 characters.'],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [240, 'Description must be at most 240 characters.'],
      default: '',
    },
    targetUrl: {
      type: String,
      trim: true,
      maxlength: [2048, 'Target URL must be at most 2048 characters.'],
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

export const Bucket = mongoose.model('Bucket', bucketSchema);
