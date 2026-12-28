import type { Rules } from "./financial";
import type { BonusType } from "./types";

export type IncomeInput = {
  yearlySalary: number;
  bonusType: BonusType;
  bonusValue: number;
};

export type OntarioIncomeBreakdown = {
  annualSalary: number;
  annualBonus: number;
  annualGrossIncome: number;
  taxableIncome: number;
  federalTax: number;
  provincialTax: number;
  cppContribution: number;
  eiPremium: number;
  totalDeductions: number;
  annualNetIncome: number;
  monthlyNetIncome: number;
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;
const positive = (value: number) => Math.max(0, value);

// Each row starts a new marginal band. Surtax rates stack instead.
function progressive(income: number, bands: number[][]) {
  return bands.reduce(
    (tax, [start, rate], i) =>
      tax + positive(Math.min(income, bands[i + 1]?.[0] ?? Infinity) - start) * rate,
    0,
  );
}

export function healthPremium(income: number, rules: Rules) {
  return rules.health.reduce(
    (premium, [start, rate, cap]) => Math.min(cap, premium + positive(income - start) * rate),
    0,
  );
}

export function calculateOntarioNetIncomeFromGross(
  gross: number,
  r: Rules,
): OntarioIncomeBreakdown {
  const annualGrossIncome = positive(gross);
  const pensionable = positive(Math.min(annualGrossIncome, r.ympe) - r.exemption);
  const base = roundMoney(pensionable * r.base);
  const enhanced =
    roundMoney(pensionable * r.first) +
    roundMoney(positive(Math.min(annualGrossIncome, r.yampe) - r.ympe) * r.second);
  const cppContribution = roundMoney(base + enhanced);
  const eiPremium = roundMoney(Math.min(annualGrossIncome, r.eiLimit) * r.eiRate);
  // Enhanced CPP reduces income. Only base CPP and EI earn tax credits.
  const taxableIncome = roundMoney(annualGrossIncome - enhanced);
  const phaseStart = r.federal[3][0];
  const phaseEnd = r.federal[4][0];
  const phase = Math.min(1, positive(taxableIncome - phaseStart) / (phaseEnd - phaseStart));
  const personal = r.bpaMax - (r.bpaMax - r.bpaMin) * phase;
  const federalTax = roundMoney(
    positive(
      progressive(taxableIncome, r.federal) -
        r.federal[0][1] * (personal + base + eiPremium + Math.min(r.employment, annualGrossIncome)),
    ),
  );
  const basic = positive(
    progressive(taxableIncome, r.ontario) - r.ontario[0][1] * (r.provincialBpa + base + eiPremium),
  );
  const withSurtax = r.surtax.reduce(
    (tax, [start, rate]) => tax + positive(basic - start) * rate,
    basic,
  );
  const reduction = Math.min(withSurtax, positive(2 * r.reduction - withSurtax));
  const provincialTax = roundMoney(withSurtax - reduction + healthPremium(taxableIncome, r));
  const totalDeductions = roundMoney(federalTax + provincialTax + cppContribution + eiPremium);
  const annualNetIncome = roundMoney(positive(annualGrossIncome - totalDeductions));
  return {
    annualSalary: annualGrossIncome,
    annualBonus: 0,
    annualGrossIncome,
    taxableIncome,
    federalTax,
    provincialTax,
    cppContribution,
    eiPremium,
    totalDeductions,
    annualNetIncome,
    monthlyNetIncome: roundMoney(annualNetIncome / 12),
  };
}

const calculateAnnualBonus = ({ yearlySalary, bonusType, bonusValue }: IncomeInput) => {
  const salary = Math.max(0, yearlySalary);
  const normalizedBonusValue = Math.max(0, bonusValue);

  if (bonusType === "amount") {
    return normalizedBonusValue;
  }

  if (bonusType === "percentage") {
    return (salary * normalizedBonusValue) / 100;
  }

  return 0;
};

export const calculateOntarioNetIncomeFromInput = (
  input: IncomeInput,
  rules: Rules,
): OntarioIncomeBreakdown => {
  const annualSalary = Math.max(0, input.yearlySalary);
  const annualBonus = calculateAnnualBonus(input);
  const annualGrossIncome = annualSalary + annualBonus;
  const breakdown = calculateOntarioNetIncomeFromGross(annualGrossIncome, rules);

  return {
    ...breakdown,
    annualSalary: roundMoney(annualSalary),
    annualBonus: roundMoney(annualBonus),
    annualGrossIncome: roundMoney(annualGrossIncome),
  };
};
