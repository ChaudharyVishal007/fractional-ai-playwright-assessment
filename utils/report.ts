import fs from 'fs';
import path from 'path';

/**
 * Accumulates test results into a single JSON file (summary-data.json).
 *
 * DESIGN NOTE: This module uses synchronous read→modify→write on a shared file.
 * This is safe because Playwright is configured with `workers: 1` (serial execution).
 * If parallelism is ever enabled, this must be replaced with a lock-file mechanism
 * or an in-memory accumulator passed via Playwright's `testInfo` fixtures.
 */

const RESULTS_PATH = path.join(__dirname, '..', 'reports', 'summary-data.json');

export interface SummaryData {
  visual: Array<{ section: string; match: boolean; diffRatio: number; notes: string; baseline: string; actual: string; diff: string }>;
  typography: Array<{ element: string; design: string; actual: string; result: 'PASS' | 'FAIL' }>;
  semantic: Array<{ section: string; design: string; actual: string; result: 'PASS' | 'FAIL' }>;
  components: Array<{ component: string; property: string; design: string; actual: string; result: 'PASS' | 'FAIL' }>;
  observations: string[];
  accessibility?: {
    totalViolations: number;
    violations: Array<{ id: string; impact: string; description: string; instances: number }>;
  };
}

function loadExisting(): SummaryData {
  if (fs.existsSync(RESULTS_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(RESULTS_PATH, 'utf-8'));
      return {
        visual: parsed.visual || [],
        typography: parsed.typography || [],
        semantic: parsed.semantic || [],
        components: parsed.components || [],
        observations: parsed.observations || [],
        accessibility: parsed.accessibility || undefined,
      };
    } catch {
      // Fallback on invalid JSON
    }
  }
  return { visual: [], typography: [], semantic: [], components: [], observations: [] };
}

export function appendResults(partial: Partial<SummaryData>): void {
  const data = loadExisting();

  for (const key of Object.keys(partial) as (keyof SummaryData)[]) {
    const items = partial[key];
    if (Array.isArray(items)) {
      if (key === 'observations') {
        // Prevent duplicate observation strings
        for (const obs of items as string[]) {
          if (!data.observations.includes(obs)) {
            data.observations.push(obs);
          }
        }
      } else if (key === 'visual') {
        // Replace matching section visual entry or append
        for (const item of items as SummaryData['visual']) {
          const idx = data.visual.findIndex((v) => v.section === item.section);
          if (idx >= 0) {
            data.visual[idx] = item;
          } else {
            data.visual.push(item);
          }
        }
      } else if (key === 'typography') {
        // Replace matching typography element entry or append
        for (const item of items as SummaryData['typography']) {
          const idx = data.typography.findIndex((t) => t.element === item.element);
          if (idx >= 0) {
            data.typography[idx] = item;
          } else {
            data.typography.push(item);
          }
        }
      } else if (key === 'semantic') {
        // Replace matching semantic section entry or append
        for (const item of items as SummaryData['semantic']) {
          const idx = data.semantic.findIndex((s) => s.section === item.section);
          if (idx >= 0) {
            data.semantic[idx] = item;
          } else {
            data.semantic.push(item);
          }
        }
      } else if (key === 'components') {
        // Replace matching component property entry or append
        for (const item of items as SummaryData['components']) {
          const idx = data.components.findIndex((c) => c.component === item.component && c.property === item.property);
          if (idx >= 0) {
            data.components[idx] = item;
          } else {
            data.components.push(item);
          }
        }
      }
    }
  }

  if (partial.accessibility) {
    data.accessibility = partial.accessibility;
  }

  fs.mkdirSync(path.dirname(RESULTS_PATH), { recursive: true });
  fs.writeFileSync(RESULTS_PATH, JSON.stringify(data, null, 2));
}

export function resetResults(): void {
  fs.mkdirSync(path.dirname(RESULTS_PATH), { recursive: true });
  fs.writeFileSync(
    RESULTS_PATH,
    JSON.stringify({ visual: [], typography: [], semantic: [], components: [], observations: [] }, null, 2)
  );
}

export { RESULTS_PATH };
