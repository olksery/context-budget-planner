export interface SectionSpec {
  name: string;
  weight: number;
  min: number;
  max: number;
}

export interface Allocation {
  name: string;
  weight: number;
  min: number;
  max: number;
  tokens: number;
  share: number;
}

export interface BudgetPlan {
  window: number;
  sections: Allocation[];
}

export class PlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlanError';
  }
}

function positive(value: string, field: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new PlanError(`${field} must be positive`);
  }
  return parsed;
}

function count(value: string, field: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new PlanError(`${field} must be a non-negative integer`);
  }
  return parsed;
}

function validKey(key: string): boolean {
  if (key.length === 0) return false;
  const first = key[0];
  if (!((first >= 'A' && first <= 'Z') || (first >= 'a' && first <= 'z'))) return false;
  for (let index = 1; index < key.length; index += 1) {
    const ch = key[index];
    const ok = (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch === '_' || ch === '-';
    if (!ok) return false;
  }
  return true;
}

export function parsePlan(text: string): SectionSpec[] {
  const sections: SectionSpec[] = [];
  const seen = new Set<string>();
  let current: SectionSpec | null = null;

  const lines = text.split(String.fromCharCode(10));
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (line === '' || line.startsWith(';') || line.startsWith('#')) {
      continue;
    }

    if (line.startsWith('[') && line.endsWith(']')) {
      const name = line.slice(1, -1).trim();
      if (name === '') {
        throw new PlanError(`empty section on line ${index + 1}`);
      }
      if (seen.has(name)) {
        throw new PlanError(`duplicate section ${name}`);
      }
      seen.add(name);
      current = { name, weight: 1, min: 0, max: Number.POSITIVE_INFINITY };
      sections.push(current);
      continue;
    }

    if (current === null) {
      throw new PlanError(`key outside section on line ${index + 1}`);
    }

    const eq = line.indexOf('=');
    if (eq === -1) {
      throw new PlanError(`bad line ${index + 1}: ${line}`);
    }
    const key = line.slice(0, eq).trim().toLowerCase();
    const value = line.slice(eq + 1).trim();
    if (!validKey(key)) {
      throw new PlanError(`bad key on line ${index + 1}`);
    }
    if (key === 'weight') {
      current.weight = positive(value, `${current.name}.weight`);
    } else if (key === 'min') {
      current.min = count(value, `${current.name}.min`);
    } else if (key === 'max') {
      current.max = count(value, `${current.name}.max`);
    } else {
      throw new PlanError(`unknown key ${key} in ${current.name}`);
    }
  }

  if (sections.length === 0) {
    throw new PlanError('plan has no sections');
  }
  for (const section of sections) {
    if (section.max < section.min) {
      throw new PlanError(`${section.name}.max is below min`);
    }
  }
  return sections;
}

export function allocate(specs: SectionSpec[], window: number): BudgetPlan {
  if (!Number.isInteger(window) || window <= 0) {
    throw new PlanError('window must be a positive integer');
  }

  const floorTotal = specs.reduce((sum, spec) => sum + spec.min, 0);
  if (floorTotal > window) {
    throw new PlanError('window is below minimum total');
  }

  const ceilings = specs.map((spec) => Math.min(spec.max, window));
  const ceilingTotal = ceilings.reduce((sum, value) => sum + value, 0);
  if (ceilingTotal < window) {
    throw new PlanError('window is above maximum total');
  }

  const tokens = specs.map((spec) => spec.min);
  let remaining = window - floorTotal;

  while (remaining > 0) {
    let best = -1;
    let bestScore = -1;
    for (let index = 0; index < specs.length; index += 1) {
      if (tokens[index] >= ceilings[index]) {
        continue;
      }
      const extra = tokens[index] - specs[index].min;
      const score = specs[index].weight / (extra + 1);
      if (score > bestScore) {
        bestScore = score;
        best = index;
      }
    }
    if (best === -1) {
      throw new PlanError('window cannot be allocated');
    }
    tokens[best] += 1;
    remaining -= 1;
  }

  return {
    window,
    sections: specs.map((spec, index) => ({
      name: spec.name,
      weight: spec.weight,
      min: spec.min,
      max: ceilings[index],
      tokens: tokens[index],
      share: tokens[index] / window,
    })),
  };
}

function csvCell(value: string): string {
  const quote = String.fromCharCode(34);
  const newline = String.fromCharCode(10);
  const needsQuotes = value.includes(',') || value.includes(quote) || value.includes(newline);
  if (needsQuotes) {
    const escaped = value.split(quote).join(quote + quote);
    return quote + escaped + quote;
  }
  return value;
}

export function formatCsv(plan: BudgetPlan): string {
  const rows = ['section,weight,min,max,tokens,share'];
  for (const section of plan.sections) {
    rows.push(
      [
        csvCell(section.name),
        String(section.weight),
        String(section.min),
        String(section.max),
        String(section.tokens),
        section.share.toFixed(4),
      ].join(','),
    );
  }
  return rows.join(String.fromCharCode(10));
}
