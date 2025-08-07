import { chromium } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const CONFIG_PATH = './config.json';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function ensureDir(p){
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

async function getFrame(page, names){
  // Try to resolve the deepest named frame (they may be nested)
  // Playwright can find frames by name globally, so resolve last one.
  let target = null;
  for (const name of names){
    const f = page.frame({ name });
    if (!f) return null;
    target = f;
  }
  return target;
}

async function extractParsed(frame, resultSel){
  const container = await frame.$(resultSel);
  if (!container) return { html: '', text: '', parsed: null };

  // Parse subjects and paragraphs like the Selenium code
  const h3Texts = await container.$$eval('h3', nodes => nodes.map(n => (n.textContent || '').trim()).filter(Boolean));
  const pTexts  = await container.$$eval('p',  nodes => nodes.map(n => (n.textContent || '').trim()).filter(Boolean));
  let subjects = h3Texts.map(t => t.startsWith('Subject:') ? t.slice(8).trim() : t);

  // Build mapping by index if lengths align, else skip to text fallback
  let parsed = null;
  if (subjects.length && pTexts.length && subjects.length === pTexts.length){
    parsed = {};
    for (let i=0;i<subjects.length;i++){
      // The original had p like "85% | 34/40", split on '|'
      const parts = pTexts[i].split('|').map(s => s.trim());
      parsed[subjects[i]] = parts;
    }
  }

  const html = await container.innerHTML();
  const text = (await container.textContent() || '').trim();
  return { html, text, parsed };
}

async function main(){
  const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
  const outPath = cfg.outputJson || 'attendance.json';
  const rawDir = cfg.rawDir || 'data';
  ensureDir(rawDir);

  let master = {};
  if (fs.existsSync(outPath)) {
    try { master = JSON.parse(fs.readFileSync(outPath, 'utf-8')); } catch {}
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  for (const reg of cfg.regNumbers) {
    console.log(`\n[INFO] ${reg}`);
    await page.goto(cfg.url, { waitUntil: 'domcontentloaded' });

    let frame = page;
    if (Array.isArray(cfg.frames) && cfg.frames.length){
      const f = await getFrame(page, cfg.frames);
      if (!f) throw new Error('Could not resolve frames. Check `frames` in config.json.');
      frame = f;
    }

    // Fill reg
    const regSel = cfg.selectors?.reg || '#regNo';
    await frame.waitForSelector(regSel, { timeout: 10000 });
    await frame.fill(regSel, '');
    await frame.type(regSel, reg);

    // Password (optional)
    const passSel = cfg.selectors?.password || '#password';
    const pw = (cfg.passwords && cfg.passwords[reg]) ? cfg.passwords[reg] : null;
    if (pw){
      const passEl = await frame.$(passSel);
      if (!passEl) throw new Error(`Password selector not found: ${passSel}`);
      await passEl.fill('');
      await passEl.type(pw);
    }

    // Submit
    const submitSel = cfg.selectors?.submit || "input[type='submit']";
    await frame.click(submitSel);

    // Wait server-side generation
    const waitMs = cfg.waitMsAfterSubmit ?? 45000;
    console.log(`[INFO] Waiting ${waitMs} ms for report...`);
    await sleep(waitMs);
    try { await frame.waitForLoadState?.('networkidle', { timeout: 10000 }); } catch {}

    const resultSel = cfg.selectors?.resultContainer || '#result';
    const { html, text, parsed } = await extractParsed(frame, resultSel);

    const stamp = new Date().toISOString();
    master[reg] = {
      lastScraped: stamp,
      parsed,   // { Subject: ["85%", "34/40"], ... } or null
      text      // fallback
    };

    const rawPath = path.join(rawDir, `${reg.replace(/[^a-z0-9_\-]+/gi,'_')}.html`);
    fs.writeFileSync(rawPath, `<!-- ${stamp} -->\n` + html, 'utf-8');
    console.log(`[OK] Saved raw: ${rawPath}`);

    await sleep(cfg.perRequestDelayMs ?? 2000);
  }

  fs.writeFileSync(outPath, JSON.stringify(master, null, 2), 'utf-8');
  console.log(`[DONE] Updated ${outPath}`);

  await browser.close();
}

main().catch(err => {
  console.error('[ERROR]', err);
  process.exit(1);
});
