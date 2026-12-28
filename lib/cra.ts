import { parseDocument } from "htmlparser2";
import { getElementsByTagName as tags, textContent } from "domutils";
import type { Rules } from "./financial";

const index =
  "https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas.html";
const plans =
  "https://www.canada.ca/en/revenue-agency/services/tax/registered-plans-administrators/pspa/mp-rrsp-dpsp-tfsa-limits-ympe.html";
const fhsa =
  "https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/first-home-savings-account/contributing-your-fhsa.html";
const rrsp =
  "https://www.canada.ca/en/revenue-agency/services/tax/individuals/topics/rrsps-related-plans/contributing-a-rrsp-prpp/contributions-affect-your-rrsp-prpp-deduction-limit.html";

function required<T>(item: T | null | undefined): T {
  if (item == null) throw Error("Missing CRA field");
  return item;
}

function amount(value: string) {
  const plain = required(value).replace(/^\$/, "").replaceAll(",", "");
  if (!/^\d+(\.\d+)?$/.test(plain)) throw Error("Invalid CRA number");
  return Number(plain);
}

function documentData(html: string) {
  const doc = parseDocument(html);
  const clean = (node: Parameters<typeof textContent>[0]) =>
    textContent(node).replace(/\s+/g, " ").trim();
  const rows = tags("tr", doc).map((row) =>
    row.children.filter((c) => c.type === "tag").map(clean),
  );
  return {
    title: tags("h1", doc).map(clean).join(" "),
    paragraphs: tags("p", doc).map(clean),
    rows,
    text: clean(doc),
  };
}

export function investments(limits: string, savings: string, retirement: string) {
  const { rows } = documentData(limits);
  function table(header: string) {
    const start = rows.findIndex((r) => r[0] === "Year" && r.includes(header));
    if (start < 0) throw Error("Unknown registered plans table");
    const data = new Map<string, string[]>();
    for (const row of rows.slice(start + 1)) {
      if (!/^\d{4}$/.test(row[0])) break;
      data.set(row[0], row);
    }
    return (year: string, column: string) =>
      amount(required(data.get(year))[rows[start].indexOf(column)]);
  }
  const pension = table("RRSP dollar limit");
  const savingsLimit = table("TFSA dollar limit");
  const room = required(
    documentData(savings).text.match(
      /participation room in the year you open your first FHSA is \$([\d,]+)/i,
    ),
  );
  const rate = required(
    documentData(retirement).text.match(
      /(\d+(?:\.\d+)?)% of your earned income in the previous year/i,
    ),
  );
  return (year: string) => ({
    rrsp: pension(year, "RRSP dollar limit"),
    tfsa: savingsLimit(year, "TFSA dollar limit"),
    fhsa: amount(room[1]),
    rrspRate: amount(rate[1]) / 100,
    ympe: pension(year, "YMPE"),
    yampe: pension(year, "YAMPE"),
  });
}

