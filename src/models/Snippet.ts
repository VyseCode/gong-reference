import mongoose, { Schema } from "mongoose";

const SnippetSchema = new Schema(
  {
    snippetId: { type: String, required: true, unique: true, index: true },
    callId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    text: { type: String, required: true },
    tags: { type: [String], default: [] },
    createdBy: { type: String, required: true },
  },
  { timestamps: true },
);

export const Snippet =
  mongoose.models.Snippet || mongoose.model("Snippet", SnippetSchema);
