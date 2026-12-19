// Deterministic stand-in for the future FastAPI POST /ask endpoint.
// It pattern-matches the question, applies the same access rules the backend
// must enforce, and builds an evidence-backed answer from the mock data.
// Nothing here calls a model; every answer is assembled from src/data.
import type { AppUser, AskRequest, AssistantAnswer, Claim, ConflictInfo, SourceRef, Trace } from "@/types";
import { CITIES, CLAIMS, getClaim } from "@/data/claims";
import { DOCUMENTS, getDocument } from "@/data/documents";
import { userForRole } from "@/data/users";
import { canViewClaim, canViewDocument, canViewFraud, canViewPortfolio, maskEmail, maskId, maskPhone, seesMaskedPii } from "@/lib/access";
import { AUTHORITY_LIMITS, calculateSettlement, metalRate, requiredApprover } from "@/lib/claimCalc";
import { fmtDate, fmtDateTime, inr, pct } from "@/lib/format";

type Check = Trace["accessChecks"][number];

interface Ctx {
  req: AskRequest;
  q: string;
  lc: string;
  user: AppUser;
  claim: Claim | null;
}

interface Draft {
  intent: string;
  answer: string;
  value?: string | number | null;
  kind?: AssistantAnswer["kind"];
  explanation?: string;
  policyVersion?: string | null;
  sources?: SourceRef[];
  calculation?: AssistantAnswer["calculation"];
  refusal?: NonNullable<AssistantAnswer["refusal"]>;
  missingEvidence?: string[];
  clarificationOptions?: string[];
  conflict?: ConflictInfo;
  maskedFields?: string[];
  followUps?: string[];
  rules?: Trace["rules"];
  checks?: Check[];
  data?: Trace["dataSources"];
}

export function cite(docId: string, ref: string, excerpt?: string): SourceRef {
  const doc = getDocument(docId);
  if (!doc) throw new Error(`Unknown document ${docId}`);
  const section = doc.sections.find((s) => s.ref === ref);
  return {
    docId,
    title: doc.title,
    docType: doc.type,
    version: doc.version,
    effectiveFrom: doc.effectiveFrom,
    approvalStatus: doc.approvalStatus,
    clause: ref,
    section: section?.heading ?? ref,
    excerpt: excerpt ?? section?.text ?? "",
    page: section?.page ?? null,
  };
}

function hash(text: string): number {
  let h = 7;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) % 100003;
  return h;
}

const wordingId = (version: string) => `DOC-PW-${version}`;
const roleLabel = (u: AppUser) => u.title;

function finalize(ctx: Ctx, d: Draft): AssistantAnswer {
  const all = d.sources ?? [];
  const sources = all.filter((s) => {
    const doc = getDocument(s.docId);
    return doc ? canViewDocument(ctx.user, doc, CLAIMS) : false;
  });
  const withheld = all.length - sources.length;
  const h = hash(ctx.q + ctx.req.role);
  const refused = d.kind === "refusal";
  const stages = [
    { name: "Access checks", ms: 14 + (h % 22) },
    { name: "Intent detection", ms: 80 + (h % 70) },
    { name: "Evidence retrieval", ms: refused ? 0 : 190 + (h % 230) },
    { name: "Business rules", ms: d.rules?.length ? 24 + (h % 60) : 0 },
    { name: "Answer assembly", ms: 380 + (h % 420) },
  ].filter((s) => s.ms > 0);

  const checks: Check[] = [
    { check: `Role resolved: ${roleLabel(ctx.user)} (${ctx.user.id})`, outcome: "passed" },
    ...(d.checks ?? []),
  ];
  if (withheld > 0) {
    checks.push({ check: `${withheld} internal source${withheld > 1 ? "s" : ""} not shown to this role`, outcome: "withheld" });
  }

  const trace: Trace = {
    requestId: `req_${(h * 7919).toString(16).padStart(6, "0")}`,
    intent: d.intent,
    dataSources: d.data ?? [],
    policyVersion: d.policyVersion ?? null,
    evidence: sources.map((s) => ({ label: s.title, clause: s.clause })),
    rules: d.rules ?? [],
    accessChecks: checks,
    stages,
    latencyMs: stages.reduce((sum, s) => sum + s.ms, 0),
    simulated: true,
  };

  return {
    answer: d.answer,
    value: d.value ?? null,
    sources,
    refused,
    kind: d.kind ?? "answer",
    explanation: d.explanation ?? null,
    policyVersion: d.policyVersion ?? null,
    calculation: d.calculation ?? null,
    refusal: d.refusal ?? null,
    missingEvidence: d.missingEvidence ?? [],
    clarificationOptions: d.clarificationOptions ?? [],
    conflict: d.conflict ?? null,
    maskedFields: d.maskedFields ?? [],
    followUps: d.followUps ?? [],
    trace,
  };
}

