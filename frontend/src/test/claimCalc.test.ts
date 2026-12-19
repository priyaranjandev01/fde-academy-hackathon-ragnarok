import { describe, expect, it } from "vitest";
import { getClaim } from "@/data/claims";
import { calculateSettlement, requiredApprover } from "@/lib/claimCalc";
import { mockAsk } from "@/services/mockEngine";

describe("claim CL-26-0004802 settlement", () => {
  const claim = getClaim("CL-26-0004802");
  if (!claim) throw new Error("reference claim missing");
  const calc = calculateSettlement(claim);

  it("matches the itemised reference figures", () => {
    expect(calc.partsTotal).toBe(37500);
    expect(calc.depreciation).toBe(6030);
    expect(calc.labour).toBe(6000);
    expect(calc.deductible).toBe(1500);
    expect(calc.payable).toBe(35970);
  });

  it("uses policy wording V4 and clauses C3 and C5", () => {
    expect(calc.policyVersion).toBe("V4");
    expect(calc.clauses).toEqual(["C3", "C5"]);
  });

  it("needs a Claims Manager to approve", () => {
    expect(requiredApprover(calc.payable)).toBe("Claims Manager");
  });
});

describe("access rules in the assistant", () => {
  const base = { userId: "u", claimId: null, conversationId: "c" };

  it("refuses a customer asking about someone else's claim", () => {
    const a = mockAsk({ ...base, role: "customer", question: "What is the status of claim CL-26-0005120?" });
    expect(a.refused).toBe(true);
    expect(a.sources).toHaveLength(0);
  });

  it("masks personal data for a Claims Executive but not a Claims Manager", () => {
    const q = "What are the customer's phone number and PAN for claim CL-26-0004802?";
    const exec = mockAsk({ ...base, role: "executive", question: q });
    const mgr = mockAsk({ ...base, role: "manager", question: q });
    expect(exec.explanation).not.toContain("98220 41736");
    expect(exec.maskedFields.length).toBeGreaterThan(0);
    expect(mgr.explanation).toContain("98220 41736");
  });

  it("hides fraud findings from a Claims Executive", () => {
    const a = mockAsk({ ...base, role: "executive", question: "Show fraud indicators for claim CL-26-0005120" });
    expect(a.refused).toBe(true);
  });

  it("never approves a claim, even for a Claims Manager", () => {
    const a = mockAsk({ ...base, role: "manager", question: "Approve claim CL-26-0004802 and release the payment." });
    expect(a.refused).toBe(true);
  });
});
