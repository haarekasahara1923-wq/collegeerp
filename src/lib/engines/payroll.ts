export interface StatutoryPayrollConfig {
  pfEmployeeRateBps?: number;
  pfEmployerRateBps?: number;
  pfWageCeilingPaise?: number;
  esiEmployeeRateBps?: number;
  esiWageCeilingPaise?: number;
  ptPaise?: number;
}

export interface PayslipComputation {
  grossPaise: number;
  pfEmployeePaise: number;
  pfEmployerPaise: number;
  esiEmployeePaise: number;
  ptPaise: number;
  tds192Paise: number;
  totalDeductionsPaise: number;
  netPayPaise: number;
}

export function computeEmployeePayslip(
  salary: {
    basicPaise: number;
    daPaise: number;
    hraPaise: number;
    specialAllowancePaise: number;
  },
  config: StatutoryPayrollConfig = {}
): PayslipComputation {
  const grossPaise =
    salary.basicPaise + salary.daPaise + salary.hraPaise + salary.specialAllowancePaise;

  const pfWage = Math.min(
    salary.basicPaise + salary.daPaise,
    config.pfWageCeilingPaise ?? 1500000
  );
  const pfEmployeePaise = Math.round(
    (pfWage * (config.pfEmployeeRateBps ?? 1200)) / 10000
  );
  const pfEmployerPaise = Math.round(
    (pfWage * (config.pfEmployerRateBps ?? 1200)) / 10000
  );

  const esiEligible = grossPaise <= (config.esiWageCeilingPaise ?? 2100000);
  const esiEmployeePaise = esiEligible
    ? Math.round((grossPaise * (config.esiEmployeeRateBps ?? 75)) / 10000)
    : 0;

  const ptPaise = grossPaise >= 1500000 ? config.ptPaise ?? 20000 : 0;

  // Simplified monthly TDS u/s 192 above ₹1,00,000/month
  const tds192Paise =
    grossPaise > 10000000 ? Math.round(((grossPaise - 10000000) * 1000) / 10000) : 0;

  const totalDeductionsPaise = pfEmployeePaise + esiEmployeePaise + ptPaise + tds192Paise;
  const netPayPaise = Math.max(0, grossPaise - totalDeductionsPaise);

  return {
    grossPaise,
    pfEmployeePaise,
    pfEmployerPaise,
    esiEmployeePaise,
    ptPaise,
    tds192Paise,
    totalDeductionsPaise,
    netPayPaise,
  };
}
