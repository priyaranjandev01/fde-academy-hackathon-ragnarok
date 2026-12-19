// Synthetic claims register. Every person, policy, vehicle and amount is invented.
import type { AddOn, Claim, ClaimItem, ClaimStatus, LabourItem, Material } from "@/types";
import { addDays } from "@/lib/format";

const part = (
  id: string,
  description: string,
  partNo: string,
  material: Material,
  amount: number,
  note: string | null = null,
): ClaimItem => ({ id, description, partNo, material, amount, note });

const lab = (id: string, description: string, amount: number): LabourItem => ({ id, description, amount });

const ADDONS_STANDARD: AddOn[] = [
  {
    code: "RSA-01",
    name: "Roadside Assistance",
    status: "Active",
    clauseRef: "END-RSA-01",
    note: "Towing to the nearest network garage, up to 50 km.",
  },
  {
    code: "EP-03",
    name: "Engine Protect",
    status: "Active",
    clauseRef: "END-EP-03",
    note: "Covers water ingression and oil leakage damage. Not triggered by this loss.",
  },
  {
    code: "ZD-02",
    name: "Zero Depreciation",
    status: "Not opted",
    clauseRef: "END-ZD-02",
    note: "Not shown on the policy schedule, so clause C3 depreciation applies.",
  },
];

const STAGES = ["Claim intimated", "Surveyor appointed", "Assessment completed", "Approval", "Settlement"];
const STAGES_DONE: Record<ClaimStatus, number> = {
  Intimated: 1,
  "Survey in progress": 2,
  "Under investigation": 2,
  "Under assessment": 2,
  "Pending approval": 3,
  Approved: 4,
  Rejected: 4,
  Settled: 5,
};

function timelineFor(status: ClaimStatus, reportedOn: string) {
  const done = STAGES_DONE[status];
  return STAGES.map((label, i) => ({
    label,
    date: i < done ? addDays(reportedOn, [0, 1, 4, 6, 9][i] ?? 0) : null,
    done: i < done,
  }));
}

interface Seed {
  id: string;
  n: number;
  customerId: string;
  name: string;
  city: string;
  status: ClaimStatus;
  wording: string;
  deductible: number;
  policyFrom: string;
  lossDate: string;
  make: string;
  model: string;
  variant: string;
  regNo: string;
  registeredOn: string;
  engineCc: number;
  location: string;
  description: string;
  items: ClaimItem[];
  labour: LabourItem[];
  zeroDep?: boolean;
  fraud?: Claim["fraud"];
}

function build(s: Seed): Claim {
  const reportedOn = addDays(s.lossDate, 1);
  const settled = s.status === "Settled";
  const approved = settled || s.status === "Approved";
  const first = s.name.split(" ")[0]?.toLowerCase() ?? "customer";
  const tail = String(1000 + ((s.n * 2377) % 9000));
  return {
    id: s.id,
    customerId: s.customerId,
    status: s.status,
    city: s.city,
    branch: `${s.city} Claims Hub`,
    handler: s.city === "Pune" ? "Rohit Menon" : "Sneha Pillai",
    reportedAt: `${reportedOn}T10:${String(10 + s.n).padStart(2, "0")}`,
    policy: {
      number: `LS/PC/${s.policyFrom.slice(0, 4)}/00${String(700000 + s.n * 31847).slice(0, 6)}`,
      product: "Private Car Package Policy",
      wordingVersion: s.wording,
      periodFrom: s.policyFrom,
      periodTo: addDays(s.policyFrom, 364),
      idv: 600000 + s.n * 45000,
      ncbPercent: [0, 20, 25, 35][s.n % 4] ?? 0,
      compulsoryDeductible: s.deductible,
      voluntaryDeductible: 0,
      addOns: ADDONS_STANDARD.map((a) =>
        a.code === "ZD-02" && s.zeroDep
          ? { ...a, status: "Active" as const, note: "Shown on the policy schedule; depreciation waived." }
          : a,
      ),
    },
    insured: {
      name: s.name,
      phone: `+91 9${String(8000 + s.n * 173).slice(0, 4)} 0${tail}`,
      email: `${first}.${tail}@example.in`,
      pan: `AB${String.fromCharCode(67 + s.n)}P${first.slice(0, 1).toUpperCase()}${tail}K`,
      bankAccount: `50100${tail}${tail.split("").reverse().join("")}`,
      address: `Flat ${s.n * 3 + 2}, Sunrise Residency, ${s.city}, Maharashtra`,
    },
    vehicle: {
      make: s.make,
      model: s.model,
      variant: s.variant,
      regNo: s.regNo,
      registeredOn: s.registeredOn,
      fuel: s.n % 3 === 0 ? "Diesel" : "Petrol",
      engineCc: s.engineCc,
      chassisNo: `MA3${first.slice(0, 2).toUpperCase()}${tail}S00${tail}`,
      color: ["Polar White", "Titan Grey", "Starry Night", "Fiery Red"][s.n % 4] ?? "White",
    },
    accident: {
      date: s.lossDate,
      time: `${String(8 + s.n).padStart(2, "0")}:20`,
      location: s.location,
      description: s.description,
      driver: `${s.name} (insured)`,
      firNo: null,
      thirdPartyInvolved: false,
      garage: `${s.make} Authorised Service, ${s.city}`,
      surveyor: "A. Bhosale (IRDAI lic. SLA-20418)",
    },
    timeline: timelineFor(s.status, reportedOn),
    items: s.items,
    labour: s.labour,
    settlement: {
      status: settled ? "Paid" : STAGES_DONE[s.status] >= 3 ? "Computed" : "Not started",
      mode: "Cashless to network garage",
      paidOn: settled ? addDays(reportedOn, 9) : null,
      reference: settled ? `NEFT-LS-${tail}${s.n}` : null,
    },
    approval: {
      status: approved ? "Approved" : s.status === "Pending approval" ? "Pending" : "Not yet required",
      approver: approved ? "Farah Sheikh (Claims Manager)" : null,
      decidedOn: approved ? addDays(reportedOn, 6) : null,
      note: approved ? "Approved within delegated authority." : "Assessment must be completed before approval.",
    },
    fraud: s.fraud ?? {
      score: 8 + s.n * 2,
      band: "Low",
      indicators: [{ label: "No adverse indicators from rule checks", severity: "info" }],
      siu: { status: "Not referred", officer: null, finding: null },
    },
    documentIds: [],
  };
}