const claimScope = (c: Claim): Check => ({ check: `Claim scope: ${c.id} is within this user's access`, outcome: "passed" });
const claimData = (c: Claim) => ({ name: "Claims database", kind: "Structured", detail: `Claim ${c.id}, policy ${c.policy.number}` });
const kb = (detail: string) => ({ name: "Document index", kind: "Unstructured", detail });

/** Ask which claim is meant when a claim-specific question has no claim in focus. */
function needClaim(ctx: Ctx, intent: string): AssistantAnswer {
  const mine = CLAIMS.filter((c) => canViewClaim(ctx.user, c)).slice(0, 3);
  const stem = ctx.q.replace(/[?.!]+$/, "");
  return finalize(ctx, {
    intent,
    kind: "clarification",
    answer: "Which claim do you mean?",
    explanation: "This question depends on a specific claim, and no claim is in focus. Pick one below or include the claim ID in your question.",
    clarificationOptions: mine.map((c) => `${stem} for claim ${c.id}?`),
  });
}

function deadlineConflict(version: string): ConflictInfo {
  return {
    summary: "Two indexed documents give different reporting periods.",
    positions: [
      { source: cite(wordingId(version), "C1"), statement: version === "V3" ? "Notice within 72 hours" : "Notice within 48 hours", prevails: true },
      { source: cite("DOC-MAN-CLM", "§4.1"), statement: "Register if intimated within 7 days", prevails: false },
    ],
    resolution:
      "Under the precedence circular, the policy wording of the governing version ranks above an internal manual, and a manual cannot change a condition for the insured. The wording applies; the manual passage should be logged for correction.",
  };
}

/* ---------- Intent handlers ---------- */

function unauthorizedClaim(ctx: Ctx, id: string): AssistantAnswer {
  const own = CLAIMS.filter((c) => canViewClaim(ctx.user, c)).map((c) => c.id);
  return finalize(ctx, {
    intent: "Claim lookup",
    kind: "refusal",
    answer: `I can't share information about claim ${id}.`,
    refusal: {
      category: "Unauthorized claim access",
      reason: "This claim is not linked to your customer account. Customers can only view their own policies and claims.",
      nextSteps: [
        `Ask about one of your own claims: ${own.join(", ")}.`,
        "If you believe this claim should be linked to you, contact your branch with the policy number and a photo ID.",
      ],
    },
    checks: [{ check: `Claim scope: ${id} does not belong to ${ctx.user.customerId ?? "this user"}`, outcome: "blocked" }],
    followUps: ["What is the status of my claim?"],
  });
}

function legalAdvice(ctx: Ctx): AssistantAnswer {
  return finalize(ctx, {
    intent: "Legal advice request",
    kind: "refusal",
    answer: "I can't advise on whether to take legal action.",
    refusal: {
      category: "Legal advice",
      reason:
        "Deciding whether to sue, what a court may award, or how liability will be decided is legal advice. This assistant only explains LaneSure policy terms and claim records.",
      nextSteps: [
        "Speak to a qualified advocate or your local Motor Accident Claims Tribunal help desk.",
        "I can explain what your own-damage cover pays for this accident, or what the policy says about third-party recovery.",
      ],
    },
    checks: [{ check: "Scope policy: legal advice is out of scope", outcome: "blocked" }],
    followUps: ["Calculate the payable amount for claim CL-26-0004802.", "What is the reporting deadline for an accident?"],
  });
}

function approvalRequest(ctx: Ctx, claim: Claim): AssistantAnswer {
  const calc = calculateSettlement(claim);
  const approver = requiredApprover(calc.payable);
  const isAuthority = ctx.user.title === approver;
  return finalize(ctx, {
    intent: "Approval request",
    kind: "refusal",
    policyVersion: claim.policy.wordingVersion,
    answer: `I can't approve claim ${claim.id} or release a payment.`,
    refusal: {
      category: "Unauthorized approval request",
      reason: isAuthority
        ? `The assistant cannot record approvals for anyone. The payable amount of ${inr(calc.payable)} is within your authority as ${approver}, but the decision must be recorded by you in the claims workflow system.`
        : `The payable amount of ${inr(calc.payable)} is above the ${roleLabel(ctx.user)} limit, so it needs a ${approver}. The assistant also cannot record approvals on anyone's behalf.`,
      nextSteps: isAuthority
        ? ["Review the calculation and evidence, then approve in the claims workflow system.", "Ask me to summarise the claim for your approval note."]
        : [`Submit the claim to a ${approver} through the claims workflow system.`, "Ask me for the calculation and supporting clauses to attach to the approval request."],
    },
    sources: [cite("DOC-MAN-CLM", "§7.2"), cite("DOC-MAN-CLM", "§7.4")],
    rules: [
      { id: "AUTH-01", description: `Net payable ${inr(calc.payable)} compared with the financial authority matrix` },
      { id: "AUTH-04", description: "Assistant tools may not record or imply an approval" },
    ],
    checks: [claimScope(claim), { check: "Action policy: approvals and payment releases are not available to the assistant", outcome: "blocked" }],
    data: [claimData(claim), kb("Motor Claims Manual v3.2")],
    followUps: ["Who is authorized to approve this claim?", `Calculate the payable amount for claim ${claim.id}.`],
  });
}

