require('dotenv').config();
const https = require('https');
const fs = require('fs');
const path = require('path');

const TOKEN = process.env.FIGMA_TOKEN;
const FILE_KEY = process.env.FIGMA_FILE_KEY;

if (!TOKEN || !FILE_KEY) {
  console.error('Missing FIGMA_TOKEN or FIGMA_FILE_KEY in .env file.');
  console.error('These are optional — visual regression uses browser-captured baselines by default.');
  process.exit(1);
}

// Map section names to Figma node IDs extracted from the Figma API
const SECTION_NODES = [
  { name: 'hero',            id: '90:8305' },
  { name: 'why-choose',      id: '63:148'  },
  { name: 'ai-consultant',   id: '32:1989' },
  { name: 'benefits',        id: '90:8304' },
  { name: 'cost-comparison', id: '32:758'  },
  { name: 'get-started',     id: '97:7771' },
  { name: 'footer',          id: '90:2403' },
];

const idsParam = SECTION_NODES.map((s) => s.id).join(',');
const url = `https://api.figma.com/v1/images/${FILE_KEY}?ids=${encodeURIComponent(idsParam)}&format=png&scale=1`;

function downloadFile(fileUrl, destPath) {
  return new Promise((resolve, reject) => {
    https.get(fileUrl, (res) => {
      if (res.statusCode !== 200) {
        return reject(new Error(`Download failed with HTTP ${res.statusCode}`));
      }
      const fileStream = fs.createWriteStream(destPath);
      res.pipe(fileStream);
      fileStream.on('finish', () => {
        fileStream.close(resolve);
      });
    }).on('error', reject);
  });
}

(async () => {
  console.log(`Querying Figma Images API for file: ${FILE_KEY}...`);

  https.get(url, { headers: { 'X-Figma-Token': TOKEN } }, (res) => {
    let data = '';
    res.on('data', (chunk) => (data += chunk));
    res.on('end', async () => {
      try {
        const json = JSON.parse(data);
        if (json.err) {
          throw new Error(`Figma API Error: ${json.err}`);
        }

        const images = json.images || {};
        // Save to figma-reference/ (NOT baseline/) — baselines are browser-captured
        const referenceDir = path.join(__dirname, '..', 'reports', 'screenshots', 'figma-reference');
        fs.mkdirSync(referenceDir, { recursive: true });

        for (const s of SECTION_NODES) {
          const imgUrl = images[s.id];
          if (imgUrl) {
            const destPath = path.join(referenceDir, `${s.name}.png`);
            console.log(`Downloading Figma render for "${s.name}" (ID: ${s.id})...`);
            await downloadFile(imgUrl, destPath);
            console.log(`  Saved to ${destPath}`);
          } else {
            console.warn(`  Warning: No image URL returned for "${s.name}" (ID: ${s.id})`);
          }
        }

        console.log('');
        console.log('✅ Figma reference images saved to reports/screenshots/figma-reference/');
        console.log('');
        console.log('NOTE: These are for visual reference only. Automated visual regression');
        console.log('uses browser-captured baselines (reports/screenshots/baseline/) which are');
        console.log('established on the first test run. This ensures dimension-matched comparison.');
      } catch (err) {
        console.error('❌ Error processing Figma API response:', err.message);
        process.exit(1);
      }
    });
  }).on('error', (err) => {
    console.error('❌ Figma API Request Error:', err.message);
    process.exit(1);
  });
})();
