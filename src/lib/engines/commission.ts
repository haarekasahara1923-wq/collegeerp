export interface CommissionPlanInput {
  basis: "FIXED" | "PCT_TUITION" | "PCT_TOTAL" | "PCT_COLLECTED";
  flatAmountPaise: number;
  rateBps: number;
  holdPeriodDays: number;
  tds194hRateBps: number;
  slabs?: Array<{
    minAdmissions: number;
    maxAdmissions: number;
    amountPaise: number;
    rateBps: number;
  }>;
}

export interface CommissionCalculationInput {
  plan: CommissionPlanInput;
  admissionsCountThisYear: number;
  tuitionFeePaise: number;
  totalFeePaise: number;
  collectedFeePaise: number;
}

export interface CommissionCalculationOutput {
  grossCommissionPaise: number;
  tdsPaise: number;
  netPayablePaise: number;
  status: "ON_HOLD" | "PAYABLE";
}

export function calculateCommission(
  input: CommissionCalculationInput
): CommissionCalculationOutput {
  const { plan, admissionsCountThisYear, tuitionFeePaise, totalFeePaise, collectedFeePaise } =
    input;

  let effectiveFlat = plan.flatAmountPaise;
  let effectiveRateBps = plan.rateBps;

  if (plan.slabs && plan.slabs.length > 0) {
    const matched = plan.slabs.find(
      (s) =>
        admissionsCountThisYear >= s.minAdmissions &&
        admissionsCountThisYear <= s.maxAdmissions
    );
    if (matched) {
      if (matched.amountPaise > 0) effectiveFlat = matched.amountPaise;
      if (matched.rateBps > 0) effectiveRateBps = matched.rateBps;
    }
  }

  let gross = 0;
  switch (plan.basis) {
    case "FIXED":
      gross = effectiveFlat;
      break;
    case "PCT_TUITION":
      gross = Math.round((tuitionFeePaise * effectiveRateBps) / 10000);
      break;
    case "PCT_TOTAL":
      gross = Math.round((totalFeePaise * effectiveRateBps) / 10000);
      break;
    case "PCT_COLLECTED":
      gross = Math.round((collectedFeePaise * effectiveRateBps) / 10000);
      break;
  }

  const tdsPaise = Math.round((gross * plan.tds194hRateBps) / 10000);
  const netPayablePaise = Math.max(0, gross - tdsPaise);

  return {
    grossCommissionPaise: gross,
    tdsPaise,
    netPayablePaise,
    status: plan.holdPeriodDays > 0 ? "ON_HOLD" : "PAYABLE",
  };
}

export function calculateClawbackPaise(
  accruedCommissionPaise: number,
  refundAmountPaise: number,
  feePaidPaise: number
): number {
  if (accruedCommissionPaise <= 0 || refundAmountPaise <= 0 || feePaidPaise <= 0) {
    return 0;
  }
  const ratio = Math.min(1, refundAmountPaise / feePaidPaise);
  return Math.round(accruedCommissionPaise * ratio);
}