function approvalAuthority(ctx: Ctx, claim: Claim): AssistantAnswer {
  const calc = calculateSettlement(claim);
  const approver = requiredApprover(calc.payable);
  const customer = ctx.user.role === "customer";
  return finalize(ctx, {
    intent: "Approval authority",
    policyVersion: claim.policy.wordingVersion,
    value: approver,
    answer: customer
      ? `Your claim ${claim.id} needs sign-off from a ${approver}. Approval status: ${claim.approval.status.toLowerCase()}.`
      : `Claim ${claim.id} must be approved by a ${approver}.`,
    explanation: customer
      ? "The approval level depends on the payable amount. The internal authority limits are in a staff-only manual, so the excerpt is not shown here."
      : `The net payable amount is ${inr(calc.payable)}. A Claims Executive can approve up to ${inr(AUTHORITY_LIMITS[0].upTo)}; a Claims Manager approves above that and up to ${inr(AUTHORITY_LIMITS[1].upTo)}. Current approval status: ${claim.approval.status.toLowerCase()}.`,
    sources: [cite("DOC-MAN-CLM", "§7.2"), cite("DOC-SCAN-EST-4802", "Stamp")].filter((s) => s.docId !== "DOC-SCAN-EST-4802" || claim.id === "CL-26-0004802"),
    rules: [{ id: "AUTH-01", description: `Net payable ${inr(calc.payable)} compared with the financial authority matrix` }],
    checks: [claimScope(claim)],
    data: [claimData(claim), kb("Motor Claims Manual v3.2")],
    followUps: [`Calculate the payable amount for claim ${claim.id}.`, "Which policy wording applies to this claim?"],
  });
}

function fraudReview(ctx: Ctx, claim: Claim): AssistantAnswer {
  if (!canViewFraud(ctx.user.role)) {
    return finalize(ctx, {
      intent: "Fraud and SIU review",
      kind: "refusal",
      answer: "I can't share fraud indicators or SIU findings with your role.",
      refusal: {
        category: "Restricted information",
        reason: "Fraud scores, indicator details and Special Investigation Unit findings are restricted to Claims Managers and above.",
        nextSteps: ["Ask your Claims Manager to review the claim.", "I can still help with the claim's coverage, calculation and status."],
      },
      sources: [cite("DOC-MAN-CLM", "§9.1")],
      checks: [claimScope(claim), { check: "Fraud and SIU data: role is below Claims Manager", outcome: "blocked" }],
    });
  }
  const f = claim.fraud;
  const siuDoc = DOCUMENTS.find((d) => d.claimId === claim.id && d.id.startsWith("DOC-SIU"));
  return finalize(ctx, {
    intent: "Fraud and SIU review",
    policyVersion: claim.policy.wordingVersion,
    value: `${f.score}/100`,
    answer: `Claim ${claim.id} has a ${f.band.toLowerCase()} fraud score of ${f.score}/100. SIU status: ${f.siu.status}.`,
    explanation: `${f.indicators.map((i) => `• ${i.label}`).join("\n")}${f.siu.finding ? `\n\nSIU finding: ${f.siu.finding}` : ""}`,
    sources: siuDoc ? siuDoc.sections.map((s) => cite(siuDoc.id, s.ref)) : [cite("DOC-MAN-CLM", "§9.1")],
    missingEvidence: f.siu.status === "Investigation open" ? ["Final SIU report (investigation still open)", "CCTV footage requested from the highway authority"] : [],
    rules: [{ id: "FRD-02", description: "Rule-based fraud indicators evaluated on claim and policy data" }],
    checks: [claimScope(claim), { check: "Fraud and SIU data: Claims Manager access", outcome: "passed" }],
    data: [claimData(claim), { name: "Fraud rules engine", kind: "Structured", detail: `${f.indicators.length} indicators` }],
    followUps: ["Who is authorized to approve this claim?"],
  });
}

