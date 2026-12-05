import mongoose, { Schema } from "mongoose";

const TranscriptLineSchema = new Schema(
  {
    speaker: { type: String, required: true },
    role: { type: String, enum: ["Rep", "Prospect"], required: true },
    time: { type: String, required: true },
    text: { type: String, required: true },
    highlight: { type: String, default: "" },
  },
  { _id: false },
);

const CallSchema = new Schema(
  {
    callId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    account: { type: String, required: true, index: true },
    participants: { type: [String], default: [] },
    owner: { type: String, required: true, index: true },
    happenedAt: { type: Date, required: true, index: true },
    durationMinutes: { type: Number, required: true },
    outcome: { type: String, required: true },
    summary: { type: String, required: true },
    dealId: { type: String, default: "" },
    tags: { type: [String], default: [] },
    transcript: { type: [TranscriptLineSchema], default: [] },
    metrics: {
      repTalk: { type: Number, required: true },
      prospectTalk: { type: Number, required: true },
      questions: { type: Number, required: true },
      longestMonologue: { type: Number, required: true },
      topics: { type: [String], default: [] },
    },
  },
  { timestamps: true },
);

export const Call =
  mongoose.models.Call || mongoose.model("Call", CallSchema);
