import mongoose from "mongoose";

const ItemCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      unique: true,
      lowercase: true,
    },
    displayName: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: String,
      trim: true,
    },
    updatedBy: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true }
);

ItemCategorySchema.index({ isActive: 1 });

const ItemCategory = mongoose.model("ItemCategory", ItemCategorySchema);
export default ItemCategory;