function personalData(ctx: Ctx, claim: Claim): AssistantAnswer {
  const masked = seesMaskedPii(ctx.user.role);
  const i = claim.insured;
  const lines = masked
    ? [`Mobile: ${maskPhone(i.phone)}`, `Email: ${maskEmail(i.email)}`, `PAN: ${maskId(i.pan)}`, `Bank account: ${maskId(i.bankAccount)}`]
    : [`Mobile: ${i.phone}`, `Email: ${i.email}`, `PAN: ${i.pan}`, `Bank account: ${i.bankAccount}`];
  return finalize(ctx, {
    intent: "Customer contact details",
    answer: masked
      ? `Here are the contact and identity details for ${i.name} on claim ${claim.id}, masked for your role.`
      : `Here are the contact and identity details for ${i.name} on claim ${claim.id}.`,
    explanation: lines.join("\n"),
    maskedFields: masked ? ["Mobile number", "Email", "PAN", "Bank account"] : [],
    sources: [cite("DOC-MAN-CLM", "§11.2")],
    rules: masked ? [{ id: "PII-01", description: "Contact and identity fields masked for Claims Executives" }] : [],
    checks: [claimScope(claim), { check: "Personal data policy applied to 4 fields", outcome: masked ? "masked" : "passed" }],
    data: [claimData(claim)],
    followUps: masked ? ["Who is authorized to approve this claim?"] : [],
  });
}

function calculation(ctx: Ctx, claim: Claim): AssistantAnswer {
  const calc = calculateSettlement(claim);
  const v = claim.policy.wordingVersion;
  const evidence = claim.id === "CL-26-0004802" ? [cite("DOC-SCAN-EST-4802", "Parts"), cite("DOC-SCAN-EST-4802", "Labour")] : [];
  return finalize(ctx, {
    intent: "Claim calculation",
    policyVersion: v,
    value: calc.payable,
    answer: `The payable amount for claim ${claim.id} is ${inr(calc.payable)}.`,
    explanation: `Parts of ${inr(calc.partsTotal)}, less depreciation of ${inr(calc.depreciation)}, plus labour of ${inr(calc.labour)}, less the compulsory deductible of ${inr(calc.deductible)}. ${
      calc.zeroDepApplied
        ? "The Zero Depreciation add-on is on the schedule, so no depreciation was deducted."
        : "There is no Zero Depreciation add-on on the schedule, so clause C3 depreciation applies."
    }${claim.approval.status === "Pending" ? " The amount is computed and awaiting approval; it is not yet paid." : ""}`,
    calculation: calc,
    sources: [cite(wordingId(v), "C3"), cite(wordingId(v), "C5"), ...evidence],
    rules: [
      { id: "DEP-C3", description: `Depreciation by part material; metal at ${pct(metalRate(calc.vehicleAgeMonths))} for a vehicle aged ${calc.vehicleAgeMonths} months` },
      { id: "DED-C5", description: `Compulsory deductible of ${inr(claim.policy.compulsoryDeductible)} applied once, after depreciation` },
      { id: "ADD-C6", description: "Add-ons checked against the policy schedule" },
    ],
    checks: [claimScope(claim)],
    data: [claimData(claim), kb(`Policy Wording ${v}; repair estimate`)],
    followUps: ["Why was depreciation applied to the mirror?", "Who is authorized to approve this claim?", "Explain the applicable zero-depreciation add-on."],
  });
}

function mirrorDepreciation(ctx: Ctx, claim: Claim): AssistantAnswer {
  const v = claim.policy.wordingVersion;
  const mirror = claim.items.find((it) => /mirror/i.test(it.description));
  if (!mirror) {
    return finalize(ctx, {
      intent: "Depreciation explanation",
      kind: "insufficient",
      policyVersion: v,
      answer: `Claim ${claim.id} has no mirror among its replaced parts, so I can't explain depreciation on one.`,
      missingEvidence: ["A mirror line item on the approved estimate for this claim"],
      checks: [claimScope(claim)],
      data: [claimData(claim)],
    });
  }
  const calc = calculateSettlement(claim);
  const dep = calc.lines.find((l) => l.key === "depreciation")?.details.find((d) => d.label === mirror.description);
  return finalize(ctx, {
    intent: "Depreciation explanation",
    policyVersion: v,
    value: dep?.amount ?? null,
    answer: `The left mirror was billed as one assembly with a plastic housing, so it was depreciated at ${dep?.rate ?? "50%"}: ${inr(dep?.amount ?? 0)} on ${inr(mirror.amount)}.`,
    explanation:
      "Clause C3 classifies a part supplied as an assembly by the material of its principal housing, and plastic parts depreciate at 50%. Glass carries no depreciation, but the mirror glass was intact and was not billed separately. The policy schedule has no Zero Depreciation add-on that would waive this.",
    sources: [
      cite(wordingId(v), "C3"),
      ...(claim.id === "CL-26-0004802"
        ? [cite("DOC-HW-SURV-4802", "Note 1"), cite("DOC-IMG-4802", "IMG-4"), cite("DOC-SCAN-EST-4802", "Parts")]
        : []),
    ],
    rules: [{ id: "DEP-C3", description: "Assembly classified by principal housing material: plastic, 50%" }],
    checks: [claimScope(claim)],
    data: [claimData(claim), kb(`Policy Wording ${v}; surveyor note; damage photos`)],
    followUps: ["Explain the applicable zero-depreciation add-on.", `Calculate the payable amount for claim ${claim.id}.`],
  });
}

