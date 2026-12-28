export type Rules = {
  effective: string;
  source: string;
  federal: number[][];
  ontario: number[][];
  surtax: number[][];
  health: number[][];
  bpaMax: number;
  bpaMin: number;
  employment: number;
  provincialBpa: number;
  reduction: number;
  exemption: number;
  ympe: number;
  yampe: number;
  base: number;
  first: number;
  second: number;
  eiLimit: number;
  eiRate: number;
  tfsa: number;
  fhsa: number;
  rrsp: number;
  rrspRate: number;
};

export type FinancialSnapshot = {
  rules: Rules;
  year: number;
  checked: string | null;
  warning: string | null;
};

const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Toronto" });
export const ontarioDate = (now = new Date()) => calendar.format(now);