/** The reference claim used throughout the brief. Totals: parts 37,500 · dep 6,030 · labour 6,000 · deductible 1,500 · payable 35,970. */
const CL_4802: Claim = {
  id: "CL-26-0004802",
  customerId: "CUST-10482",
  status: "Pending approval",
  city: "Pune",
  branch: "Pune Claims Hub",
  handler: "Rohit Menon",
  reportedAt: "2026-12-10T09:12",
  policy: {
    number: "LS/PC/2026/00918274",
    product: "Private Car Package Policy",
    wordingVersion: "V4",
    periodFrom: "2026-07-14",
    periodTo: "2027-07-13",
    idv: 1140000,
    ncbPercent: 20,
    compulsoryDeductible: 1500,
    voluntaryDeductible: 0,
    addOns: ADDONS_STANDARD,
  },
  insured: {
    name: "Ananya Kulkarni",
    phone: "+91 98220 41736",
    email: "ananya.kulkarni@example.in",
    pan: "ABKPK4821L",
    bankAccount: "50100284417736",
    address: "B-402, Laburnum Park, Baner, Pune, Maharashtra",
  },
  vehicle: {
    make: "Hyundai",
    model: "Creta",
    variant: "1.5 SX Petrol",
    regNo: "MH 12 TK 4821",
    registeredOn: "2024-08-20",
    fuel: "Petrol",
    engineCc: 1497,
    chassisNo: "MALPC813LRM204821",
    color: "Titan Grey",
  },
  accident: {
    date: "2026-12-09",
    time: "18:40",
    location: "Baner Road, near Balewadi Phata, Pune",
    description:
      "Insured vehicle was struck on the front-left side by a goods tempo while slowing for a signal. Damage to front bumper, left fender, left mirror, left headlamp lens and windshield.",
    driver: "Ananya Kulkarni (insured)",
    firNo: null,
    thirdPartyInvolved: true,
    garage: "Kothari Hyundai, Baner (network garage)",
    surveyor: "S. Deshpande (IRDAI lic. SLA-31772)",
  },
  timeline: [
    { label: "Claim intimated", date: "2026-12-10", done: true },
    { label: "Surveyor appointed", date: "2026-12-10", done: true },
    { label: "Assessment completed", date: "2026-12-14", done: true },
    { label: "Approval", date: null, done: false },
    { label: "Settlement", date: null, done: false },
  ],
  items: [
    part("P1", "Front bumper", "86511-BV000", "plastic", 6400),
    part(
      "P2",
      "Outside rear-view mirror assembly, left",
      "87610-BV210",
      "plastic",
      3200,
      "Billed as one assembly with a plastic housing; mirror glass was not billed separately.",
    ),
    part("P3", "Front fender, left", "66311-BV000", "metal", 8200),
    part("P4", "Windshield glass, laminated", "86110-BV050", "glass", 12600),
    part("P5", "Headlamp lens glass, left", "92101-BV100", "glass", 7100),
  ],
  labour: [lab("L1", "Denting", 2200), lab("L2", "Painting", 2800), lab("L3", "Removal and refitting", 1000)],
  settlement: { status: "Computed", mode: "Cashless to network garage", paidOn: null, reference: null },
  approval: {
    status: "Pending",
    approver: null,
    decidedOn: null,
    note: "Payable amount exceeds the Claims Executive limit of ₹25,000; awaiting Claims Manager decision.",
  },
  fraud: {
    score: 12,
    band: "Low",
    indicators: [
      { label: "Loss reported within 48 hours of the accident", severity: "info" },
      { label: "Claim raised about five months after policy inception", severity: "watch" },
      { label: "Damage photos consistent with the described impact", severity: "info" },
    ],
    siu: { status: "Not referred", officer: null, finding: null },
  },
  documentIds: ["DOC-SCAN-EST-4802", "DOC-HW-SURV-4802", "DOC-IMG-4802", "DOC-AUD-FNOL-4802"],
};