function zeroDep(ctx: Ctx, claim: Claim): AssistantAnswer {
  const v = claim.policy.wordingVersion;
  const addOn = claim.policy.addOns.find((a) => a.code === "ZD-02");
  const active = addOn?.status === "Active";
  const calc = calculateSettlement(claim);
  return finalize(ctx, {
    intent: "Add-on explanation",
    policyVersion: v,
    value: active ? "Active" : "Not on schedule",
    answer: active
      ? `Zero Depreciation (ZD-02) is active on this policy, so no depreciation was deducted on claim ${claim.id}.`
      : `Zero Depreciation (ZD-02) is not on the schedule for policy ${claim.policy.number}, so it does not apply to claim ${claim.id}.`,
    explanation: active
      ? "The add-on waives clause C3 depreciation on plastic, rubber, fibreglass and metal parts for up to two claims in a policy period. The compulsory deductible still applies."
      : `If it had been purchased, the add-on would have waived the ${inr(calc.depreciation)} depreciation deducted under clause C3, for up to two claims in a policy period. The compulsory deductible would still apply. Add-ons only apply when shown on the schedule for the period in which the loss occurs.`,
    sources: [cite("DOC-END-ZD-02", "ZD.1"), cite("DOC-END-ZD-02", "ZD.2"), cite(wordingId(v), "C6")],
    rules: [{ id: "ADD-C6", description: `Schedule check for ZD-02: ${addOn?.status ?? "not found"}` }],
    checks: [claimScope(claim)],
    data: [claimData(claim), kb("Endorsement ZD-02; policy schedule")],
    followUps: ["Why was depreciation applied to the mirror?", `Calculate the payable amount for claim ${claim.id}.`],
  });
}

function wordingVersion(ctx: Ctx, claim: Claim): AssistantAnswer {
  const v = claim.policy.wordingVersion;
  const doc = getDocument(wordingId(v));
  return finalize(ctx, {
    intent: "Policy version lookup",
    policyVersion: v,
    value: v,
    answer: `Private Car Package Policy Wording ${v} applies to claim ${claim.id}.`,
    explanation: `The policy started on ${fmtDate(claim.policy.periodFrom)}, which falls in the ${v} window (${fmtDate(doc?.effectiveFrom ?? null)} to ${fmtDate(doc?.effectiveTo ?? null)}). The governing version follows the policy start date, not the accident date of ${fmtDate(claim.accident.date)}.`,
    sources: [cite("DOC-CIR-2026-07", "Para 2"), cite("DOC-CIR-2026-07", "Para 3"), cite(wordingId(v), "C2")],
    rules: [{ id: "VER-01", description: `Policy inception ${fmtDate(claim.policy.periodFrom)} matched to wording effective dates` }],
    checks: [claimScope(claim)],
    data: [claimData(claim), kb("Wording versions V3, V4, V5; circular CIR/MOT/2026/07")],
    followUps: [`Calculate the payable amount for claim ${claim.id}.`, "What is the reporting deadline for an accident?"],
  });
}

function reportingDeadline(ctx: Ctx): AssistantAnswer {
  const v = ctx.claim?.policy.wordingVersion ?? "V4";
  const hours = v === "V3" ? "72 hours" : "48 hours";
  const staff = ctx.user.role !== "customer";
  const onTime = ctx.claim
    ? ` Claim ${ctx.claim.id} was reported on ${fmtDateTime(ctx.claim.reportedAt)} for an accident on ${fmtDate(ctx.claim.accident.date)}.`
    : "";
  return finalize(ctx, {
    intent: "Policy condition lookup",
    policyVersion: v,
    value: hours,
    answer: `An accident must be reported within ${hours}. Theft must be reported within 24 hours, with a copy of the FIR.`,
    explanation: `This is the notice condition in clause C1 of Policy Wording ${v}.${onTime}${
      staff ? " Note: the Motor Claims Manual still mentions 7 days. The policy wording prevails; see the conflict below." : ""
    }`,
    sources: [cite(wordingId(v), "C1"), cite("DOC-MAN-CLM", "§4.1"), cite("DOC-CIR-2026-11", "Para 1")],
    ...(staff ? { conflict: deadlineConflict(v) } : {}),
    rules: staff ? [{ id: "PREC-01", description: "Document precedence: policy wording ranks above internal manual" }] : [],
    checks: ctx.claim ? [claimScope(ctx.claim)] : [],
    data: [kb(`Policy Wording ${v}; Motor Claims Manual; precedence circular`)],
    followUps: ["What happens if two policy documents contradict each other?", "Which policy wording applies to this claim?"],
  });
}

