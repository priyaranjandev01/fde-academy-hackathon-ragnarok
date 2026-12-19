// Centralised API layer. UI code talks only to this module.
//
// Assistant requests go only to the FastAPI backend. Configure
// VITE_API_BASE_URL (for example http://localhost:8000) before using the UI.
import type { AppUser, AskRequest, AssistantAnswer, Claim, DocumentRecord, SourceRef } from "@/types";
import { CLAIMS, getClaim } from "@/data/claims";
import { DOCUMENTS, getDocument } from "@/data/documents";
import { canViewClaim, canViewDocument } from "@/lib/access";

const BASE_URL: string | undefined = import.meta.env["VITE_API_BASE_URL"]?.replace(/\/+$/, "") || undefined;

export const apiConfig = {
  mode: BASE_URL ? ("live" as const) : ("unconfigured" as const),
  baseUrl: BASE_URL ?? null,
  askPath: "/ask",
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Request body sent to POST /ask. Keep this in sync with FastAPI's Ask model. */
export interface AskWireRequest {
  question: string;
  user: { id: string; role: string };
  conversation_id: string | null;
}

/** Response contract of POST /ask. Only the first four fields are required. */
export interface AskWireResponse {
  answer: string;
  value: string | number | null;
  sources: (string | Partial<SourceRef>)[];
  refused: boolean;
  [extension: string]: unknown;
}

export function toWireRequest(req: AskRequest): AskWireRequest {
  const backendRole = {
    customer: "customer",
    executive: "claims_executive",
    manager: "claims_manager",
  }[req.role];
  return {
    question: req.question,
    // The current UI supplies simulated identities. A real authenticated
    // session must replace this before public deployment; never infer a role
    // from a browser-controlled role selector.
    user: { id: req.userId, role: backendRole },
    conversation_id: req.conversationId || null,
  };
}

function normalizeSource(s: string | Partial<SourceRef>): SourceRef {
  const o = typeof s === "string" ? { title: s } : s;
  const doc = o.docId ? getDocument(o.docId) : null;
  return {
    docId: o.docId ?? "",
    title: o.title ?? doc?.title ?? "Source",
    docType: o.docType ?? doc?.type ?? "policy",
    version: o.version ?? doc?.version ?? "",
    effectiveFrom: o.effectiveFrom ?? doc?.effectiveFrom ?? "",
    approvalStatus: o.approvalStatus ?? doc?.approvalStatus ?? "Approved",
    clause: o.clause ?? "",
    section: o.section ?? "",
    excerpt: o.excerpt ?? "",
    page: o.page ?? null,
  };
}

/** Fills every optional field so the UI can render a bare {answer, value, sources, refused}. */
export function normalizeAskResponse(raw: AskWireResponse): AssistantAnswer {
  const ext = raw as Partial<AssistantAnswer> & AskWireResponse;
  const refused = Boolean(raw.refused);
  return {
    answer: String(raw.answer ?? ""),
    value: raw.value ?? null,
    sources: Array.isArray(raw.sources) ? raw.sources.map(normalizeSource) : [],
    refused,
    kind: ext.kind ?? (refused ? "refusal" : "answer"),
    explanation: ext.explanation ?? null,
    policyVersion: ext.policyVersion ?? null,
    calculation: ext.calculation ?? null,
    refusal: ext.refusal ?? (refused ? { category: "Refused", reason: String(raw.answer ?? ""), nextSteps: [] } : null),
    missingEvidence: ext.missingEvidence ?? [],
    clarificationOptions: ext.clarificationOptions ?? [],
    conflict: ext.conflict ?? null,
    maskedFields: ext.maskedFields ?? [],
    followUps: ext.followUps ?? [],
    trace: ext.trace ?? null,
  };
}

export async function ask(req: AskRequest): Promise<AssistantAnswer> {
  if (!BASE_URL) throw new ApiError("Backend not configured. Set VITE_API_BASE_URL and restart the frontend.", 503);
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${apiConfig.askPath}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toWireRequest(req)),
    });
  } catch {
    throw new ApiError("The claims intelligence service could not be reached.");
  }
  if (!res.ok) throw new ApiError(`The service returned an error (${res.status}).`, res.status);
  return normalizeAskResponse((await res.json()) as AskWireResponse);
}

/* ---------- Claims and documents (mock repositories; future GET endpoints) ---------- */

export function listClaims(user: AppUser): Claim[] {
  return CLAIMS.filter((c) => canViewClaim(user, c));
}

export type ClaimLookup = { state: "found"; claim: Claim } | { state: "forbidden" } | { state: "missing" };

export function lookupClaim(id: string, user: AppUser): ClaimLookup {
  const claim = getClaim(id);
  if (!claim) return { state: "missing" };
  return canViewClaim(user, claim) ? { state: "found", claim } : { state: "forbidden" };
}

export function listDocuments(user: AppUser): DocumentRecord[] {
  return DOCUMENTS.filter((d) => canViewDocument(user, d, CLAIMS));
}

export function lookupDocument(id: string, user: AppUser): DocumentRecord | null {
  const doc = getDocument(id);
  return doc && canViewDocument(user, doc, CLAIMS) ? doc : null;
}
