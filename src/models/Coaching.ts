import mongoose, { Schema } from "mongoose";

const DimensionSchema = new Schema(
  {
    name: { type: String, required: true },
    score: { type: Number, min: 1, max: 5, required: true },
    note: { type: String, default: "" },
  },
  { _id: false },
);

const CoachingSchema = new Schema(
  {
    coachingId: { type: String, required: true, unique: true, index: true },
    callId: { type: String, required: true, index: true },
    rep: { type: String, required: true },
    overallScore: { type: Number, min: 1, max: 5, required: true },
    dimensions: { type: [DimensionSchema], default: [] },
    note: { type: String, default: "" },
  },
  { timestamps: true },
);

export const Coaching =
  mongoose.models.Coaching || mongoose.model("Coaching", CoachingSchema);
