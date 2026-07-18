# 🎯 Playwright UI / Design Validation Framework

This repository contains a **production-quality UI & Design Validation Automation framework** built with **Playwright, TypeScript, and PixelMatch**. It is designed to validate the live implementation of the **Fractional AI Consultant** web application against its authoritative Figma design reference.

The framework combines **pixel-level visual regression** with **logical DOM assertions** (typography, layout, semantics, component properties, and accessibility) to detect design drift.

---

## 🗂️ Table of Contents
1. [⚙️ Setup Instructions](#%EF%B8%8F-setup-instructions)
2. [🚀 Running Tests](#-running-tests)
3. [📊 Generating the Executive HTML Report](#-generating-the-executive-html-report)
4. [📐 Core Architecture & Figma Sync Strategy](#-core-architecture--figma-sync-strategy)
5. [🛡️ Test Stability & Anti-Flakiness Mitigations](#%EF%B8%8F-test-stability--anti-flakiness-mitigations)
6. [📂 Repository Directory Map](#-repository-directory-map)

---

## ⚙️ Setup Instructions

### 1. Prerequisites
Ensure you have [Node.js (v18+)](https://nodejs.org/) installed.

### 2. Clone and Install Dependencies
Install the required packages and download Playwright's Chromium binary:
```bash
# Install npm dependencies
npm install

# Install Chromium browser binary for Playwright
npx playwright install chromium
```

### 3. Configure Environment Variables
Copy the template `.env.example` file and create a `.env` file:
```bash
cp .env.example .env
```
Open the `.env` file and insert the credentials and Figma access details:
```env
TARGET_URL=https://qapractical1.sitepreviews.dev/
POPUP_USER=iamdev
POPUP_PASS=letmein

# Figma API Configuration (Required for automated baseline sync)
FIGMA_TOKEN=your_figma_personal_access_token
FIGMA_FILE_KEY=M2TlXXRwVQDIcnRNCmEPKP
```

---

## 🚀 Running Tests

All tests run in **serial mode (1 worker)** to prevent resource race conditions when writing test reports.

### Run All Validation Tests
Runs the complete desktop test suite (visual regression, typography, layout, component styles, and semantic hierarchy):
```bash
npm test
```

### Run Specific Test Modules
You can run individual validation suites separately:
```bash
# Run only section-wise visual regression
npm run test:visual

# Run typography audits (font family, size, weight, color)
npm run test:typography

# Run semantic structure checks (heading hierarchy, SEO tags)
npm run test:semantic

# Run layout spacing and grid alignment checks
npm run test:layout

# Run keyboard navigation & alt text check (Accessibility)
npm run test:accessibility
```

---

## 📊 Generating the Executive HTML Report

After the test run completes, run the reporter script to compile a single, self-contained executive dashboard:

```bash
# 1. Compile summary-report.html
node scripts/build-summary-report.js
```

### 📋 Accessing the Report
*   **Path**: `reports/summary-report.html`
*   **Design**: Opening this file in any browser displays a rich dashboard.
*   **Base64 Integration**: All comparison screenshots (Baseline, Actual, and Diff) are **fully embedded as Base64 strings** inside the HTML. You can share, email, or download this file standalone without losing any images.

---

## 📐 Core Architecture & Figma Sync Strategy

### 1. Baseline Synchronization (Figma API Integration)
To eliminate manual screenshot collection, the framework fetches the source of truth renders directly from the Figma REST API:
```bash
npm run fetch-figma-images
```
*   **What this does**: Downloads the exact Figma artboard frames (node IDs defined in `design-tokens.json`) at `1x` scale and saves them directly to `reports/screenshots/baseline/`.
*   **Header Auto-Cropping**: Since the header is not a separate top-level frame in Figma, the script automatically crops the top `100px` of the fetched Hero PNG and saves it as `header.png`.

### 2. Viewport Alignment (Resolving the 1920px Mismatch)
*   **The Issue**: Figma canvas designs are created at **`1920px`** wide. Emulating a smaller browser viewport (like `1440px`) forces downscaling, which shifts word wraps, changes text density, and results in false-positive visual failures.
*   **The Solution**: Playwright is configured to run at a native viewport size of **`1920 × 1080`**. This creates a 1:1 pixel grid match against the Figma API outputs.

### 3. Nearest-Neighbor Auto-Scaling
If baseline image widths differ from the browser captures (e.g., due to different canvas boundaries), the visual regression engine ([`utils/imageDiff.ts`](file:///Users/vishal/Documents/qa-automation-practical/utils/imageDiff.ts)) automatically rescales the baseline width to match the browser's viewport width on-the-fly, preventing scaling-induced pixel diff distortions.

### 4. Math.max Padding Strategy
We use `Math.max` padding instead of `Math.min` cropping. If two section heights differ:
*   Both screenshots are centered on a transparent canvas scaled to the maximum width and height.
*   The extra dimension difference is filled with transparent pixels, forcing `pixelmatch` to flag this layout height mismatch in red on the diff output, ensuring layout shifts are captured instead of hidden.

---

## 🛡️ Test Stability & Anti-Flakiness Mitigations

Visual tests can easily fail due to timing, fonts, or animations. We stabilize tests using [`utils/sections.ts`](file:///Users/vishal/Documents/qa-automation-practical/utils/sections.ts):
1.  **Freeze CSS Animations**: Automatically injects global CSS that forces `animation-duration: 0s !important` and `transition: none !important` to stop banners, sliders, or fades.
2.  **Await Web Font Loading**: Blocks screenshot capture until `document.fonts.ready` is resolved, avoiding text layout shifts.
3.  **Basic Authentication Handling**: Bypasses browser login popups by injecting credentials directly into Playwright's HTTP authentication context.
4.  **Consent Banners**: Dismisses cookie alerts automatically before visual capture begins.

---

## 📂 Repository Directory Map

*   [`tests/`](file:///Users/vishal/Documents/qa-automation-practical/tests/): The test specs.
    *   [`visual-regression.spec.ts`](file:///Users/vishal/Documents/qa-automation-practical/tests/visual-regression.spec.ts): Maps and validates visual blocks.
    *   [`typography.spec.ts`](file:///Users/vishal/Documents/qa-automation-practical/tests/typography.spec.ts): Asserts computed font family, weight, and size.
    *   [`semantic-structure.spec.ts`](file:///Users/vishal/Documents/qa-automation-practical/tests/semantic-structure.spec.ts): Ensures semantic tags and correct hierarchy structure.
*   [`utils/`](file:///Users/vishal/Documents/qa-automation-practical/utils/): Logic helpers.
    *   [`imageDiff.ts`](file:///Users/vishal/Documents/qa-automation-practical/utils/imageDiff.ts): Custom pixelmatch runner, scaling, and padding engine.
    *   [`sections.ts`](file:///Users/vishal/Documents/qa-automation-practical/utils/sections.ts): Page initialization, animation freezing, and element scrolling.
*   [`scripts/`](file:///Users/vishal/Documents/qa-automation-practical/scripts/): Pipeline tasks.
    *   [`fetch-figma-images.js`](file:///Users/vishal/Documents/qa-automation-practical/scripts/fetch-figma-images.js): Direct Figma API pipeline to sync baseline screens.
    *   [`build-summary-report.js`](file:///Users/vishal/Documents/qa-automation-practical/scripts/build-summary-report.js): Script that compiles results into the visual HTML dashboard.
*   [`config/`](file:///Users/vishal/Documents/qa-automation-practical/config/): Configuration.
    *   [`design-tokens.json`](file:///Users/vishal/Documents/qa-automation-practical/config/design-tokens.json): Single source of truth containing selectors, fonts, colors, and layout specs.