const OTHERS: Claim[] = [
  build({
    id: "CL-26-0000417", n: 1, customerId: "CUST-10482", name: "Ananya Kulkarni", city: "Pune", status: "Settled",
    wording: "V3", deductible: 1000, policyFrom: "2025-07-14", lossDate: "2026-02-03",
    make: "Hyundai", model: "Creta", variant: "1.5 SX Petrol", regNo: "MH 12 TK 4821", registeredOn: "2024-08-20", engineCc: 1497,
    location: "Aundh, Pune", description: "Rear bumper scraped against a pillar while reversing in a basement car park.",
    items: [part("P1", "Rear bumper", "86611-BV000", "plastic", 5800), part("P2", "Rear reflector, right", "92406-BV000", "plastic", 900)],
    labour: [lab("L1", "Painting", 1800), lab("L2", "Removal and refitting", 600)],
  }),
  build({
    id: "CL-26-0001934", n: 2, customerId: "CUST-11907", name: "Sameer Joshi", city: "Pune", status: "Settled",
    wording: "V3", deductible: 1000, policyFrom: "2025-09-02", lossDate: "2026-04-18",
    make: "Maruti Suzuki", model: "Baleno", variant: "Zeta", regNo: "MH 14 KR 2207", registeredOn: "2022-03-11", engineCc: 1197,
    location: "Hinjawadi Phase 2, Pune", description: "Side swipe by a two-wheeler damaged the right front door and mirror.",
    items: [part("P1", "Front door panel, right", "68001M68P00", "metal", 9400), part("P2", "Mirror assembly, right", "84701M68P10", "plastic", 2600)],
    labour: [lab("L1", "Denting", 1500), lab("L2", "Painting", 2400)],
  }),
  build({
    id: "CL-26-0003310", n: 3, customerId: "CUST-12655", name: "Meenal Patwardhan", city: "Pune", status: "Settled",
    wording: "V4", deductible: 1500, policyFrom: "2026-05-06", lossDate: "2026-08-22",
    make: "Tata", model: "Nexon", variant: "Creative+", regNo: "MH 12 VW 9034", registeredOn: "2025-05-06", engineCc: 1199,
    location: "Kothrud, Pune", description: "Fallen tree branch cracked the windshield and dented the bonnet during heavy rain.",
    items: [part("P1", "Windshield glass", "5437 6340 0101", "glass", 11200), part("P2", "Bonnet", "5437 5400 0112", "metal", 13800)],
    labour: [lab("L1", "Denting", 2000), lab("L2", "Painting", 3200)],
    zeroDep: true,
  }),
  build({
    id: "CL-26-0005120", n: 4, customerId: "CUST-13341", name: "Vikram Shah", city: "Mumbai", status: "Under investigation",
    wording: "V4", deductible: 1500, policyFrom: "2026-10-28", lossDate: "2026-11-30",
    make: "Skoda", model: "Slavia", variant: "1.5 TSI Style", regNo: "MH 02 GH 6612", registeredOn: "2023-01-19", engineCc: 1498,
    location: "Western Express Highway, Goregaon, Mumbai",
    description: "Reported front-end collision with a road divider at night. No third party named.",
    items: [
      part("P1", "Front bumper", "6VA807221", "plastic", 14200), part("P2", "Radiator and condenser", "6VA121253", "metal", 38600),
      part("P3", "Bonnet", "6VA823031", "metal", 27400), part("P4", "Headlamp assembly, pair", "6VA941015", "plastic", 61800),
    ],
    labour: [lab("L1", "Denting", 9000), lab("L2", "Painting", 12500), lab("L3", "Mechanical labour", 7500)],
    fraud: {
      score: 71,
      band: "High",
      indicators: [
        { label: "Loss occurred 33 days after policy inception", severity: "alert" },
        { label: "Break-in insurance: previous policy had lapsed for 41 days", severity: "alert" },
        { label: "Garage estimate 38% above surveyor benchmark for similar damage", severity: "watch" },
        { label: "Photo metadata timestamps precede the reported loss time", severity: "alert" },
      ],
      siu: {
        status: "Investigation open",
        officer: "D. Fernandes (SIU West)",
        finding: "Preliminary: pre-existing damage suspected. Site visit and CCTV request pending; settlement on hold.",
      },
    },
  }),
  build({
    id: "CL-26-0002277", n: 5, customerId: "CUST-11220", name: "Dilnaz Irani", city: "Mumbai", status: "Settled",
    wording: "V3", deductible: 1000, policyFrom: "2025-11-15", lossDate: "2026-05-09",
    make: "Honda", model: "Amaze", variant: "VX CVT", regNo: "MH 01 EP 3390", registeredOn: "2021-11-15", engineCc: 1199,
    location: "Dadar TT Circle, Mumbai", description: "Rear-ended by a taxi at a traffic signal.",
    items: [part("P1", "Rear bumper", "71501-TSV-K00", "plastic", 6100), part("P2", "Boot lid", "68500-TSV-K00", "metal", 15400)],
    labour: [lab("L1", "Denting", 2500), lab("L2", "Painting", 3600)],
  }),
  build({
    id: "CL-26-0004410", n: 6, customerId: "CUST-12984", name: "Prakash Gaikwad", city: "Nashik", status: "Approved",
    wording: "V4", deductible: 1500, policyFrom: "2026-04-21", lossDate: "2026-11-12",
    make: "Mahindra", model: "XUV 3XO", variant: "AX5", regNo: "MH 15 JD 7741", registeredOn: "2024-04-21", engineCc: 1197,
    location: "Mumbai Naka, Nashik", description: "Hit a stray animal; damage to front grille and bumper.",
    items: [part("P1", "Front bumper", "0104AAW00011N", "plastic", 7200), part("P2", "Front grille", "0104AAW00090N", "plastic", 4300)],
    labour: [lab("L1", "Painting", 2200), lab("L2", "Removal and refitting", 900)],
  }),
  build({
    id: "CL-26-0005533", n: 7, customerId: "CUST-13502", name: "Ritu Agrawal", city: "Nagpur", status: "Survey in progress",
    wording: "V4", deductible: 1500, policyFrom: "2026-06-30", lossDate: "2026-12-04",
    make: "Kia", model: "Sonet", variant: "HTK+", regNo: "MH 31 FT 1188", registeredOn: "2023-06-30", engineCc: 1197,
    location: "Wardha Road, Nagpur", description: "Skidded on a wet road and hit the kerb; left front wheel area damaged.",
    items: [part("P1", "Alloy wheel, front left", "52910-CC200", "metal", 9800), part("P2", "Fender liner, left", "86811-CC000", "plastic", 1900)],
    labour: [lab("L1", "Mechanical labour", 2400)],
  }),
  build({
    id: "CL-26-0003895", n: 8, customerId: "CUST-12790", name: "Karthik Rao", city: "Bengaluru", status: "Settled",
    wording: "V4", deductible: 1500, policyFrom: "2026-04-03", lossDate: "2026-09-27",
    make: "Toyota", model: "Glanza", variant: "V AMT", regNo: "KA 03 NK 5526", registeredOn: "2023-04-03", engineCc: 1197,
    location: "Outer Ring Road, Marathahalli, Bengaluru", description: "Low-speed collision with a bollard in an office car park.",
    items: [part("P1", "Front bumper", "52119-M68P0", "plastic", 5400), part("P2", "Fog lamp, left", "81220-M68P0", "glass", 2100)],
    labour: [lab("L1", "Painting", 2000), lab("L2", "Removal and refitting", 700)],
  }),
  build({
    id: "CL-26-0006021", n: 9, customerId: "CUST-13688", name: "Imran Qureshi", city: "Pune", status: "Intimated",
    wording: "V4", deductible: 1500, policyFrom: "2026-08-19", lossDate: "2026-12-16",
    make: "Volkswagen", model: "Taigun", variant: "Highline", regNo: "MH 12 XA 6402", registeredOn: "2024-08-19", engineCc: 999,
    location: "Magarpatta Road, Hadapsar, Pune", description: "Minor collision with a parked car while pulling out of a lane.",
    items: [part("P1", "Front bumper", "2GM807221", "plastic", 8600)],
    labour: [lab("L1", "Painting", 2400)],
  }),
];

export const CLAIMS: Claim[] = [CL_4802, ...OTHERS];

export const REFERENCE_CLAIM_ID = "CL-26-0004802";
export const DATA_SNAPSHOT_DATE = "2026-12-18";

export function getClaim(id: string): Claim | null {
  return CLAIMS.find((c) => c.id.toLowerCase() === id.trim().toLowerCase()) ?? null;
}

export const CITIES = Array.from(new Set(CLAIMS.map((c) => c.city)));