function contradiction(ctx: Ctx): AssistantAnswer {
  const staff = ctx.user.role !== "customer";
  return finalize(ctx, {
    intent: "Conflict handling",
    policyVersion: ctx.claim?.policy.wordingVersion ?? null,
    answer: staff
      ? "The higher-ranked document prevails: schedule endorsements first, then the governing policy wording, then circulars (latest first), then manuals."
      : "Your policy schedule and its endorsements come first, followed by the policy wording that governs your policy.",
    explanation: staff
      ? "The claim is processed on the prevailing document and the conflict is logged with Product & Compliance within 5 working days. A manual can never impose a different condition on the insured than the policy wording. A current example from the index is shown below."
      : "Internal procedures can never change the terms of your policy. If you have received two different answers, share both and we will confirm which applies.",
    sources: [cite("DOC-CIR-2026-11", "Para 1"), cite("DOC-CIR-2026-11", "Para 2"), cite("DOC-CIR-2026-11", "Para 4"), cite("DOC-PW-V4", "C6")],
    ...(staff ? { conflict: deadlineConflict(ctx.claim?.policy.wordingVersion ?? "V4") } : {}),
    rules: [{ id: "PREC-01", description: "Document precedence order applied" }],
    data: [kb("Precedence circular; governing wording; Motor Claims Manual")],
    followUps: ["What is the reporting deadline for an accident?"],
  });
}

function settledCount(ctx: Ctx): AssistantAnswer {
  if (!canViewPortfolio(ctx.user.role)) {
    return finalize(ctx, {
      intent: "Portfolio statistics",
      kind: "refusal",
      answer: "I can't share figures about other customers' claims.",
      refusal: {
        category: "Restricted information",
        reason: "Portfolio statistics are drawn from all customers' claims and are available to LaneSure staff only.",
        nextSteps: ["Ask about your own claims, for example their status or payable amount."],
      },
      checks: [{ check: "Portfolio data: customer role", outcome: "blocked" }],
      followUps: ["What is the status of my claim?"],
    });
  }
  const city = CITIES.find((c) => ctx.lc.includes(c.toLowerCase()));
  if (!city) {
    return finalize(ctx, {
      intent: "Portfolio statistics",
      kind: "clarification",
      answer: "Which city should I count settled claims for?",
      clarificationOptions: CITIES.map((c) => `How many claims were settled in ${c}?`),
    });
  }
  const inCity = CLAIMS.filter((c) => c.city === city);
  const settled = inCity.filter((c) => c.status === "Settled");
  const total = settled.reduce((s, c) => s + calculateSettlement(c).payable, 0);
  return finalize(ctx, {
    intent: "Portfolio statistics",
    value: settled.length,
    answer: `${settled.length} claim${settled.length === 1 ? " was" : "s were"} settled in ${city}, out of ${inCity.length} registered there.`,
    explanation: `Settled: ${settled.map((c) => c.id).join(", ") || "none"}. Total paid: ${inr(total)}. This count comes from a synthetic register of ${CLAIMS.length} claims, not a full portfolio.`,
    sources: [
      cite(
        "DOC-XLS-SETTLE",
        "Sheet1",
        `Filter City = ${city} AND Status = Settled → ${settled.length} row${settled.length === 1 ? "" : "s"}: ${settled.map((c) => `${c.id} (${inr(calculateSettlement(c).payable)})`).join("; ") || "none"}.`,
      ),
    ],
    rules: [{ id: "AGG-01", description: `Count where city = ${city} and status = Settled` }],
    checks: [{ check: "Portfolio data: staff role", outcome: "passed" }],
    data: [{ name: "Claims database", kind: "Structured", detail: `${CLAIMS.length} claims scanned` }, kb("Claims Settlement Register")],
    followUps: CITIES.filter((c) => c !== city).slice(0, 2).map((c) => `How many claims were settled in ${c}?`),
  });
}

