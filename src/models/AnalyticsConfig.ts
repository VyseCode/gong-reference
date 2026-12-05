import mongoose, { Schema } from "mongoose";

const AnalyticsConfigSchema = new Schema(
  {
    configId: { type: String, required: true, unique: true },
    windowDays: { type: Number, min: 7, max: 180, default: 30 },
    stageWeights: {
      type: Schema.Types.Mixed,
      default: { Discovery: 0.15, Evaluation: 0.3, Proposal: 0.5, Negotiation: 0.7, "Closed won": 1 },
    },
  },
  { timestamps: true },
);

export const AnalyticsConfig =
  mongoose.models.AnalyticsConfig ||
  mongoose.model("AnalyticsConfig", AnalyticsConfigSchema);
