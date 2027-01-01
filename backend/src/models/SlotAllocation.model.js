import mongoose from 'mongoose';

const slotAllocationSchema = new mongoose.Schema(
  {
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resource',
      required: true,
    },
    slotKey: {
      type: String,
      required: true, // Canonical UTC slot timestamp e.g. 2026-12-28T10:00Z
    },
    maxCapacity: {
      type: Number,
      required: true,
      min: 1,
    },
    bookedUnits: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
  },
  { timestamps: true }
);

slotAllocationSchema.index({ resourceId: 1, slotKey: 1 }, { unique: true });

export const SlotAllocation = mongoose.model('SlotAllocation', slotAllocationSchema);
