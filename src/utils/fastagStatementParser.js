/**
 * Zero-Dependency FASTag Statement Parser (Browser + Node) — Kalidass Travels
 *
 * Extracts verified toll totals, plaza counts, calendar day spans, vehicle RC numbers,
 * and itemized plaza crossings from Axis Bank, ICICI Bank, IDFC FIRST, HDFC, Kotak,
 * IndusInd, SBI, Equitas, and generic NHAI FASTag PDF statements (plus raw pasted text),
 * with automatic multimodal server fallback (/api/parse-fastag-pdf) for scanned PDFs
 * and mobile app screenshots.
 */

const MONTH_NAME_TO_NUM = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function parseFlexibleIndianDate(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return null;

  // YYYY-MM-DD
  let m = s.match(/\b(20\d{2})[/.-](\d{1,2})[/.-](\d{1,2})\b/);
  if (m) {
    const yyyy = Number(m[1]);
    const mm = Number(m[2]);
    const dd = Number(m[3]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${yyyy}-${pad2(mm)}-${pad2(dd)}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (also handles OCR split year like "29/12/202\n6")
  const compact = s.replace(/(20\d)\s+(\d)\b/g, '$1$2');
  m = compact.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2}|\d{2})\b/);
  if (m) {
    const dd = Number(m[1]);
    const mm = Number(m[2]);
    let yyyy = Number(m[3]);
    if (yyyy < 100) yyyy += 2000;
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${yyyy}-${pad2(mm)}-${pad2(dd)}`;
    }
  }

  // DD-MMM-YYYY or DD MMM YYYY
  m = compact.match(/\b(\d{1,2})[\s/.-]+([A-Za-z]{3,9})[\s/,.-]+(20\d{2}|\d{2})\b/);
  if (m) {
    const dd = Number(m[1]);
    const mm = MONTH_NAME_TO_NUM[m[2].toLowerCase()];
    let yyyy = Number(m[3]);
    if (yyyy < 100) yyyy += 2000;
    if (mm && dd >= 1 && dd <= 31) {
      return `${yyyy}-${pad2(mm)}-${pad2(dd)}`;
    }
  }

  return null;
}

export function computeInclusiveCalendarDays(startIso = '', endIso = '') {
  if (!startIso || !endIso) return 0;
  const a = Date.parse(`${startIso}T00:00:00Z`);
  const b = Date.parse(`${endIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  const diffDays = Math.round((Math.max(a, b) - Math.min(a, b)) / 86400000) + 1;
  return diffDays >= 1 && diffDays <= 60 ? diffDays : 0;
}

export function formatIsoToShortDayMonth(iso = '') {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const dd = m[3];
  const mon = SHORT_MONTHS[Number(m[2]) - 1] || '';
  return mon ? `${dd} ${mon}` : iso;
}

function formatTime24To12(hhmm = '') {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})/);
  if (!m) return '';
  let h = Number(m[1]);
  const min = m[2];
  if (h < 0 || h > 23) return '';
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${pad2(h)}:${min} ${ampm}`;
}

function detectBankName(text = '') {
  const low = text.toLowerCase();
  if (low.includes('axis bank')) return 'Axis Bank';
  if (low.includes('icici bank') || low.includes('icici fastag')) return 'ICICI Bank';
  if (low.includes('idfc first')) return 'IDFC FIRST Bank';
  if (low.includes('hdfc bank')) return 'HDFC Bank';
  if (low.includes('kotak')) return 'Kotak Mahindra Bank';
  if (low.includes('indusind')) return 'IndusInd Bank';
  if (low.includes('equitas')) return 'Equitas FASTag';
  if (low.includes('state bank of india') || /\bsbi fastag\b/.test(low)) return 'SBI FASTag';
  if (low.includes('airtel')) return 'Airtel Payments Bank';
  if (low.includes('bajaj')) return 'Bajaj Pay FASTag';
  return 'FASTag';
}

function detectVehicleNumber(text = '') {
  // Repair line-wrapped Indian plates like "TN09DQ7\n988" or "TN09DQ79\n88"
  const repaired = String(text || '').replace(
    /\b([A-Z]{2}\d{1,2}[A-Z]{1,3}\d{0,3})\s*[\r\n]+\s*(\d{1,4})\b/g,
    '$1$2'
  );
  const matches = repaired.match(/\b[A-Z]{2}\s*\d{1,2}\s*[A-Z]{1,3}\s*\d{3,4}\b/g) || [];
  const counts = new Map();
  for (const raw of matches) {
    const clean = raw.replace(/\s+/g, '').toUpperCase();
    // Exclude common non-plate codes (e.g. LN002, OC0163)
    if (!/^(TN|AP|KA|KL|PY|TS|TG|MH|DL|GJ|RJ|UP|MP|WB|OD|OR|HR|PB|CG|JH|UK|GA|AS|BR|CH)/.test(clean)) {
      continue;
    }
    counts.set(clean, (counts.get(clean) || 0) + 1);
  }
  let best = '';
  let bestCount = 0;
  for (const [plate, c] of counts.entries()) {
    if (c > bestCount) {
      best = plate;
      bestCount = c;
    }
  }
  return best;
}

function cleanPlazaName(raw = '') {
  return String(raw || '')
    .replace(/[\r\n]+/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^at\s+plaza\s+/i, '')
    .replace(/\s*toll\s*plaza\.?$/i, '')
    .replace(/\.$/, '')
    .trim();
}

/**
 * Parses Axis Bank, ICICI, IDFC, HDFC, and generic FASTag text into structured toll summary.
 */
export function parseFastagStatementText(rawText = '', { tripStartDate = '', tripEndDate = '' } = {}) {
  const original = String(rawText || '');
  if (!original.trim()) {
    return { ok: false, totalToll: 0, plazaCount: 0, plazas: [] };
  }

  // Repair split 4-digit years ("29/12/202\n6" -> "29/12/2026") common in narrow PDF columns
  const text = original.replace(/(\d{1,2}[/.-]\d{1,2}[/.-]20\d)\s*[\r\n]+\s*(\d)\b/g, '$1$2');
  const bank = detectBankName(text);
  const vehicleNumber = detectVehicleNumber(text);

  // Header metadata fallbacks
  const fromMatch = text.match(/From\s*Date\s*[:\-]?\s*(\d{1,2}[/.-]\d{1,2}[/.-]20\d{2}|\d{1,2}[\s-][A-Za-z]{3,9}[\s-]20\d{2})/i);
  const toMatch = text.match(/To\s*Date\s*[:\-]?\s*(\d{1,2}[/.-]\d{1,2}[/.-]20\d{2}|\d{1,2}[\s-][A-Za-z]{3,9}[\s-]20\d{2})/i);
  const headerFromIso = fromMatch ? parseFlexibleIndianDate(fromMatch[1]) : null;
  const headerToIso = toMatch ? parseFlexibleIndianDate(toMatch[1]) : null;

  const tripCountMatch =
    text.match(/Trip\s*Count[\s\S]{0,140}?\bTotal\s+(\d{1,3})\b/i) ||
    text.match(/Trip\s*Count\s*[:\-]?\s*(\d{1,3})\b/i);
  const summaryTripCount = tripCountMatch ? Number(tripCountMatch[1]) : 0;

  const walletDebitMatch =
    text.match(/Wallet\s*Summary[\s\S]{0,260}?\bTotal\s+[\d,.]+\s+[\d,.]+\s*-\s*([\d,]+(?:\.\d{1,2})?)/i) ||
    text.match(/Debit\s*\(Rs\.?\)[\s\S]{0,160}?-\s*([\d,]+(?:\.\d{1,2})?)/i);
  const summaryDebit = walletDebitMatch
    ? Math.round(Number(walletDebitMatch[1].replace(/,/g, '')))
    : 0;

  const transactions = [];

  // Pattern A: Axis Bank FASTag ("Trip is posted to the Tag Account No. ... at Plaza <NAME>. 0.00 45.00 180.00")
  // Negative lookahead prevents bridging across a Payment/Recharge row's timestamps into a subsequent Trip row.
  const axisRegex =
    /(\d{1,2}[/.-]\d{1,2}[/.-]20\d{2})\s+(\d{1,2}:\d{2}(?::\d{2})?)\s+(\d{1,2}[/.-]\d{1,2}[/.-]20\d{2})\s+(\d{1,2}:\d{2}(?::\d{2})?)(?:(?!\d{1,2}[/.-]\d{1,2}[/.-]20\d{2}\s+\d{1,2}:\d{2})[\s\S]){5,280}?at\s+Plaza\s+([\s\S]{3,80}?)\.\s+0\.00\s+([\d,]+(?:\.\d{1,2})?)/gi;
  let m;
  while ((m = axisRegex.exec(text)) !== null) {
    const txnDateIso = parseFlexibleIndianDate(m[3]) || parseFlexibleIndianDate(m[1]);
    const txnTime = m[4] || m[2] || '';
    const plaza = cleanPlazaName(m[5]);
    const amount = Math.round(Number(String(m[6] || '0').replace(/,/g, '')));
    if (amount > 0 && amount <= 5000) {
      transactions.push({
        dateIso: txnDateIso || '',
        time: txnTime,
        plaza: plaza || 'Toll Plaza',
        amount,
      });
    }
  }

  // Pattern B: Axis Bank fallback when date columns & "at Plaza ... 0.00 <DR>" are separated differently in PDF text stream
  if (transactions.length === 0 && /at\s+Plaza\s+/i.test(text)) {
    const plazaAmtRegex = /at\s+Plaza\s+([\s\S]{3,80}?)\.\s*0\.00\s+([\d,]+(?:\.\d{1,2})?)/gi;
    const allDates = [];
    const dtRe = /(\d{1,2}[/.-]\d{1,2}[/.-]20\d{2})\s+(\d{1,2}:\d{2}(?::\d{2})?)/g;
    let dm;
    while ((dm = dtRe.exec(text)) !== null) {
      allDates.push({ idx: dm.index, dateIso: parseFlexibleIndianDate(dm[1]), time: dm[2] });
    }
    while ((m = plazaAmtRegex.exec(text)) !== null) {
      const amount = Math.round(Number(String(m[2] || '0').replace(/,/g, '')));
      if (amount > 0 && amount <= 5000) {
        // Nearest preceding transaction timestamp
        const prior = allDates.filter((d) => d.idx < m.index && d.index !== undefined ? d.idx < m.index : d.idx < m.index);
        const nearDt = prior.length > 0 ? prior[prior.length - 1] : null;
        transactions.push({
          dateIso: nearDt?.dateIso || '',
          time: nearDt?.time || '',
          plaza: cleanPlazaName(m[1]) || 'Toll Plaza',
          amount,
        });
      }
    }
  }

  // Pattern C: Generic line-by-line tabular FASTag parser (ICICI / IDFC FIRST / HDFC / Paytm / SBI)
  if (transactions.length === 0) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const ignoreLineRe =
      /\b(opening\s*balance|closing\s*balance|wallet\s*summary|received\s*payment|bbps|recharge|top[\s-]?up|credit|reversal|refund|cashback|statement\s*date|from\s*date|to\s*date)\b/i;

    for (const line of lines) {
      if (ignoreLineRe.test(line)) continue;
      if (/\bpayment\b/i.test(line) && !/\btoll|plaza\b/i.test(line)) continue;

      const dateTokenMatch = line.match(
        /\b(\d{1,2}[/.-]\d{1,2}[/.-](?:20\d{2}|\d{2})|\d{1,2}[\s/.-][A-Za-z]{3,9}[\s/,.-](?:20\d{2}|\d{2})|20\d{2}-\d{2}-\d{2})\b/
      );
      if (!dateTokenMatch) continue;
      const dateIso = parseFlexibleIndianDate(dateTokenMatch[1]);
      if (!dateIso) continue;

      const timeMatch = line.match(/\b(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)\b/i);
      // Extract decimal or integer amounts on the line; ignore balances > 4000 when smaller toll debits exist
      const amtMatches = [...line.matchAll(/(?:₹|Rs\.?\s*|INR\s*)?\b(\d{2,4}(?:\.\d{2}))\b/gi)]
        .map((x) => Number(x[1]))
        .filter((v) => v >= 10 && v <= 3500);

      let amount = 0;
      if (amtMatches.length >= 2) {
        // Common bank columns: [CR=0.00, DR=110.00, Balance=775.00] or [DR=110.00, Balance=775.00]
        const nonZero = amtMatches.filter((v) => v > 0);
        amount = Math.round(nonZero[0] || 0);
      } else if (amtMatches.length === 1) {
        amount = Math.round(amtMatches[0]);
      } else {
        const rsInt = line.match(/(?:₹|Rs\.?\s*)(\d{2,4})\b/i);
        if (rsInt) amount = Number(rsInt[1]);
      }

      if (amount >= 15 && amount <= 3500) {
        const plazaMatch =
          line.match(/([A-Za-z][A-Za-z\s()-]{2,40}?)\s+Toll\s*Plaza/i) ||
          line.match(/Plaza\s*[:\-]?\s*([A-Za-z][A-Za-z\s()-]{2,40})/i);
        transactions.push({
          dateIso,
          time: timeMatch ? timeMatch[1] : '',
          plaza: plazaMatch ? cleanPlazaName(plazaMatch[1]) : 'Toll Plaza',
          amount,
        });
      }
    }
  }

  // Optional smart booking-window filter when an operator uploads a multi-week/monthly statement
  const startFilter = parseFlexibleIndianDate(tripStartDate) || ( /^\d{4}-\d{2}-\d{2}$/.test(tripStartDate) ? tripStartDate : null );
  const endFilter = parseFlexibleIndianDate(tripEndDate) || ( /^\d{4}-\d{2}-\d{2}$/.test(tripEndDate) ? tripEndDate : null );

  let activeTxns = transactions;
  let filteredToTripWindow = false;
  if (transactions.length > 0 && startFilter) {
    const effEnd = endFilter || startFilter;
    const hasOutside = transactions.some((t) => t.dateIso && (t.dateIso < startFilter || t.dateIso > effEnd));
    const inside = transactions.filter((t) => !t.dateIso || (t.dateIso >= startFilter && t.dateIso <= effEnd));
    if (hasOutside && inside.length > 0) {
      activeTxns = inside;
      filteredToTripWindow = true;
    }
  }

  // Sort chronologically when timestamps exist
  const datedTxns = activeTxns
    .slice()
    .sort((a, b) => `${a.dateIso} ${a.time}`.localeCompare(`${b.dateIso} ${b.time}`));

  let totalToll = datedTxns.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  let plazaCount = datedTxns.length;

  // Fallback to Wallet Summary / Trip Count if row-level extraction couldn't read table cells
  if (totalToll === 0 && summaryDebit > 0) {
    totalToll = summaryDebit;
    plazaCount = summaryTripCount || 0;
  } else if (!filteredToTripWindow && summaryTripCount > 0 && summaryDebit > 0 && totalToll === summaryDebit) {
    plazaCount = summaryTripCount;
  }

  const validDates = datedTxns.map((t) => t.dateIso).filter(Boolean).sort();
  const fromDate = validDates[0] || headerFromIso || '';
  const toDate = validDates[validDates.length - 1] || headerToIso || fromDate || '';
  const actualDays = computeInclusiveCalendarDays(fromDate, toDate);

  const firstTxn = datedTxns[0];
  const lastTxn = datedTxns[datedTxns.length - 1];
  const firstDateTime =
    firstTxn?.dateIso
      ? [formatIsoToShortDayMonth(firstTxn.dateIso), formatTime24To12(firstTxn.time)].filter(Boolean).join(', ')
      : '';
  const lastDateTime =
    lastTxn?.dateIso
      ? [formatIsoToShortDayMonth(lastTxn.dateIso), formatTime24To12(lastTxn.time)].filter(Boolean).join(', ')
      : '';

  if (totalToll <= 0) {
    return { ok: false, bank, vehicleNumber, totalToll: 0, plazaCount: 0, plazas: [] };
  }

  return {
    ok: true,
    bank,
    vehicleNumber,
    totalToll,
    plazaCount,
    fromDate,
    toDate,
    actualDays,
    firstDateTime,
    lastDateTime,
    filteredToTripWindow,
    plazas: datedTxns,
  };
}

// ── Zero-Dependency Pure-JS PDF Stream + /ToUnicode CMap Text Extractor ──

async function inflateBytes(compressed) {
  // Browser + Node 20+ Web Streams DecompressionStream
  if (typeof DecompressionStream !== 'undefined') {
    for (const fmt of ['deflate', 'deflate-raw']) {
      try {
        const ds = new DecompressionStream(fmt);
        const writer = ds.writable.getWriter();
        writer.write(compressed);
        writer.close();
        const buf = await new Response(ds.readable).arrayBuffer();
        return new Uint8Array(buf);
      } catch (_) {}
    }
  }
  return null;
}

function bytesToLatin1(u8) {
  let out = '';
  const chunk = 0x8000;
  for (let i = 0; i < u8.length; i += chunk) {
    out += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
  }
  return out;
}

function parseToUnicodeCMap(streamStr, glyphMap) {
  // beginbfchar: <0003> <0020>
  const bfCharBlocks = streamStr.matchAll(/beginbfchar([\s\S]*?)endbfchar/g);
  for (const blk of bfCharBlocks) {
    const pairs = blk[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g);
    for (const p of pairs) {
      const src = parseInt(p[1], 16);
      const dstHex = p[2];
      let str = '';
      for (let i = 0; i < dstHex.length; i += 4) {
        const code = parseInt(dstHex.slice(i, i + 4), 16);
        if (Number.isFinite(code)) str += String.fromCharCode(code);
      }
      if (str) glyphMap.set(src, str);
    }
  }

  // beginbfrange: <0010> <0019> <0030>
  const bfRangeBlocks = streamStr.matchAll(/beginbfrange([\s\S]*?)endbfrange/g);
  for (const blk of bfRangeBlocks) {
    const ranges = blk[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g);
    for (const r of ranges) {
      const start = parseInt(r[1], 16);
      const end = parseInt(r[2], 16);
      const targetStart = parseInt(r[3], 16);
      if (end >= start && end - start <= 512) {
        for (let k = 0; k <= end - start; k++) {
          glyphMap.set(start + k, String.fromCharCode(targetStart + k));
        }
      }
    }
  }
}

function decodePdfLiteralString(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const next = raw[++i];
    if (next === undefined) break;
    if (next === 'n') out += '\n';
    else if (next === 'r') out += '\r';
    else if (next === 't') out += '\t';
    else if (next === 'b') out += '\b';
    else if (next === 'f') out += '\f';
    else if (next >= '0' && next <= '7') {
      let oct = next;
      if (raw[i + 1] >= '0' && raw[i + 1] <= '7') oct += raw[++i];
      if (raw[i + 1] >= '0' && raw[i + 1] <= '7') oct += raw[++i];
      out += String.fromCharCode(parseInt(oct, 8));
    } else {
      out += next;
    }
  }
  // Handle UTF-16BE BOM
  if (out.length >= 2 && out.charCodeAt(0) === 0xfe && out.charCodeAt(1) === 0xff) {
    let u16 = '';
    for (let i = 2; i + 1 < out.length; i += 2) {
      u16 += String.fromCharCode((out.charCodeAt(i) << 8) | out.charCodeAt(i + 1));
    }
    return u16;
  }
  return out;
}

function decodePdfHexString(hex, glyphMap) {
  const clean = hex.replace(/\s+/g, '');
  if (!clean) return '';
  if (glyphMap.size > 0 && clean.length % 4 === 0) {
    let mapped = '';
    let hitCount = 0;
    for (let i = 0; i < clean.length; i += 4) {
      const code = parseInt(clean.slice(i, i + 4), 16);
      if (glyphMap.has(code)) {
        mapped += glyphMap.get(code);
        hitCount++;
      } else if (code >= 32 && code <= 126) {
        mapped += String.fromCharCode(code);
      }
    }
    if (hitCount > 0) return mapped;
  }
  const step = clean.length % 4 === 0 && clean.startsWith('00') ? 4 : 2;
  let out = '';
  for (let i = 0; i < clean.length; i += step) {
    const code = parseInt(clean.slice(i, i + step), 16);
    if (code >= 9) out += String.fromCharCode(code);
  }
  return out;
}

function extractTextTokensFromContentStream(streamStr, glyphMap) {
  const chunks = [];
  const btBlocks = streamStr.match(/BT[\s\S]*?ET/g) || [streamStr];

  for (const block of btBlocks) {
    let i = 0;
    const len = block.length;
    let lineBuf = '';

    while (i < len) {
      const ch = block[i];
      if (ch === '(') {
        let depth = 1;
        let start = ++i;
        while (i < len && depth > 0) {
          if (block[i] === '\\') {
            i += 2;
            continue;
          }
          if (block[i] === '(') depth++;
          else if (block[i] === ')') depth--;
          i++;
        }
        const inner = block.slice(start, i - 1);
        lineBuf += decodePdfLiteralString(inner);
      } else if (ch === '<' && block[i + 1] !== '<') {
        const end = block.indexOf('>', i + 1);
        if (end === -1) break;
        const hex = block.slice(i + 1, end);
        lineBuf += decodePdfHexString(hex, glyphMap);
        i = end + 1;
      } else if (
        (ch === 'T' && (block[i + 1] === 'd' || block[i + 1] === 'D' || block[i + 1] === '*' || block[i + 1] === 'm')) ||
        ch === '\n'
      ) {
        if (ch === 'T' && lineBuf.trim()) {
          chunks.push(lineBuf.trim());
          lineBuf = '';
          i += 2;
          continue;
        }
        i++;
      } else {
        i++;
      }
    }
    if (lineBuf.trim()) chunks.push(lineBuf.trim());
  }

  return chunks.join('\n');
}

export async function extractTextFromPdfBytes(arrayBufferOrUint8) {
  const u8 =
    arrayBufferOrUint8 instanceof Uint8Array
      ? arrayBufferOrUint8
      : new Uint8Array(arrayBufferOrUint8);
  const rawLatin1 = bytesToLatin1(u8);

  const decodedStreams = [];
  const glyphMap = new Map();
  let searchPos = 0;

  while (searchPos < rawLatin1.length) {
    const streamIdx = rawLatin1.indexOf('stream', searchPos);
    if (streamIdx === -1) break;

    // Ensure 'stream' is not 'endstream'
    if (streamIdx >= 3 && rawLatin1.slice(streamIdx - 3, streamIdx) === 'end') {
      searchPos = streamIdx + 6;
      continue;
    }

    let dataStart = streamIdx + 6;
    if (rawLatin1[dataStart] === '\r' && rawLatin1[dataStart + 1] === '\n') dataStart += 2;
    else if (rawLatin1[dataStart] === '\n' || rawLatin1[dataStart] === '\r') dataStart += 1;
    else {
      searchPos = streamIdx + 6;
      continue;
    }

    const endIdx = rawLatin1.indexOf('endstream', dataStart);
    if (endIdx === -1) break;

    let dataEnd = endIdx;
    if (rawLatin1[dataEnd - 2] === '\r' && rawLatin1[dataEnd - 1] === '\n') dataEnd -= 2;
    else if (rawLatin1[dataEnd - 1] === '\n' || rawLatin1[dataEnd - 1] === '\r') dataEnd -= 1;

    const headerSlice = rawLatin1.slice(Math.max(0, streamIdx - 260), streamIdx);
    const isFlate = /\/FlateDecode\b/.test(headerSlice);
    const sliceBytes = u8.subarray(dataStart, dataEnd);

    let streamText = '';
    if (isFlate) {
      const inflated = await inflateBytes(sliceBytes);
      if (inflated) streamText = bytesToLatin1(inflated);
    } else {
      streamText = bytesToLatin1(sliceBytes);
    }

    if (streamText) {
      if (streamText.includes('beginbfchar') || streamText.includes('beginbfrange')) {
        parseToUnicodeCMap(streamText, glyphMap);
      } else if (streamText.includes('BT') || streamText.includes('Tj') || streamText.includes('TJ')) {
        decodedStreams.push(streamText);
      }
    }

    searchPos = endIdx + 9;
  }

  const allText = decodedStreams.map((s) => extractTextTokensFromContentStream(s, glyphMap)).join('\n');
  return allText;
}

function arrayBufferToBase64(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return typeof btoa === 'function'
    ? btoa(binary)
    : Buffer.from(bytes).toString('base64');
}

/**
 * Parses an uploaded FASTag PDF or screenshot File in the browser:
 *  1. Runs instant zero-dependency local PDF stream extraction (< 15 ms) for standard bank PDFs.
 *  2. Automatically falls back to /api/parse-fastag-pdf (multimodal OCR) for scanned PDFs or images.
 */
export async function parseFastagFile(file, { tripStartDate = '', tripEndDate = '' } = {}) {
  if (!file) return { ok: false, error: 'No file selected' };
  const mimeType = String(file.type || '').toLowerCase() || (file.name?.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '');
  const buffer = await file.arrayBuffer();

  // Tier 1: Instant local pure-JS extraction for native bank PDFs
  if (mimeType === 'application/pdf' || String(file.name || '').toLowerCase().endsWith('.pdf')) {
    try {
      const extractedText = await extractTextFromPdfBytes(buffer);
      if (extractedText && extractedText.length > 40) {
        const parsed = parseFastagStatementText(extractedText, { tripStartDate, tripEndDate });
        if (parsed.ok && parsed.totalToll > 0) {
          return { ...parsed, source: 'local_pdf' };
        }
      }
    } catch (_) {
      // Fall through to multimodal API fallback
    }
  }

  // Tier 2: Multimodal OCR fallback for scanned PDFs, custom font encodings, or toll screenshots
  if (typeof fetch === 'function') {
    try {
      const base64Data = arrayBufferToBase64(buffer);
      const res = await fetch('/api/parse-fastag-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mimeType: mimeType || 'application/pdf',
          base64Data,
          tripStartDate,
          tripEndDate,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && Number(data.totalToll) > 0) {
          return { ...data, source: 'multimodal_ocr' };
        }
      }
    } catch (_) {}
  }

  return {
    ok: false,
    error: 'Could not read toll total from this file. Check the PDF/image or enter Toll (₹) manually.',
  };
}
