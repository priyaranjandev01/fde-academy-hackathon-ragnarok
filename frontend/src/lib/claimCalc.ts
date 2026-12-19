// Settlement arithmetic. Pure functions so the same rules can be compared
// against the FastAPI backend's numbers later.
import type { CalcLine, Calculation, Claim, Material } from "@/types";
import { inr, pct } from "@/lib/format";

export function vehicleAgeMonths(registeredOn: string, lossDate: string): number {
  const [ry = 0, rm = 0, rd = 0] = registeredOn.slice(0, 10).split("-").map(Number);
  const [ly = 0, lm = 0, ld = 0] = lossDate.slice(0, 10).split("-").map(Number);
  return Math.max(0, (ly - ry) * 12 + (lm - rm) - (ld < rd ? 1 : 0));
}

/** Clause C3 schedule for metal parts, by vehicle age at date of loss. */
export function metalRate(ageMonths: number): number {
  if (ageMonths < 6) return 0;
  if (ageMonths < 12) return 0.05;
  if (ageMonths < 24) return 0.1;
  if (ageMonths < 36) return 0.15;
  if (ageMonths < 48) return 0.25;
  if (ageMonths < 60) return 0.35;
  if (ageMonths < 120) return 0.4;
  return 0.5;
}

export function depreciationRate(material: Material, ageMonths: number): number {
  switch (material) {
    case "plastic":
    case "rubber":
      return 0.5;
    case "fibre":
      return 0.3;
    case "glass":
      return 0;
    case "metal":
      return metalRate(ageMonths);
  }
}

export const MATERIAL_LABEL: Record<Material, string> = {
  plastic: "Plastic",
  rubber: "Rubber",
  fibre: "Fibreglass",
  glass: "Glass",
  metal: "Metal",
};

/** Claims Manual §7.2 financial authority matrix (synthetic). */
export const AUTHORITY_LIMITS = [
  { role: "Claims Executive", upTo: 25000 },
  { role: "Claims Manager", upTo: 200000 },
  { role: "Regional Claims Head", upTo: Number.POSITIVE_INFINITY },
] as const;

export function requiredApprover(payable: number): string {
  return AUTHORITY_LIMITS.find((l) => payable <= l.upTo)?.role ?? "Regional Claims Head";
}

export function calculateSettlement(claim: Claim): Calculation {
  const age = vehicleAgeMonths(claim.vehicle.registeredOn, claim.accident.date);
  const zeroDep = claim.policy.addOns.some((a) => a.code === "ZD-02" && a.status === "Active");

  const partRows = claim.items.map((it) => {
    const rate = zeroDep ? 0 : depreciationRate(it.material, age);
    return { it, rate, dep: Math.round(it.amount * rate) };
  });
  const partsTotal = partRows.reduce((s, r) => s + r.it.amount, 0);
  const depreciation = partRows.reduce((s, r) => s + r.dep, 0);
  const labour = claim.labour.reduce((s, l) => s + l.amount, 0);
  const deductible = claim.policy.compulsoryDeductible;
  const voluntary = claim.policy.voluntaryDeductible;
  const payable = Math.max(0, partsTotal - depreciation + labour - deductible - voluntary);

  const lines: CalcLine[] = [
    {
      key: "parts",
      label: "Total parts",
      sign: "+",
      amount: partsTotal,
      clause: null,
      derivation: `Sum of ${claim.items.length} replaced parts on the surveyor-approved repair estimate.`,
      details: partRows.map((r) => ({
        label: r.it.description,
        basis: `Part no. ${r.it.partNo}`,
        rate: null,
        amount: r.it.amount,
      })),
    },
    {
      key: "depreciation",
      label: "Depreciation",
      sign: "-",
      amount: depreciation,
      clause: "C3",
      derivation: zeroDep
        ? "Zero Depreciation add-on is active on the schedule, so clause C3 depreciation is waived."
        : `Clause C3 rates applied per part material. Vehicle age at date of loss: ${age} months, so metal parts depreciate at ${pct(metalRate(age))}. No Zero Depreciation add-on on the schedule.`,
      details: partRows.map((r) => ({
        label: r.it.description,
        basis: `${MATERIAL_LABEL[r.it.material]} · ${inr(r.it.amount)}`,
        rate: pct(r.rate),
        amount: r.dep,
      })),
    },
    {
      key: "labour",
      label: "Labour",
      sign: "+",
      amount: labour,
      clause: null,
      derivation: "Labour charges on the surveyor-approved estimate. Labour is not depreciated.",
      details: claim.labour.map((l) => ({ label: l.description, basis: "Approved estimate", rate: null, amount: l.amount })),
    },
    {
      key: "deductible",
      label: "Compulsory deductible",
      sign: "-",
      amount: deductible,
      clause: "C5",
      derivation: `Clause C5 flat deductible for a private car with engine capacity ${claim.vehicle.engineCc} cc, applied once per claim.`,
      details: [],
    },
  ];
  if (voluntary > 0) {
    lines.push({
      key: "voluntary",
      label: "Voluntary deductible",
      sign: "-",
      amount: voluntary,
      clause: "C5",
      derivation: "Voluntary deductible chosen by the insured on the policy schedule.",
      details: [],
    });
  }
  lines.push({
    key: "payable",
    label: "Final payable amount",
    sign: "=",
    amount: payable,
    clause: null,
    derivation: `${inr(partsTotal)} − ${inr(depreciation)} + ${inr(labour)} − ${inr(deductible + voluntary)} = ${inr(payable)}`,
    details: [],
  });

  return {
    claimId: claim.id,
    policyVersion: claim.policy.wordingVersion,
    clauses: ["C3", "C5"],
    vehicleAgeMonths: age,
    zeroDepApplied: zeroDep,
    partsTotal,
    depreciation,
    labour,
    deductible: deductible + voluntary,
    payable,
    lines,
  };
}
