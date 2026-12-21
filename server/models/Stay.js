import mongoose from "mongoose";

const staySchema = new mongoose.Schema(
  {
    id: { type: Number, required: true, unique: true },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    publicationStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      required: true,
    },
    propertyName: { type: String, required: true, unique: true, trim: true },
    city: { type: String, required: true, trim: true },
    locality: { type: String, required: true, trim: true },
    subLocality: { type: String, default: null, trim: true },
    fullAddress: { type: String, required: true, trim: true },
    accommodationType: { type: String, required: true, trim: true },
    genderPreference: { type: String, default: null, trim: true },
    monthlyRent: { type: Number, default: null, min: 0 },
    sharingOptions: { type: [String], default: [] },
    amenities: { type: [String], default: [] },
    foodAvailability: { type: String, default: null, trim: true },
    contactNumber: { type: String, default: null, trim: true },
    images: { type: [String], default: [] },
    rating: { type: Number, default: null, min: 0, max: 5 },
    reviewCount: { type: Number, default: null, min: 0 },
    latitude: { type: Number, default: null, min: -90, max: 90 },
    longitude: { type: Number, default: null, min: -180, max: 180 },
    listingSource: { type: String, required: true, trim: true },
    isVerified: { type: Boolean, default: false },
    locationAccuracy: {
      type: String,
      enum: ["address", "approximate"],
      default: null,
    },
  },
  { timestamps: true }
);

staySchema.index({ city: 1, locality: 1, subLocality: 1 });
staySchema.index({ ownerId: 1, publicationStatus: 1 });
staySchema.index({ publicationStatus: 1, city: 1, locality: 1 });

export const Stay =
  mongoose.models.Stay || mongoose.model("Stay", staySchema);
