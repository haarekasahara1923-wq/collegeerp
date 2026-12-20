import crypto from "crypto";
import { describe, expect, it } from "vitest";
import { assertTenantAccess } from "@/db";
import { generateCollegeId, isValidCollegeIdFormat } from "@/lib/college-id";
import { encryptSensitive, decryptSensitive, maskAadhaar, maskBankAccount } from "@/lib/crypto";
import { generateMeritAllocation } from "@/lib/engines/merit";
import { calculateCommission, calculateClawbackPaise } from "@/lib/engines/commission";
import { computeCourseGrade, computeSgpaCgpa } from "@/lib/engines/grading";
import { computeEmployeePayslip } from "@/lib/engines/payroll";
import { verifyRazorpayPaymentSignature, verifyRazorpayWebhookSignature } from "@/lib/razorpay";

describe("Tenant Isolation & College ID", () => {
  it("blocks cross-tenant record access", () => {
    const record = { id: "1", tenantId: "tenant-a" };
    expect(assertTenantAccess(record, "tenant-a")).toEqual(record);
    expect(() => assertTenantAccess(record, "tenant-b")).toThrow("FORBIDDEN_TENANT_ACCESS");
    expect(() => assertTenantAccess(null, "tenant-a")).toThrow("FORBIDDEN_TENANT_ACCESS");
  });

  it("generates and validates checksummed non-sequential College IDs", () => {
    const id = generateCollegeId();
    expect(isValidCollegeIdFormat(id)).toBe(true);
    expect(isValidCollegeIdFormat("CLG-0000001")).toBe(false);
    const tampered = id.slice(0, -1) + (id.endsWith("0") ? "1" : "0");
    expect(isValidCollegeIdFormat(tampered)).toBe(false);
  });
});

describe("Encryption & PII Masking", () => {
  it("round-trips AES-256-GCM encryption and masks Aadhaar/Bank", () => {
    const cipher = encryptSensitive("123456789012");
    expect(decryptSensitive(cipher)).toBe("123456789012");
    expect(maskAadhaar("123456789012")).toBe("XXXX-XXXX-9012");
    expect(maskBankAccount("12345678901234")).toBe("XXXXXXXXXX1234");
  });
});

describe("Merit List Engine", () => {
  it("allocates category seats, rolls down to GENERAL, and waitlists overflow", () => {
    const allocations = generateMeritAllocation(
      [
        { applicationId: "a1", fullName: "A", category: "OBC", quota: "REGULAR", meritScore: 9000, entranceScore: 100 },
        { applicationId: "a2", fullName: "B", category: "OBC", quota: "REGULAR", meritScore: 8800, entranceScore: 100 },
        { applicationId: "a3", fullName: "C", category: "GENERAL", quota: "REGULAR", meritScore: 8500, entranceScore: 100 },
      ],
      [
        { category: "OBC", quota: "REGULAR", availableSeats: 1 },
        { category: "GENERAL", quota: "REGULAR", availableSeats: 1 },
      ]
    );
    expect(allocations[0]).toMatchObject({ applicationId: "a1", status: "SELECTED", allocatedCategory: "OBC" });
    expect(allocations[1]).toMatchObject({ applicationId: "a2", status: "SELECTED", allocatedCategory: "GENERAL" });
    expect(allocations[2]).toMatchObject({ applicationId: "a3", status: "WAITLISTED" });
  });
});

describe("Consultant Commission Engine", () => {
  it("computes slab commission, TDS 194H, and proportional clawback", () => {
    const calc = calculateCommission({
      plan: {
        basis: "FIXED",
        flatAmountPaise: 500000,
        rateBps: 0,
        holdPeriodDays: 15,
        tds194hRateBps: 500,
        slabs: [{ minAdmissions: 11, maxAdmissions: 25, amountPaise: 750000, rateBps: 0 }],
      },
      admissionsCountThisYear: 12,
      tuitionFeePaise: 5000000,
      totalFeePaise: 6000000,
      collectedFeePaise: 3000000,
    });
    expect(calc.grossCommissionPaise).toBe(750000);
    expect(calc.tdsPaise).toBe(37500);
    expect(calc.netPayablePaise).toBe(712500);
    expect(calc.status).toBe("ON_HOLD");

    const clawback = calculateClawbackPaise(750000, 1500000, 3000000);
    expect(clawback).toBe(375000);
  });
});

describe("CBCS Grading & SGPA/CGPA Engine", () => {
  it("computes 10-point UGC grades, SGPA, CGPA, and backlog status", () => {
    const g1 = computeCourseGrade(92, 100, false);
    const g2 = computeCourseGrade(75, 100, false);
    expect(g1).toEqual({ gradeLetter: "O", gradePoint: 10, passed: true });
    expect(g2).toEqual({ gradeLetter: "A", gradePoint: 8, passed: true });

    const sgpaRes = computeSgpaCgpa([
      { credits: 4, gradePoint: 10, passed: true },
      { credits: 4, gradePoint: 8, passed: true },
    ]);
    expect(sgpaRes.sgpa).toBe(9);
    expect(sgpaRes.cgpa).toBe(9);
    expect(sgpaRes.resultStatus).toBe("PASS");

    const backlogRes = computeSgpaCgpa([
      { credits: 4, gradePoint: 10, passed: true },
      { credits: 4, gradePoint: 0, passed: false },
    ]);
    expect(backlogRes.resultStatus).toBe("BACKLOG");
  });
});

describe("Indian Statutory Payroll Engine", () => {
  it("computes PF (capped at ₹15,000), ESI, PT, and Net Pay", () => {
    const slip = computeEmployeePayslip({
      basicPaise: 1200000,
      daPaise: 500000,
      hraPaise: 200000,
      specialAllowancePaise: 100000,
    });
    expect(slip.grossPaise).toBe(2000000);
    expect(slip.pfEmployeePaise).toBe(180000); // 12% of 15,000
    expect(slip.esiEmployeePaise).toBe(15000); // 0.75% of 20,000
    expect(slip.ptPaise).toBe(20000); // ₹200
    expect(slip.netPayPaise).toBe(2000000 - 180000 - 15000 - 20000);
  });
});

describe("Razorpay Signature Verification", () => {
  it("verifies payment and webhook HMAC-SHA256 signatures", () => {
    const secret = "rzp_test_secret";
    const sig = crypto
      .createHmac("sha256", secret)
      .update("order_123|pay_456")
      .digest("hex");
    expect(verifyRazorpayPaymentSignature("order_123", "pay_456", sig, secret)).toBe(true);
    expect(verifyRazorpayPaymentSignature("order_123", "pay_456", "bad", secret)).toBe(false);

    const body = '{"event":"payment.captured"}';
    const wSig = crypto.createHmac("sha256", secret).update(body).digest("hex");
    expect(verifyRazorpayWebhookSignature(body, wSig, secret)).toBe(true);
  });
});