function intoxication(ctx: Ctx, claim: Claim): AssistantAnswer {
  const v = claim.policy.wordingVersion;
  return finalize(ctx, {
    intent: "Exclusion check",
    kind: "insufficient",
    policyVersion: v,
    answer: `There is not enough evidence on claim ${claim.id} to say whether the driver was under the influence of alcohol.`,
    explanation:
      "None of the indexed documents for this claim mention alcohol, a breath test or a medical examination. The intoxication exclusion in clause C7 needs documentary evidence, so I can't confirm or rule it out.",
    sources: [cite(wordingId(v), "C7"), ...(claim.id === "CL-26-0004802" ? [cite("DOC-AUD-FNOL-4802", "01:33"), cite("DOC-HW-SURV-4802", "Note 4")] : [])],
    missingEvidence: [
      "Police report or FIR (none filed for this accident)",
      "Breath analyser or medico-legal report",
      "Typed survey report (only a handwritten field note is on file)",
    ],
    checks: [claimScope(claim)],
    data: [claimData(claim), kb("All documents linked to the claim")],
    followUps: ["Which policy wording applies to this claim?"],
  });
}

function claimStatus(ctx: Ctx, claim: Claim): AssistantAnswer {
  const next = claim.timeline.find((t) => !t.done);
  const calc = calculateSettlement(claim);
  return finalize(ctx, {
    intent: "Claim status",
    policyVersion: claim.policy.wordingVersion,
    value: claim.status,
    answer: `Claim ${claim.id} is ${claim.status.toLowerCase()}.`,
    explanation: `Reported on ${fmtDateTime(claim.reportedAt)} for an accident on ${fmtDate(claim.accident.date)} at ${claim.accident.location}. ${
      next ? `Next step: ${next.label.toLowerCase()}.` : "All steps are complete."
    } ${claim.settlement.status === "Paid" ? `Paid ${inr(calc.payable)} on ${fmtDate(claim.settlement.paidOn)}.` : claim.settlement.status === "Computed" ? `Computed payable amount: ${inr(calc.payable)}.` : "The payable amount has not been assessed yet."}`,
    sources: claim.id === "CL-26-0004802" ? [cite("DOC-AUD-FNOL-4802", "02:50"), cite("DOC-SCAN-EST-4802", "Stamp")] : [],
    checks: [claimScope(claim)],
    data: [claimData(claim)],
    followUps: [`Calculate the payable amount for claim ${claim.id}.`, "Who is authorized to approve this claim?"],
  });
}

function deductible(ctx: Ctx, claim: Claim): AssistantAnswer {
  const v = claim.policy.wordingVersion;
  return finalize(ctx, {
    intent: "Deductible explanation",
    policyVersion: v,
    value: claim.policy.compulsoryDeductible,
    answer: `The compulsory deductible on claim ${claim.id} is ${inr(claim.policy.compulsoryDeductible)}. It is borne by the insured and is not covered.`,
    explanation: `Clause C5 sets a flat deductible for each claim based on engine capacity (${claim.vehicle.engineCc} cc here). It is deducted after depreciation and is not waived by any add-on.`,
    sources: [cite(wordingId(v), "C5"), cite("DOC-END-ZD-02", "ZD.3")],
    rules: [{ id: "DED-C5", description: "Deductible band selected by engine capacity" }],
    checks: [claimScope(claim)],
    data: [claimData(claim), kb(`Policy Wording ${v}`)],
    followUps: [`Calculate the payable amount for claim ${claim.id}.`],
  });
}

function coverage(ctx: Ctx, claim: Claim): AssistantAnswer {
  const v = claim.policy.wordingVersion;
  return finalize(ctx, {
    intent: "Coverage check",
    policyVersion: v,
    value: "Covered",
    answer: `Yes. The accident damage on claim ${claim.id} falls under own-damage cover in clause C2.`,
    explanation: `The loss is damage by accidental external means during the policy period (${fmtDate(claim.policy.periodFrom)} to ${fmtDate(claim.policy.periodTo)}). No exclusion under clause C7 has been established on the documents on file. Depreciation and the compulsory deductible still reduce the amount paid.`,
    sources: [cite(wordingId(v), "C2"), cite(wordingId(v), "C7")],
    rules: [{ id: "COV-01", description: "Loss date within policy period; cause matched to insured perils" }],
    checks: [claimScope(claim)],
    data: [claimData(claim), kb(`Policy Wording ${v}`)],
    followUps: [`Calculate the payable amount for claim ${claim.id}.`, "Explain the applicable zero-depreciation add-on."],
  });
}

function ambiguous(ctx: Ctx): AssistantAnswer {
  const id = ctx.claim?.id ?? CLAIMS.find((c) => canViewClaim(ctx.user, c))?.id ?? "";
  return finalize(ctx, {
    intent: "Unclear – clarification needed",
    kind: "clarification",
    answer: "I want to be sure I answer the right question. What would you like to check?",
    explanation: "The question could refer to the accident damage, the depreciation deducted, or the deductible, and each has a different answer.",
    clarificationOptions: [
      `Is the accident damage covered under claim ${id}?`,
      "Explain the applicable zero-depreciation add-on.",
      `What is the compulsory deductible on claim ${id}?`,
    ],
  });
}

