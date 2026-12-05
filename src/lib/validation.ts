import { z } from "zod";

export const callQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  account: z.string().trim().max(80).optional(),
  owner: z.string().trim().max(80).optional(),
});

export const callUpdateSchema = z
  .object({
    dealId: z.string().max(80),
    tags: z.array(z.string().trim().min(1).max(28)).max(12).optional(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Provide a field to update");

export const snippetCreateSchema = z.object({
  callId: z.string().min(1).max(80),
  title: z.string().trim().min(2).max(70),
  text: z.string().trim().min(8).max(600),
  tags: z.array(z.string().trim().min(1).max(28)).max(8).default([]),
});

export const dealUpdateSchema = z
  .object({
    stage: z.enum(["Discovery", "Evaluation", "Proposal", "Negotiation", "Closed won"]),
    health: z.enum(["On track", "At risk", "Needs attention"]),
    risks: z.array(z.string().trim().min(2).max(120)).max(6),
    nextStep: z.string().trim().min(4).max(220),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Provide a field to update");

export const coachingCreateSchema = z.object({
  callId: z.string().min(1).max(80),
  dimensions: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(40),
        score: z.number().int().min(1).max(5),
        note: z.string().trim().max(180).default(""),
      }),
    )
    .min(1)
    .max(6),
  note: z.string().trim().max(500).default(""),
});

export const analyticsConfigSchema = z
  .object({
    windowDays: z.number().int().min(7).max(180).optional(),
    stageWeights: z
      .object({
        Discovery: z.number().min(0).max(1),
        Evaluation: z.number().min(0).max(1),
        Proposal: z.number().min(0).max(1),
        Negotiation: z.number().min(0).max(1),
        "Closed won": z.number().min(0).max(1),
      })
      .partial()
      .refine((value) => Object.keys(value).length > 0)
      .optional(),
  })
  .refine((value) => value.windowDays !== undefined || value.stageWeights !== undefined);
