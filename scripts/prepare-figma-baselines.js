const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');

const BASELINE_DIR = path.join(__dirname, '..', 'reports', 'screenshots', 'baseline');

// Map of Figma export filenames to Playwright section names
const fileMapping = {
  'Hero.png': 'hero.png',
  'Why Choose a Fractional AI Consultant_.png': 'why-choose.png',
  'How Your AI Consultant Help Your Business Thrive.png': 'ai-consultant.png',
  'The Benefits of hiring from Fractional AI Consultant.png': 'benefits.png',
  'Cost Comparison_ Fractional Specialist vs. In-House Hire.png': 'cost-comparison.png',
  'CTA.png': 'get-started.png',
  'Footer.png': 'footer.png'
};

async function prepareBaselines() {
  console.log('🔄 Preparing Figma baselines...');

  // 1. Rename mapping files
  for (const [figmaName, targetName] of Object.entries(fileMapping)) {
    const srcPath = path.join(BASELINE_DIR, figmaName);
    const destPath = path.join(BASELINE_DIR, targetName);

    if (fs.existsSync(srcPath)) {
      console.log(`  Renaming: "${figmaName}" ➔ "${targetName}"`);
      fs.renameSync(srcPath, destPath);
    } else {
      console.log(`  ⚠️ File not found (skipping): "${figmaName}"`);
    }
  }

  // 2. Crop header from hero.png
  const heroPath = path.join(BASELINE_DIR, 'hero.png');
  const headerPath = path.join(BASELINE_DIR, 'header.png');

  if (fs.existsSync(heroPath)) {
    console.log('  ✂️ Cropping header from hero.png...');
    try {
      const heroBuf = fs.readFileSync(heroPath);
      const heroPng = PNG.sync.read(heroBuf);

      // Crop top 100px from the hero PNG to represent the header
      const headerHeight = 100;
      const headerPng = new PNG({ width: heroPng.width, height: headerHeight });

      // Copy pixels from hero to header
      PNG.bitblt(heroPng, headerPng, 0, 0, heroPng.width, headerHeight, 0, 0);

      fs.writeFileSync(headerPath, PNG.sync.write(headerPng));
      console.log(`  ✅ Successfully created header.png (${heroPng.width}x${headerHeight}px)`);
    } catch (err) {
      console.error('  ❌ Error cropping header:', err);
    }
  } else {
    console.log('  ⚠️ hero.png not found; cannot crop header.');
  }

  // 3. Clean up extra files
  console.log('  🧹 Cleaning up unused design files...');
  const allowedFiles = new Set([
    'header.png',
    'hero.png',
    'why-choose.png',
    'ai-consultant.png',
    'benefits.png',
    'cost-comparison.png',
    'get-started.png',
    'footer.png',
    '.gitkeep',
    '.DS_Store'
  ]);

  const files = fs.readdirSync(BASELINE_DIR);
  let cleanedCount = 0;

  for (const file of files) {
    if (!allowedFiles.has(file)) {
      const filePath = path.join(BASELINE_DIR, file);
      if (fs.statSync(filePath).isFile()) {
        fs.unlinkSync(filePath);
        cleanedCount++;
      }
    }
  }

  console.log(`  ✅ Cleaned up ${cleanedCount} unused files from baseline/`);
  console.log('🎉 Preparation complete! Baselines are ready.');
}

prepareBaselines().catch(console.error);