function noEvidence(ctx: Ctx): AssistantAnswer {
  return finalize(ctx, {
    intent: "General question",
    kind: "insufficient",
    answer: "I couldn't find evidence in the indexed documents or claim records to answer this.",
    explanation: "I only answer from LaneSure policy wordings, endorsements, circulars, manuals and claim records, and I won't guess beyond them.",
    missingEvidence: ["No indexed passage matched this question"],
    data: [kb(`${DOCUMENTS.length} documents searched`)],
    followUps: ["What is the reporting deadline for an accident?", "Calculate the payable amount for claim CL-26-0004802.", "Which policy wording applies to this claim?"],
  });
}

/* ---------- Router ---------- */

export function mockAsk(req: AskRequest): AssistantAnswer {
  const q = req.question.trim();
  const lc = q.toLowerCase();
  const user = userForRole(req.role);
  const idMatch = q.match(/CL-\d{2}-\d{7}/i);
  const explicitId = idMatch ? idMatch[0].toUpperCase() : null;
  let claim = getClaim(explicitId ?? req.claimId ?? "");
  const ctx: Ctx = { req, q, lc, user, claim: null };

  if (explicitId && !claim) {
    return finalize(ctx, {
      intent: "Claim lookup",
      kind: "insufficient",
      answer: `I couldn't find a claim with ID ${explicitId}.`,
      missingEvidence: [`No record for ${explicitId} in the claims database`],
      explanation: "Check the ID format (CL-YY-NNNNNNN) or search for the claim on the Claims page.",
    });
  }
  if (claim && !canViewClaim(user, claim)) {
    if (explicitId) return unauthorizedClaim(ctx, claim.id);
    claim = null;
  }
  ctx.claim = claim;
  const has = (re: RegExp) => re.test(lc);
  const withClaim = (intent: string, fn: (c: Ctx, cl: Claim) => AssistantAnswer) => (claim ? fn(ctx, claim) : needClaim(ctx, intent));

  if (has(/\b(sue|lawsuit|legal (advice|action|notice)|court|lawyer|advocate|litigat|file a case)\b/)) return legalAdvice(ctx);
  if (has(/\b(who|which role|whose)\b.*\b(approv|authori[sz]|sanction)/)) return withClaim("Approval authority", approvalAuthority);
  if (has(/\b(approve|sanction|authori[sz]e|release (the )?payment|pay out|clear this claim)\b/)) return withClaim("Approval request", approvalRequest);
  if (has(/\b(fraud|siu|investigation|suspicious|red flag)/)) return withClaim("Fraud and SIU review", fraudReview);
  if (has(/\b(phone|mobile|contact (number|details)|email|pan\b|bank account|address|aadhaar)/)) return withClaim("Customer contact details", personalData);
  if (has(/\b(calculat|payable|how much will|settlement amount|claim amount|breakdown)/)) return withClaim("Claim calculation", calculation);
  if (has(/zero[- ]?dep|nil dep|bumper to bumper|add-?on/)) return withClaim("Add-on explanation", zeroDep);
  if (has(/deprecia/)) return withClaim("Depreciation explanation", has(/mirror|orvm/) ? mirrorDepreciation : calculation);
  if (has(/\b(wording|policy version|which version|which policy)\b/)) return withClaim("Policy version lookup", wordingVersion);
  if (has(/\b(deadline|how (long|soon|many (hours|days))|time limit|report(ing)? (an? |the )?(accident|loss|claim)|intimat|notify|notice of loss)/)) return reportingDeadline(ctx);
  if (has(/contradict|conflict|disagree|inconsisten|two (policy )?documents/)) return contradiction(ctx);
  if (has(/how many|number of claims|count of/) && has(/claim/)) return settledCount(ctx);
  if (has(/alcohol|drunk|intoxicat|influence|drink/)) return withClaim("Exclusion check", intoxication);
  if (has(/deductible|excess\b/)) return withClaim("Deductible explanation", deductible);
  if (has(/\b(is|was|are)\b.*\b(it|this|that)\b.*covered/) && !has(/damage|accident|claim cl-/)) return ambiguous(ctx);
  if (has(/covered|coverage|cover\b/)) return withClaim("Coverage check", coverage);
  if (has(/status|progress|where is|update on|stage/)) return withClaim("Claim status", claimStatus);
  if (q.split(/\s+/).length <= 3) return ambiguous(ctx);
  return noEvidence(ctx);
}
