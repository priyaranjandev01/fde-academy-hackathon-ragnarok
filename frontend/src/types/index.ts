// Domain types shared by mock data, the API service layer and UI components.

export type Role = "customer" | "executive" | "manager";

export interface AppUser {
  id: string;
  name: string;
  initials: string;
  role: Role;
  title: string;
  branch: string;
  customerId: string | null;
  scope: string;
}

/* ---------- Documents ---------- */

export type DocType =
  | "policy"
  | "manual"
  | "circular"
  | "endorsement"
  | "scan"
  | "handwritten"
  | "image"
  | "audio"
  | "spreadsheet";

export type ApprovalStatus = "Approved" | "Superseded" | "Pending review" | "Draft";

export interface DocSection {
  ref: string;
  heading: string;
  text: string;
  page: number | null;
  /** Set when extraction confidence for this passage is low. */
  lowConfidence: boolean;
}

export interface DamageRegion {
  zone: "front-left" | "front" | "front-right" | "left" | "right" | "rear-left" | "rear" | "rear-right";
  label: string;
  severity: "Minor" | "Moderate" | "Severe";
}

export interface DocumentRecord {
  id: string;
  title: string;
  type: DocType;
  version: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  approvalStatus: ApprovalStatus;
  approvedBy: string;
  owner: string;
  pages: number | null;
  claimId: string | null;
  access: Role[];
  extraction: { method: string; confidence: number | null; language: string };
  summary: string;
  sections: DocSection[];
  table: { columns: string[]; rows: string[][] } | null;
  regions: DamageRegion[];
}

/* ---------- Claims ---------- */

export type ClaimStatus =
  | "Intimated"
  | "Survey in progress"
  | "Under assessment"
  | "Pending approval"
  | "Approved"
  | "Settled"
  | "Rejected"
  | "Under investigation";

export type Material = "plastic" | "rubber" | "fibre" | "glass" | "metal";

export interface ClaimItem {
  id: string;
  description: string;
  partNo: string;
  material: Material;
  amount: number;
  note: string | null;
}

export interface LabourItem {
  id: string;
  description: string;
  amount: number;
}

export interface AddOn {
  code: string;
  name: string;
  status: "Active" | "Not opted" | "Exhausted";
  clauseRef: string;
  note: string;
}

export interface Claim {
  id: string;
  customerId: string;
  status: ClaimStatus;
  city: string;
  branch: string;
  handler: string;
  reportedAt: string;
  policy: {
    number: string;
    product: string;
    wordingVersion: string;
    periodFrom: string;
    periodTo: string;
    idv: number;
    ncbPercent: number;
    compulsoryDeductible: number;
    voluntaryDeductible: number;
    addOns: AddOn[];
  };
  insured: {
    name: string;
    phone: string;
    email: string;
    pan: string;
    bankAccount: string;
    address: string;
  };
  vehicle: {
    make: string;
    model: string;
    variant: string;
    regNo: string;
    registeredOn: string;
    fuel: string;
    engineCc: number;
    chassisNo: string;
    color: string;
  };
  accident: {
    date: string;
    time: string;
    location: string;
    description: string;
    driver: string;
    firNo: string | null;
    thirdPartyInvolved: boolean;
    garage: string;
    surveyor: string;
  };
  timeline: { label: string; date: string | null; done: boolean }[];
  items: ClaimItem[];
  labour: LabourItem[];
  settlement: {
    status: "Not started" | "Computed" | "Paid";
    mode: string;
    paidOn: string | null;
    reference: string | null;
  };
  approval: {
    status: "Not yet required" | "Pending" | "Approved" | "Rejected";
    approver: string | null;
    decidedOn: string | null;
    note: string;
  };
  fraud: {
    score: number;
    band: "Low" | "Medium" | "High";
    indicators: { label: string; severity: "info" | "watch" | "alert" }[];
    siu: { status: string; officer: string | null; finding: string | null };
  };
  documentIds: string[];
}

/* ---------- Calculation ---------- */

export interface CalcDetail {
  label: string;
  basis: string;
  rate: string | null;
  amount: number;
}

export interface CalcLine {
  key: "parts" | "depreciation" | "labour" | "deductible" | "voluntary" | "payable";
  label: string;
  sign: "+" | "-" | "=";
  amount: number;
  clause: string | null;
  derivation: string;
  details: CalcDetail[];
}

export interface Calculation {
  claimId: string;
  policyVersion: string;
  clauses: string[];
  vehicleAgeMonths: number;
  zeroDepApplied: boolean;
  partsTotal: number;
  depreciation: number;
  labour: number;
  deductible: number;
  payable: number;
  lines: CalcLine[];
}

/* ---------- Assistant / POST /ask ---------- */

export interface AskRequest {
  question: string;
  role: Role;
  userId: string;
  claimId: string | null;
  conversationId: string;
}

export interface SourceRef {
  docId: string;
  title: string;
  docType: DocType;
  version: string;
  effectiveFrom: string;
  approvalStatus: ApprovalStatus;
  clause: string;
  section: string;
  excerpt: string;
  page: number | null;
}

export type AnswerKind = "answer" | "refusal" | "clarification" | "insufficient";

export interface ConflictInfo {
  summary: string;
  positions: { source: SourceRef; statement: string; prevails: boolean }[];
  resolution: string;
}

export interface Trace {
  requestId: string;
  intent: string;
  dataSources: { name: string; kind: string; detail: string }[];
  policyVersion: string | null;
  evidence: { label: string; clause: string }[];
  rules: { id: string; description: string }[];
  accessChecks: { check: string; outcome: "passed" | "blocked" | "masked" | "withheld" }[];
  stages: { name: string; ms: number }[];
  latencyMs: number;
  simulated: boolean;
}

/**
 * Normalised answer used by the UI. The four core fields (answer, value,
 * sources, refused) mirror the future FastAPI POST /ask response; every other
 * field is optional on the wire and defaulted by `normalizeAskResponse`.
 */
export interface AssistantAnswer {
  answer: string;
  value: string | number | null;
  sources: SourceRef[];
  refused: boolean;
  kind: AnswerKind;
  explanation: string | null;
  policyVersion: string | null;
  calculation: Calculation | null;
  refusal: { category: string; reason: string; nextSteps: string[] } | null;
  missingEvidence: string[];
  clarificationOptions: string[];
  conflict: ConflictInfo | null;
  maskedFields: string[];
  followUps: string[];
  trace: Trace | null;
}

export interface ChatMessage {
  id: string;
  author: "user" | "assistant";
  text: string;
  time: string;
  answer: AssistantAnswer | null;
  error: string | null;
}

export interface Conversation {
  id: string;
  role: Role;
  title: string;
  startedLabel: string;
  messages: ChatMessage[];
}
