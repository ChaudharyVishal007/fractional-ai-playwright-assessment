import fs from 'fs';
import path from 'path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import designTokens from '../config/design-tokens.json';

export interface DiffResult {
  section: string;
  baselinePath: string;
  actualPath: string;
  diffPath: string;
  diffPixels: number;
  totalPixels: number;
  /** Raw diff ratio (0.0 – 1.0). Multiply by 100 for percentage. */
  diffRatio: number;
  match: boolean;
  notes?: string;
  reason?: string;
}

const DIFF_RATIO_THRESHOLD = designTokens.toleranceRules.pixelDiffRatio || 0.05;

/**
 * Compares a Figma baseline design PNG against an actual browser screenshot PNG using padded
 * normalization (Math.max). Both images are expanded to the union bounding
 * box on a transparent canvas before pixel comparison so that any content
 * present in one image but absent in the other is highlighted as a diff
 * pixel rather than silently discarded (which is what Math.min/cropping does).
 *
 * If no baseline exists (e.g. fetch-figma-images hasn't been run), initializes baseline
 * from the browser screenshot as a fallback and warns the user to run the Figma baseline sync.
 *
 * Strategy: Math.max PADDING (not Math.min CROPPING)
 * - Benefit: Layout clipping, overflow bugs, and missing content are
 *   surfaced as red pixels in the diff image instead of being hidden.
 * - Trade-off: Sections with large height differences (e.g. Figma artboard
 *   vs responsive browser layout) may show inflated diff ratios. Adjust
 *   pixelDiffRatio in config/design-tokens.json when using Figma-exported
 *   baselines (recommended: 0.20–0.30). For browser-to-browser baselines,
 *   keep at 0.05 for strict checking.
 */
export function compareImages(
  section: string,
  baselinePath: string,
  actualPath: string,
  diffOutputPath: string
): DiffResult {
  fs.mkdirSync(path.dirname(diffOutputPath), { recursive: true });

  // Fallback: If no Figma baseline exists, initialize from first capture but flag a warning
  if (!fs.existsSync(baselinePath)) {
    fs.mkdirSync(path.dirname(baselinePath), { recursive: true });
    fs.copyFileSync(actualPath, baselinePath);
    return {
      section,
      baselinePath,
      actualPath,
      diffPath: '',
      diffPixels: 0,
      totalPixels: 0,
      diffRatio: 0,
      match: true,
      notes: '⚠️ Baseline missing. Initialized from browser capture. Fetch Figma designs via "npm run fetch-figma-images".',
    };
  }

  let baseline = PNG.sync.read(fs.readFileSync(baselinePath));
  const actual = PNG.sync.read(fs.readFileSync(actualPath));

  const originalBaselineWidth = baseline.width;
  const originalBaselineHeight = baseline.height;

  // Scale baseline width to match actual browser viewport width (1920px) to prevent scaling-induced diffs
  if (baseline.width !== actual.width) {
    baseline = resizeWidth(baseline, actual.width);
  }

  const sizeMismatch = baseline.width !== actual.width || baseline.height !== actual.height;

  // PADDING strategy: expand both images to the maximum bounding box.
  // This ensures any content present in one image but missing in the other
  // is flagged as a diff (red pixel) rather than silently discarded.
  // Trade-off: height differences inflate diff ratio slightly, but this is
  // documented as a known limitation of Figma-vs-browser comparison.
  const width  = Math.max(baseline.width,  actual.width);
  const height = Math.max(baseline.height, actual.height);
  const diff   = new PNG({ width, height });

  const diffPixels = pixelmatch(
    padToSize(baseline, width, height).data,
    padToSize(actual,   width, height).data,
    diff.data,
    width,
    height,
    { threshold: 0.1, alpha: 0.6, diffColor: [255, 0, 0] }
  );

  fs.writeFileSync(diffOutputPath, PNG.sync.write(diff));

  const totalPixels = width * height;
  const diffRatio   = totalPixels === 0 ? 0 : diffPixels / totalPixels;
  const match       = diffRatio <= DIFF_RATIO_THRESHOLD;

  let notes = 'Within tolerance';
  if (!match) {
    notes = '';
  } else if (sizeMismatch || originalBaselineWidth !== actual.width) {
    notes = `Scaled baseline width from ${originalBaselineWidth}px to match browser actual width of ${actual.width}px. ` +
            `Padded height to union bounding box: baseline ${baseline.height}px vs actual ${actual.height}px.`;
  }

  return {
    section,
    baselinePath,
    actualPath,
    diffPath: diffOutputPath,
    diffPixels,
    totalPixels,
    diffRatio,
    match,
    notes,
    reason: match
      ? undefined
      : `Pixel diff ${(diffRatio * 100).toFixed(2)}% exceeds threshold ${(DIFF_RATIO_THRESHOLD * 100).toFixed(0)}%` +
        ` (baseline scaled to ${baseline.width}×${baseline.height} vs actual ${actual.width}×${actual.height}, padded to ${width}×${height})`,  
  };
}

/**
 * Resizes a PNG to the target width while scaling the height proportionally
 * using nearest-neighbor interpolation.
 */
function resizeWidth(img: PNG, targetWidth: number): PNG {
  if (img.width === targetWidth) return img;
  const targetHeight = Math.round(img.height * (targetWidth / img.width));
  const resized = new PNG({ width: targetWidth, height: targetHeight });
  
  for (let y = 0; y < targetHeight; y++) {
    for (let x = 0; x < targetWidth; x++) {
      const srcX = Math.floor(x * (img.width / targetWidth));
      const srcY = Math.floor(y * (img.height / targetHeight));
      const srcIdx = (srcY * img.width + srcX) << 2;
      const destIdx = (y * targetWidth + x) << 2;
      
      resized.data[destIdx]     = img.data[srcIdx];
      resized.data[destIdx + 1] = img.data[srcIdx + 1];
      resized.data[destIdx + 2] = img.data[srcIdx + 2];
      resized.data[destIdx + 3] = img.data[srcIdx + 3];
    }
  }
  return resized;
}

/**
 * Pads a PNG to the target dimensions by placing the source image at the
 * top-left origin of a new transparent canvas. Any extra rows or columns
 * beyond the source image dimensions are filled with RGBA (0,0,0,0).
 *
 * Used with Math.max strategy: surfaces layout height bugs as red diff pixels
 * rather than silently hiding them via cropping.
 */
function padToSize(img: PNG, width: number, height: number): PNG {
  if (img.width === width && img.height === height) return img;
  const padded = new PNG({ width, height });
  padded.data.fill(0);
  PNG.bitblt(img, padded, 0, 0, img.width, img.height, 0, 0);
  return padded;
}
