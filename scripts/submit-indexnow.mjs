/**
 * IndexNow Instant URL Submission for Bing, ChatGPT Search (OAI-SearchBot),
 * Microsoft Copilot & Yandex.
 *
 * Run after deploying to production:
 *   node scripts/submit-indexnow.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const HOST = 'kalidasstravels.in';
const KEY = 'k7d4s9t2r6a8v3e1l5s2c0h2e6n9n4a1i';
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;

const sitemapPath = path.resolve(process.cwd(), 'dist/sitemap-0.xml');
let urlList = [
  `https://${HOST}/`,
  `https://${HOST}/services/chennai-airport-taxi/`,
  `https://${HOST}/services/outstation-cabs/`,
  `https://${HOST}/services/tirupati-package/`,
  `https://${HOST}/services/tempo-traveller-rental-chennai/`,
  `https://${HOST}/services/local-hourly-cabs/`,
  `https://${HOST}/tariff/`,
  `https://${HOST}/calculator/`,
  `https://${HOST}/toll-and-permit/`,
  `https://${HOST}/llms.txt`,
];

if (fs.existsSync(sitemapPath)) {
  const xml = fs.readFileSync(sitemapPath, 'utf8');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  if (locs.length > 0) {
    urlList = [...new Set([...locs, `https://${HOST}/llms.txt`, `https://${HOST}/llms-full.txt`])];
  }
}

const payload = {
  host: HOST,
  key: KEY,
  keyLocation: KEY_LOCATION,
  urlList,
};

console.log(`Submitting ${urlList.length} URLs to IndexNow (${HOST})...`);
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(payload),
});

console.log(`IndexNow HTTP ${res.status} ${res.statusText}`);
if (!res.ok) {
  console.error(await res.text());
  process.exit(1);
}
console.log('IndexNow submission accepted! Bing & ChatGPT Search will recrawl updated URLs shortly.');
