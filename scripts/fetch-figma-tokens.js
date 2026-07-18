require('dotenv').config();
const https = require('https');
const fs = require('fs');
const path = require('path');

const TOKEN = process.env.FIGMA_TOKEN;
const FILE_KEY = process.env.FIGMA_FILE_KEY;
const TARGET_FRAME = 'Landing Page-1';

if (!TOKEN || !FILE_KEY) {
  console.error('Missing FIGMA_TOKEN or FIGMA_FILE_KEY in .env file.');
  process.exit(1);
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { 'X-Figma-Token': TOKEN } }, (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          if (res.statusCode !== 200) {
            reject(new Error(`Figma API HTTP ${res.statusCode}: ${data}`));
          } else {
            resolve(JSON.parse(data));
          }
        });
      })
      .on('error', reject);
  });
}

function findFrame(node, name) {
  if (node.name === name) return node;
  for (const child of node.children || []) {
    const found = findFrame(child, name);
    if (found) return found;
  }
  return null;
}

function collectTextStyles(node, out = []) {
  if (node.type === 'TEXT' && node.style) {
    out.push({
      name: node.name,
      characters: node.characters ? node.characters.substring(0, 60) : '',
      fontFamily: node.style.fontFamily,
      fontSizePx: node.style.fontSize,
      fontWeight: node.style.fontWeight,
      color: node.fills?.[0]?.color ? rgbaToHex(node.fills[0].color) : null,
    });
  }
  for (const child of node.children || []) collectTextStyles(child, out);
  return out;
}

function collectComponentStyles(node, out = []) {
  if ((node.type === 'RECTANGLE' || node.type === 'FRAME' || node.type === 'COMPONENT' || node.type === 'INSTANCE') && node.name) {
    if (node.fills?.[0]?.color || node.cornerRadius) {
      out.push({
        name: node.name,
        type: node.type,
        backgroundColor: node.fills?.[0]?.color ? rgbaToHex(node.fills[0].color) : null,
        cornerRadius: node.cornerRadius || 0,
        width: Math.round(node.absoluteBoundingBox?.width || 0),
        height: Math.round(node.absoluteBoundingBox?.height || 0),
      });
    }
  }
  for (const child of node.children || []) collectComponentStyles(child, out);
  return out;
}

function rgbaToHex({ r, g, b }) {
  const toHex = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

(async () => {
  console.log(`Querying Figma API for file: ${FILE_KEY}...`);
  const file = await fetchJson(`https://api.figma.com/v1/files/${FILE_KEY}`);

  let frame = findFrame(file.document, TARGET_FRAME);

  if (!frame) {
    for (const canvas of file.document.children || []) {
      if (canvas.children) {
        for (const child of canvas.children) {
          if (child.name.toLowerCase().includes('landing') || child.name.toLowerCase().includes('home') || child.name.toLowerCase().includes('page')) {
            frame = child;
            break;
          }
        }
      }
      if (frame) break;
    }
  }

  const targetNode = frame || file.document;
  console.log(`Extracting tokens from frame: "${targetNode.name}"`);

  const textStyles = collectTextStyles(targetNode);
  const componentStyles = collectComponentStyles(targetNode);

  const outPath = path.join(__dirname, '..', 'reports', 'figma-extracted-tokens.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify({ fileTitle: file.name, frame: targetNode.name, textStyles, componentStyles }, null, 2));

  console.log(`Extracted ${textStyles.length} text styles and ${componentStyles.length} component styles.`);
  console.log(`Saved to ${outPath}`);
})().catch((err) => {
  console.error('Figma API Fetch Error:', err.message);
  process.exit(1);
});