export function payroll(
  html: string,
  source: string,
  limits: ReturnType<typeof investments>,
  january?: Rules,
): Rules {
  const { title, paragraphs, rows } = documentData(html);
  const [, month, year] = required(
    title.match(/Payroll Deductions Formulas.*Effective\s+(January|July)\s*1,\s*(\d{4})/i),
  );
  const july = month.toLowerCase() === "july";
  const effective = year + (july ? "-07-01" : "-01-01");
  // Chapter 8 lists the effective tables before the prior-year comparison.
  function find(name: string, key: string) {
    const i = rows.findIndex((r) => r[0] === name && r[1] === key);
    if (i < 0) throw Error("Missing payroll table " + name);
    return i;
  }
  function brackets(name: string, code: string) {
    const i = find(name, "A");
    const rates = rows[i + 1];
    if (rates[0] !== code) throw Error("Missing bracket rates");
    return rows[i]
      .slice(2)
      .filter(Boolean)
      .map((v, j) => [amount(v), amount(rates[j + 1])]);
  }
  const f = find("Federal", "BPAF");
  const on = rows.findIndex((r, i) => i > f && r[0] === "ON");
  if (on < 0 || rows[f - 1][5] !== "CEA" || rows[f - 1][6] !== "S2")
    throw Error("Unexpected credit columns");
  const common = {
    effective,
    source,
    ...limits(year),
    federal: brackets("Federal", "R"),
    ontario: brackets("ON", "V"),
    employment: amount(rows[f][5]),
    provincialBpa: amount(rows[on][1]),
    reduction: amount(rows[on][6]),
    surtax: [1, 2].map((i) => rows[on + i].slice(0, 2).map(amount)),
  };
  // July supplements may explicitly omit entire unchanged chapters.
  if (
    july &&
    january?.effective === year + "-01-01" &&
    paragraphs.some((p) => /no updates to Chapter 2\b/i.test(p)) &&
    paragraphs.some((p) => /Option 1 .*Tax formulas have not changed/i.test(p)) &&
    paragraphs.some((p) => /Canada Pension Plan contributions .*have not changed/i.test(p)) &&
    paragraphs.some((p) => /employment insurance premiums .*have not changed/i.test(p)) &&
    !paragraphs.some((p) => /BPAF =|^V2 =/.test(p)) &&
    !rows.some((r) => r[0] === "CPP (Canada except QC)")
  ) {
    if (
      common.ympe !== january.ympe ||
      common.yampe !== january.yampe ||
      common.federal.slice(-2).some(([start], i) => start !== january.federal[i + 3][0])
    )
      throw Error("Incomplete July supplement");
    return { ...january, ...common };
  }

  function bpa(sign: string, threshold: number) {
    const line = required(paragraphs.find((p) => p.startsWith("Where NI* " + sign)));
    const [, start, value] = required(line.match(/\$([\d,]+), BPAF = \$([\d,]+)/));
    if (amount(start) !== threshold) throw Error("BPA phaseout mismatch");
    return amount(value);
  }
  const v2 = paragraphs.findIndex((p) => p.startsWith("V2 = Where"));
  if (v2 < 0) throw Error("Missing health premium");
  const health = Array.from({ length: 5 }, (_, i) => {
    const j = v2 + 2 + 3 * i;
    const cap = amount(required(paragraphs[j].match(/^\(i\) \$([\d,]+)/))[1]);
    const [, rate, start] = required(paragraphs[j + 1].match(/(0\.\d+) × \(A [–-] \$([\d,]+)\)/));
    return [amount(start), amount(rate), cap];
  });
  const [cpp, base, first, second] = rows.filter((r) => r[0] === "CPP (Canada except QC)");
  const ei = required(rows.find((r) => r[0] === "Canada except QC"));
  const check = (a: number, b: number) => {
    if (Math.abs(a - b) > 0.005) throw Error("Payroll totals disagree");
  };
  for (const row of [cpp, base, first, second]) check(amount(row[1]), common.ympe);
  check(amount(second[2]), common.yampe);
  check(amount(base[2]) + amount(first[2]), amount(cpp[4]));
  check((common.ympe - amount(cpp[2])) * amount(base[2]), amount(base[3]));
  check((common.ympe - amount(cpp[2])) * amount(first[2]), amount(first[3]));
  check((common.ympe - amount(cpp[2])) * amount(cpp[4]), amount(cpp[5]));
  check((common.yampe - common.ympe) * amount(second[4]), amount(second[5]));
  check(amount(ei[1]) * amount(ei[2]), amount(ei[4]));
  return {
    ...common,
    health,
    bpaMax: bpa("≤", common.federal[3][0]),
    bpaMin: bpa("≥", common.federal[4][0]),
    exemption: amount(cpp[2]),
    base: amount(base[2]),
    first: amount(first[2]),
    second: amount(second[4]),
    eiLimit: amount(ei[1]),
    eiRate: amount(ei[2]),
  };
}

async function download(url: string) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(20000),
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) throw Error("CRA HTTP " + response.status);
  return response.text();
}

async function links(url: string, pattern: RegExp) {
  const doc = parseDocument(await download(url));
  const found = new Set<string>();
  for (const a of tags("a", doc)) {
    const href = a.attribs.href;
    if (
      href &&
      pattern.test(href) &&
      href.startsWith("/en/revenue-agency/services/forms-publications/payroll/")
    )
      found.add("https://www.canada.ca" + href);
  }
  if (!found.size || found.size > 4) throw Error("Unexpected T4127 links");
  return [...found];
}

export async function publications() {
  const [pages, pension, savings, retirement] = await Promise.all([
    links(index, /\/t4127-(jan|jul)\.html$/),
    download(plans),
    download(fhsa),
    download(rrsp),
  ]);
  const limits = investments(pension, savings, retirement);
  const documents = await Promise.all(
    pages.map(async (page) => {
      const [source] = await links(
        page,
        /\/t4127-(jan|jul)-payroll-deductions-formulas(-computer-programs)?\.html$/,
      );
      return { source, html: await download(source) };
    }),
  );
  return { limits, documents };
}
