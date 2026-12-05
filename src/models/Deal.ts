import mongoose, { Schema } from "mongoose";

const DealSchema = new Schema(
  {
    dealId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    account: { type: String, required: true, unique: true },
    owner: { type: String, required: true },
    amount: { type: Number, required: true },
    stage: {
      type: String,
      enum: ["Discovery", "Evaluation", "Proposal", "Negotiation", "Closed won"],
      required: true,
    },
    closeDate: { type: Date, required: true },
    health: { type: String, enum: ["On track", "At risk", "Needs attention"], required: true },
    risks: { type: [String], default: [] },
    nextStep: { type: String, default: "" },
    callIds: { type: [String], default: [] },
    timeline: [
      {
        date: { type: Date, required: true },
        label: { type: String, required: true },
        detail: { type: String, required: true },
      },
    ],
  },
  { timestamps: true },
);

export const Deal =
  mongoose.models.Deal || mongoose.model("Deal", DealSchema);
