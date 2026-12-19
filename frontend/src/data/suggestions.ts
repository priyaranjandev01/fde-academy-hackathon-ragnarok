import type { Role } from "@/types";

export const SAMPLE_QUESTIONS: string[] = [
  "What is the reporting deadline for an accident?",
  "Calculate the payable amount for claim CL-26-0004802.",
  "Which policy wording applies to this claim?",
  "Why was depreciation applied to the mirror?",
  "Who is authorized to approve this claim?",
  "How many claims were settled in Pune?",
  "Explain the applicable zero-depreciation add-on.",
  "What happens if two policy documents contradict each other?",
];

export const ROLE_QUESTIONS: Record<Role, string[]> = {
  customer: [
    "What is the status of my claim CL-26-0001358?",
    "Calculate the payable amount for my claim CL-26-0001358.",
    "Why was depreciation applied to the mirror?",
    "Explain the applicable zero-depreciation add-on.",
    "What is the reporting deadline for an accident?",
    "Which policy wording applies to this claim?",
  ],
  executive: SAMPLE_QUESTIONS,
  manager: [
    ...SAMPLE_QUESTIONS.slice(0, 6),
    "Show fraud indicators and SIU findings for claim CL-26-0005120.",
    "What happens if two policy documents contradict each other?",
  ],
};

/** Utterances used by the simulated voice input. */
export const VOICE_SAMPLES: string[] = [
  "What is the reporting deadline for an accident?",
  "Why was depreciation applied to the mirror?",
  "Who is authorized to approve this claim?",
];
