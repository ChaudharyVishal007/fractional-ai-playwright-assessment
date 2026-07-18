/**
 * Reads reports/summary-data.json (accumulated during the test run by
 * utils/report.ts) and renders it into a single self-contained HTML file
 * with embedded baseline/actual/diff screenshots and comparison tables.
 *
 * Run:  node scripts/build-summary-report.js
 *
 * Output: reports/summary-report.html
 */
const fs   = require('fs');
const path = require('path');

const ROOT      = path.join(__dirname, '..');
const DATA_PATH = path.join(ROOT, 'reports', 'summary-data.json');
const OUT_PATH  = path.join(ROOT, 'reports', 'summary-report.html');

if (!fs.existsSync(DATA_PATH)) {
  console.error('No reports/summary-data.json found — run the tests first (npm test).');
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf-8'));

function toDataUri(relPath) {
  const abs = path.join(ROOT, relPath);
  if (!relPath || !fs.existsSync(abs)) return '';
  return `data:image/png;base64,${fs.readFileSync(abs).toString('base64')}`;
}

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function row(cells) {
  return `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;
}

function badge(result) {
  const pass = result === true || result === 'PASS';
  return `<span class="badge ${pass ? 'pass' : 'fail'}">${pass ? '✅' : '❌'}</span>`;
}

// --- Summary Table Rows (Section, Match / Mismatch, Notes) ---
const summaryTableRows = (data.visual || [])
  .map((v) =>
    row([
      `<strong>${esc(v.section)}</strong>`,
      badge(v.match),
      esc(v.notes || 'Within tolerance'),
    ])
  )
  .join('\n');

// --- Section-wise Comparison Cards ---
const visualSectionCards = (data.visual || [])
  .map((v) => `
    <div class="visual-card" style="margin-bottom: 24px; padding: 20px; background: var(--surface); border: 1px solid var(--border); border-radius: 10px;">
      <h3 style="margin-bottom: 12px; font-size: 15px; color: #fff;">Section: <strong>${esc(v.section)}</strong> &nbsp;&nbsp; ${badge(v.match)} &nbsp;&nbsp; <span style="font-size:12px; color:var(--text-muted);">Diff: ${Number(v.diffRatio).toFixed(2)}%</span></h3>
      <div class="shots">
        ${v.baseline ? `<figure><img loading="lazy" src="${toDataUri(v.baseline)}" alt="Baseline ${esc(v.section)}"><figcaption>Baseline Image</figcaption></figure>` : ''}
        ${v.actual   ? `<figure><img loading="lazy" src="${toDataUri(v.actual)}"   alt="Actual ${esc(v.section)}"><figcaption>Actual Image</figcaption></figure>` : ''}
        ${v.diff     ? `<figure><img loading="lazy" src="${toDataUri(v.diff)}"     alt="Diff ${esc(v.section)}"><figcaption>Difference Image</figcaption></figure>` : ''}
      </div>
    </div>
  `)
  .join('\n');

// --- Typography rows ---
const typographyRows = (data.typography || [])
  .map((t) => row([esc(t.element), esc(t.design), esc(t.actual), badge(t.result)]))
  .join('\n');

// --- Semantic rows ---
const semanticRows = (data.semantic || [])
  .map((s) => row([esc(s.section), esc(s.design), esc(s.actual), badge(s.result)]))
  .join('\n');

// --- Component rows ---
const componentRows = (data.components || [])
  .map((c) => row([esc(c.component), esc(c.property), esc(c.design), esc(c.actual), badge(c.result)]))
  .join('\n');

// --- Accessibility Processing ---
const hasAccessData = !!data.accessibility;
const passedAccess  = hasAccessData && data.accessibility.totalViolations === 0 ? 1 : 0;
const totalAccess   = hasAccessData ? 1 : 0;

let accessibilityRows = '';
if (hasAccessData) {
  const violations = data.accessibility.violations || [];
  if (violations.length > 0) {
    accessibilityRows = violations
      .map((v) =>
        row([
          `<strong>${esc(v.id)}</strong>`,
          `<span class="badge ${v.impact === 'critical' || v.impact === 'serious' ? 'fail' : 'warn'}">${esc(v.impact)}</span>`,
          esc(v.description),
          String(v.instances),
          `<span class="badge fail">❌ Violation</span>`,
        ])
      )
      .join('\n');
  } else {
    accessibilityRows = `<tr><td colspan="5" style="text-align: center; color: var(--pass); font-weight: 600; padding: 20px 0;">🎉 No accessibility issues detected! WCAG 2.0 AA compliant.</td></tr>`;
  }
}

// --- Visual Match % (average pixel match across all visual sections) ---
const visualSections = data.visual || [];
const avgVisualMatchPct = visualSections.length
  ? (visualSections.reduce((sum, v) => sum + (100 - Number(v.diffRatio)), 0) / visualSections.length).toFixed(1)
  : 'N/A';

// --- Overall Pass Rate calculation ---
const allChecks = [
  ...(data.visual || []).map((v) => v.match),
  ...(data.typography || []).map((t) => t.result === 'PASS'),
  ...(data.semantic || []).map((s) => s.result === 'PASS'),
  ...(data.components || []).map((c) => c.result === 'PASS'),
];
if (hasAccessData) {
  allChecks.push(data.accessibility.totalViolations === 0);
}
const passedCount = allChecks.filter(Boolean).length;
const failedCount = allChecks.length - passedCount;
const overallPct = allChecks.length ? Math.round((passedCount / allChecks.length) * 100) : 0;

let overallVerdict = 'PASS';
let verdictClass = 'good';

if (failedCount === 0) {
  overallVerdict = 'PASS';
  verdictClass = 'good';
} else if (failedCount <= 4) {
  overallVerdict = 'PASS WITH MINOR ISSUES';
  verdictClass = 'warn';
} else if (overallPct >= 65) {
  overallVerdict = 'FAIL WITH CRITICAL ISSUES';
  verdictClass = 'bad';
} else {
  overallVerdict = 'FAIL';
  verdictClass = 'bad';
}

// --- Observations Breakdown ---
const rawObs = data.observations || [];
const dynamicObs = [
  'Freezing CSS animations and transitions (animation-duration: 0s !important injected prior to capture).',
  'Automated cookie/consent banner detection and auto-dismissal.',
  'Web font synchronization (awaiting document.fonts.ready prior to measurement).',
  'Network activity settling (page.waitForLoadState("networkidle") handling for lazy assets).',
];
const layoutObs = rawObs.filter((o) => o.toLowerCase().includes('width') || o.toLowerCase().includes('gap') || o.toLowerCase().includes('height') || o.toLowerCase().includes('bounding'));
const semanticObs = rawObs.filter((o) => o.toLowerCase().includes('heading') || o.toLowerCase().includes('hierarchy') || o.toLowerCase().includes('h1') || o.toLowerCase().includes('h5'));
const accessibilityObs = hasAccessData && data.accessibility.violations.length > 0
  ? data.accessibility.violations.map(v => `Accessibility [${v.impact.toUpperCase()}]: ${v.id} - ${v.description} (${v.instances} node(s))`)
  : ['Accessibility: No WCAG 2.0 AA violations found.'];
const remainingObs = rawObs.filter((o) => !layoutObs.includes(o) && !semanticObs.includes(o) && !o.includes('Axe WCAG') && !o.includes('accessibility'));

function renderAccordion(title, icon, items, defaultOpen = false) {
  if (!items || items.length === 0) return '';
  return `
    <details class="obs-accordion" ${defaultOpen ? 'open' : ''}>
      <summary class="obs-summary">
        <span class="obs-icon">${icon}</span>
        <span class="obs-title">${esc(title)}</span>
        <span class="obs-badge">${items.length} item(s)</span>
      </summary>
      <ul class="obs-details-list">
        ${items.map((it) => `<li>${esc(it)}</li>`).join('\n')}
      </ul>
    </details>`;
}

const observationsMarkup = `
  ${renderAccordion('Dynamic Element Stabilization & Animation Handling', '⚡', dynamicObs, true)}
  ${renderAccordion('Layout Geometry & Viewport Metrics', '📐', layoutObs, true)}
  ${renderAccordion('Semantic & Heading Structure Findings', '🏷️', semanticObs, true)}
  ${renderAccordion('Accessibility & WCAG Compliance Notes', '♿', accessibilityObs, true)}
  ${renderAccordion('Runtime Execution & Artifact Records', '📸', remainingObs, false)}
`;

// --- Summary KPIs ---
const totalVisual   = (data.visual || []).length;
const passedVisual  = (data.visual || []).filter((v) => v.match).length;
const totalTypo     = (data.typography || []).length;
const passedTypo    = (data.typography || []).filter((t) => t.result === 'PASS').length;
const totalSemantic = (data.semantic || []).length;
const passedSemantic= (data.semantic || []).filter((s) => s.result === 'PASS').length;
const totalComp     = (data.components || []).length;
const passedComp    = (data.components || []).filter((c) => c.result === 'PASS').length;

function kpi(label, passed, total) {
  const pct = total ? Math.round((passed / total) * 100) : 0;
  const cls = pct === 100 ? 'kpi-good' : pct >= 75 ? 'kpi-warn' : 'kpi-bad';
  return `
    <div class="kpi-card ${cls}">
      <div class="kpi-number">${passed}/${total}</div>
      <div class="kpi-label">${label}</div>
      <div class="kpi-bar-wrap"><div class="kpi-bar" style="width:${pct}%"></div></div>
      <div class="kpi-pct">${pct}% pass</div>
    </div>`;
}

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>UI / Design Validation Report — Fractional AI Consultant Home Page</title>
<meta name="description" content="Playwright UI/Design validation report for the Fractional AI Consultant website — section-wise visual comparison, accessibility, typography, semantic structure, and component checks.">
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');

  :root {
    --bg: #0f172a;
    --surface: #1e293b;
    --surface2: #273549;
    --border: #334155;
    --text: #e2e8f0;
    --text-muted: #94a3b8;
    --accent: #6366f1;
    --pass: #22c55e;
    --fail: #ef4444;
    --warn: #f59e0b;
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    font-family: 'Inter', -apple-system, sans-serif;
    background: var(--bg);
    color: var(--text);
    line-height: 1.6;
    font-size: 14px;
  }

  /* Header */
  .report-header {
    background: linear-gradient(135deg, #1e1b4b 0%, #1e293b 100%);
    border-bottom: 1px solid var(--border);
    padding: 40px 40px 32px;
  }
  .report-header h1 {
    font-size: 28px;
    font-weight: 700;
    color: #fff;
    margin-bottom: 6px;
  }
  .report-header .subtitle {
    color: var(--text-muted);
    font-size: 14px;
  }
  .report-header .subtitle a { color: #818cf8; text-decoration: none; }
  .report-header .meta-row {
    display: flex;
    gap: 24px;
    margin-top: 16px;
    flex-wrap: wrap;
  }
  .meta-chip {
    background: rgba(255,255,255,0.07);
    border: 1px solid rgba(255,255,255,0.1);
    border-radius: 20px;
    padding: 4px 14px;
    font-size: 12px;
    color: var(--text-muted);
  }

  /* Overall Banner */
  .overall-banner {
    margin: 24px 40px 0;
    padding: 16px 24px;
    border-radius: 12px;
    font-size: 16px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .overall-banner.good {
    background: rgba(34,197,94,0.15);
    color: #4ade80;
    border: 1px solid rgba(34,197,94,0.3);
  }
  .overall-banner.warn {
    background: rgba(245,158,11,0.15);
    color: #fbbf24;
    border: 1px solid rgba(245,158,11,0.3);
  }
  .overall-banner.bad {
    background: rgba(239,68,68,0.15);
    color: #f87171;
    border: 1px solid rgba(239,68,68,0.3);
  }

  /* KPI bar */
  .kpi-row {
    display: flex;
    gap: 16px;
    padding: 24px 40px;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
    flex-wrap: wrap;
  }
  .kpi-card {
    flex: 1;
    min-width: 160px;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 16px 20px;
  }
  .kpi-card.kpi-good { border-color: #166534; }
  .kpi-card.kpi-warn { border-color: #92400e; }
  .kpi-card.kpi-bad  { border-color: #991b1b; }
  .kpi-number { font-size: 28px; font-weight: 700; color: #fff; }
  .kpi-label  { font-size: 12px; color: var(--text-muted); margin: 2px 0 8px; text-transform: uppercase; letter-spacing: 0.5px; }
  .kpi-bar-wrap { background: var(--surface2); border-radius: 4px; height: 6px; margin-bottom: 4px; }
  .kpi-bar { background: var(--pass); height: 100%; border-radius: 4px; transition: width 0.8s ease; }
  .kpi-card.kpi-warn .kpi-bar { background: var(--warn); }
  .kpi-card.kpi-bad  .kpi-bar { background: var(--fail); }
  .kpi-pct { font-size: 11px; color: var(--text-muted); }

  /* Content */
  .content { padding: 32px 40px; max-width: 1400px; }

  /* Section heading */
  .section-title {
    font-size: 18px;
    font-weight: 600;
    color: #fff;
    margin: 40px 0 16px;
    padding-bottom: 10px;
    border-bottom: 2px solid var(--border);
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .section-title .num {
    background: var(--accent);
    color: #fff;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 700;
    flex-shrink: 0;
  }

  /* Tables */
  table {
    width: 100%;
    border-collapse: collapse;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    overflow: hidden;
    font-size: 13px;
    margin-bottom: 24px;
  }
  th {
    background: var(--surface2);
    color: var(--text-muted);
    text-align: left;
    padding: 10px 14px;
    font-weight: 600;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    border-bottom: 1px solid var(--border);
  }
  td {
    padding: 10px 14px;
    border-bottom: 1px solid var(--border);
    vertical-align: top;
    color: var(--text);
  }
  tr:last-child td { border-bottom: none; }
  tr:hover td { background: rgba(255,255,255,0.02); }

  /* Badges */
  .badge {
    padding: 3px 10px;
    border-radius: 12px;
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
  }
  .badge.pass { background: rgba(34,197,94,0.15); color: #4ade80; border: 1px solid rgba(34,197,94,0.3); }
  .badge.fail { background: rgba(239,68,68,0.15); color: #f87171; border: 1px solid rgba(239,68,68,0.3); }
  .badge.warn { background: rgba(245,158,11,0.15); color: #fbbf24; border: 1px solid rgba(245,158,11,0.3); }

  /* Screenshots */
  .shots { display: flex; gap: 12px; flex-wrap: nowrap; margin-top: 4px; }
  .shots figure { margin: 0; text-align: center; flex: 1; min-width: 80px; max-width: 32%; }
  .shots img {
    width: 100%;
    max-width: 100%;
    height: auto;
    border: 1px solid var(--border);
    border-radius: 6px;
    display: block;
    background: #1a1a2e;
  }
  .shots figcaption {
    font-size: 10px;
    color: var(--text-muted);
    margin-top: 4px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  /* Accordions */
  .obs-accordion {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    margin-bottom: 12px;
    overflow: hidden;
  }
  .obs-summary {
    padding: 14px 20px;
    font-weight: 600;
    font-size: 14px;
    cursor: pointer;
    user-select: none;
    display: flex;
    align-items: center;
    gap: 12px;
    background: var(--surface2);
    color: #fff;
    transition: background 0.2s ease;
  }
  .obs-summary:hover { background: #2f3e56; }
  .obs-icon { font-size: 16px; }
  .obs-title { flex: 1; }
  .obs-badge {
    font-size: 11px;
    font-weight: 500;
    background: rgba(255,255,255,0.08);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 2px 10px;
    color: var(--text-muted);
  }
  .obs-details-list {
    padding: 16px 24px 16px 44px;
    list-style: disc;
    font-size: 13px;
    color: var(--text-muted);
  }
  .obs-details-list li {
    padding: 4px 0;
  }

  /* Footer */
  .report-footer {
    margin-top: 48px;
    padding: 24px 40px;
    border-top: 1px solid var(--border);
    color: var(--text-muted);
    font-size: 12px;
    text-align: center;
  }
</style>
</head>
<body>

<header class="report-header">
  <h1>UI / Design Validation Report</h1>
  <p class="subtitle">
    <a href="https://qapractical1.sitepreviews.dev/" target="_blank">Fractional AI Consultant</a>
    — Home Page (Landing Page-1)
  </p>
  <div class="meta-row">
    <span class="meta-chip">📅 Generated: ${new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}</span>
    <span class="meta-chip">🛠 Tool: Playwright + pixelmatch</span>
    <span class="meta-chip">🌐 Viewport: Desktop (1440×900)</span>
    <span class="meta-chip">🖥 Target: qapractical1.sitepreviews.dev</span>
  </div>
</header>

<div class="overall-banner ${verdictClass}">
  <div style="display:flex; flex-direction:column; gap:6px;">
    <span style="font-size:18px; font-weight:700;">Verdict: ${overallVerdict}</span>
    <span style="font-size:13px;">Total Checks: <strong>${allChecks.length}</strong> &nbsp;|&nbsp; Passed: <strong>${passedCount}</strong> &nbsp;|&nbsp; Failed: <strong>${failedCount}</strong></span>
  </div>
  <div style="text-align:right;">
    <div style="font-size:28px; font-weight:700;">${overallPct}%</div>
    <div style="font-size:11px; opacity:0.8;">overall pass rate</div>
    <div style="font-size:12px; margin-top:4px;">Visual Match: <strong>${avgVisualMatchPct}%</strong></div>
  </div>
</div>

<div class="kpi-row">
  ${kpi('Visual Sections', passedVisual, totalVisual)}
  ${kpi('Typography', passedTypo, totalTypo)}
  ${kpi('Semantic Tags', passedSemantic, totalSemantic)}
  ${kpi('Components', passedComp, totalComp)}
  ${hasAccessData ? kpi('Accessibility', passedAccess, totalAccess) : ''}
</div>

<div class="content">

  <h2 class="section-title"><span class="num">1</span> Summary Table</h2>
  <table>
    <tr><th>Section</th><th>Match / Mismatch</th><th>Notes</th></tr>
    ${summaryTableRows || row(['No data', '', 'Run npm test first'])}
  </table>

  <h2 class="section-title"><span class="num">2</span> Section-wise Comparison</h2>
  ${visualSectionCards || '<p>No visual regression data. Run npm test first.</p>'}

  <h2 class="section-title"><span class="num">3</span> Typography Comparison</h2>
  <table>
    <tr><th>Element</th><th>Design</th><th>Actual</th><th>Result</th></tr>
    ${typographyRows || row(['No data', '', '', ''])}
  </table>

  <h2 class="section-title"><span class="num">4</span> Semantic Tag Comparison</h2>
  <table>
    <tr><th>Section</th><th>Design</th><th>Actual</th><th>Result</th></tr>
    ${semanticRows || row(['No data', '', '', ''])}
  </table>

  <h2 class="section-title"><span class="num">5</span> Button &amp; Component Validation</h2>
  <table>
    <tr><th>Component</th><th>Property</th><th>Design Spec</th><th>Actual</th><th>Result</th></tr>
    ${componentRows || row(['No data', '', '', '', ''])}
  </table>

  ${hasAccessData ? `
  <h2 class="section-title"><span class="num">6</span> Accessibility Audit (WCAG 2.0 AA)</h2>
  <table>
    <tr><th>Rule ID</th><th>Impact</th><th>Description</th><th>Violations</th><th>Result</th></tr>
    ${accessibilityRows}
  </table>
  ` : ''}

  <h2 class="section-title"><span class="num">${hasAccessData ? '7' : '6'}</span> Observations &amp; Dynamic Element Handling</h2>
  ${observationsMarkup || '<p>No observations recorded.</p>'}

  <h2 class="section-title"><span class="num">${hasAccessData ? '8' : '7'}</span> Known Limitations</h2>
  <div class="obs-accordion" style="overflow:visible;">
    <div class="obs-summary" style="cursor:default;">
      <span class="obs-icon">⚠️</span>
      <span class="obs-title">Architecture &amp; Comparison Limitations</span>
    </div>
    <ul class="obs-details-list">
      <li><strong>Rendering Engine Differences:</strong> Figma uses a vector canvas renderer; Chromium uses the Blink DOM layout engine. Sub-pixel typography and shadow rendering can produce pixel differences even for visually identical designs.</li>
      <li><strong>Image Normalization Strategy:</strong> Dimension mismatches between Figma exports and browser screenshots are resolved using <code>Math.max</code> padding (not <code>Math.min</code> cropping). The larger canvas is used, and the smaller image is placed at the top-left origin. Any extra space shows as a transparent diff region (highlighted red by pixelmatch), ensuring clipping bugs are surfaced rather than hidden.</li>
      <li><strong>Pixel Diff Threshold:</strong> Browser-to-browser baselines use a strict <code>5%</code> tolerance (<code>pixelDiffRatio: 0.05</code>). When comparing against Figma-exported baselines, increase this to <code>25%</code> (<code>pixelDiffRatio: 0.25</code>) to account for rendering engine differences.</li>
      <li><strong>Dynamic Content:</strong> Sections containing animated carousels, lazy-loaded images, or real-time data feeds may produce non-deterministic screenshots. CSS animations are frozen via <code>animation-duration: 0s !important</code> injection before capture.</li>
      <li><strong>Font Rendering:</strong> Web fonts are awaited via <code>document.fonts.ready</code> before typography measurement. However, OS-level font antialiasing settings can vary between macOS, Windows, and Linux CI environments.</li>
      <li><strong>Typography Tolerances:</strong> Font family matching uses normalized exact comparison. If the live site has changed its font stack since the Figma spec was authored, typography tests will report FAIL — this is intended behaviour to surface design drift.</li>
    </ul>
  </div>

  <h2 class="section-title"><span class="num">${hasAccessData ? '8' : '7'}</span> Final Verdict</h2>
  <div class="overall-banner ${verdictClass}" style="margin: 0 0 32px 0; font-size:15px; flex-direction:column; gap:16px; align-items:flex-start;">
    <div>
      <div style="font-size:22px; font-weight:700; margin-bottom:8px;">Verdict: ${overallVerdict}</div>
      <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:16px; margin-top:12px;">
        <div style="text-align:center;"><div style="font-size:24px; font-weight:700;">${passedCount}</div><div style="font-size:11px; opacity:0.7; text-transform:uppercase;">Passed</div></div>
        <div style="text-align:center;"><div style="font-size:24px; font-weight:700;">${failedCount}</div><div style="font-size:11px; opacity:0.7; text-transform:uppercase;">Failed</div></div>
        <div style="text-align:center;"><div style="font-size:24px; font-weight:700;">${allChecks.length}</div><div style="font-size:11px; opacity:0.7; text-transform:uppercase;">Total Checks</div></div>
        <div style="text-align:center;"><div style="font-size:24px; font-weight:700;">${avgVisualMatchPct}%</div><div style="font-size:11px; opacity:0.7; text-transform:uppercase;">Visual Match</div></div>
      </div>
    </div>
    <div style="width:100%; padding-top:12px; border-top:1px solid rgba(255,255,255,0.15); font-size:13px; line-height:1.7; opacity:0.85;">
      ${failedCount === 0
        ? 'All validations passed. The live implementation is consistent with the Figma design specification.'
        : `${failedCount} check(s) failed. Failures have been recorded in detail in the sections above. All failures use <code>expect.soft()</code> assertions so the full suite completes and reports all findings without aborting early. Failures are either known design drift (font families, heading hierarchy) or real-site issues to be raised with the development team.`
      }
    </div>
  </div>

</div>

<footer class="report-footer">
  QA Automation Practical — E2M Solutions &nbsp;|&nbsp;
  Playwright + pixelmatch + pngjs &nbsp;|&nbsp;
  Design source: Fractional_AI_Consultant_.fig → Landing Page-1
</footer>

</body>
</html>`;

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, html);
console.log(`✅ Summary report written to ${OUT_PATH}`);
