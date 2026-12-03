/**
 * OCR & Receipt Digitalization Service for Spendi
 * Preprocesses receipt images, runs Tesseract.js recognition,
 * and parses structured line items, taxes, fees, discounts,
 * invoice metadata, merchant, date, currency, and category.
 */

import Tesseract from 'tesseract.js';

const OCR_CONFIG = {
  language: 'eng',
  oem: Tesseract.OEM.LSTM_ONLY,
  psm: Tesseract.PSM.SINGLE_BLOCK || '6',
};

// Core keyword matrix (kept balanced for category-matching consistency)
const CATEGORY_KEYWORDS = {
  food: [
    'restaurant', 'cafe', 'coffee', 'pizza', 'burger', 'sandwich', 'food', 'dining',
    'lunch', 'dinner', 'breakfast', 'grocery', 'supermarket', 'bakery', 'starbucks',
    'mcdonald', 'subway', 'kfc', 'chipotle', 'panera', 'dominos', 'dunkin', 'tim hortons',
    'whole foods', 'trader joe', 'safeway', 'kroger', 'publix', 'aldi', 'wegmans',
    'applebee', 'cheesecake factory', 'chick-fil-a',
  ],
  transport: [
    'taxi', 'uber', 'lyft', 'ola', 'grab', 'bolt', 'via', 'cab', 'rideshare',
    'fuel', 'gas', 'petrol', 'parking', 'toll', 'bus', 'train', 'metro', 'subway pass',
    'airline', 'airlines', 'flight', 'airport', 'united', 'delta', 'american airlines',
    'southwest', 'jetblue', 'british airways', 'lufthansa', 'emirates', 'qatar airways',
    'hotel', 'marriott', 'hilton', 'hyatt', 'airbnb', 'booking.com', 'expedia',
  ],
  shopping: [
    'retail', 'store', 'shop', 'mall', 'clothing', 'apparel', 'amazon', 'target',
    'walmart', 'costco', 'best buy', 'ikea', 'apple store', 'apple.com/bill', 'itunes',
    'ebay', 'etsy', 'shein', 'boots', 'primark', 'h&m', 'zara', 'nike', 'adidas',
    'uniqlo', 'macy', 'nordstrom',
  ],
  entertainment: [
    'cinema', 'movie', 'theatre', 'theater', 'concert', 'entertainment', 'game',
    'spotify', 'netflix', 'hulu', 'disney+', 'disney plus', 'apple tv', 'apple music',
    'youtube premium', 'prime video', 'hbo', 'max', 'ticket', 'amc', 'regal cinemas',
    'steam', 'playstation', 'xbox', 'nintendo',
  ],
  bills: [
    'electric', 'electricity', 'water', 'internet', 'broadband', 'wifi', 'phone',
    'mobile', 'cellular', 'utility', 'utilities', 'bill', 'subscription', 'gym',
    'comcast', 'verizon', 'at&t', 't-mobile', 'spectrum', 'xfinity', 'pg&e', 'duke energy',
  ],
  rent: [
    'rent', 'lease', 'landlord', 'apartment', 'housing', 'mortgage', 'property management',
  ],
  health: [
    'pharmacy', 'cvs', 'walgreens', 'rite aid', 'doctor', 'hospital', 'medical',
    'health', 'dentist', 'clinic', 'urgent care', 'blue cross', 'aetna', 'cigna',
    'kaiser', 'labcorp', 'quest diagnostics',
  ],
  education: [
    'tuition', 'university', 'college', 'school', 'course', 'udemy', 'coursera',
    'edx', 'duolingo', 'textbook', 'education', 'khan academy',
  ],
  travel: [
    'airline', 'airlines', 'flight', 'airport', 'tsa', 'boarding pass', 'hotel',
    'marriott', 'hilton', 'hyatt', 'airbnb', 'booking.com', 'expedia', 'kayak',
    'rental car', 'hertz', 'avis', 'enterprise', 'cruise', 'passport', 'visa fee',
  ],
  subscriptions: [
    'subscription', 'recurring', 'monthly plan', 'annual plan', 'apple.com/bill',
    'icloud', 'google one', 'dropbox', 'github', 'figma', 'notion', 'slack',
    'adobe', 'microsoft 365', 'office 365', 'linkedin premium', 'tinder', 'bumble',
    'patreon', 'onlyfans', 'substack',
  ],
};

// High-precision Indian + global receipt merchant & domain classifiers
// Checked when core match is tied or for unambiguous regional merchants
const REGIONAL_MERCHANT_CATEGORIES = [
  { category: 'food', patterns: [/\bzomato\b/i, /\bswiggy\b(?!.*instamart)/i, /\bhaldiram/i, /\bbikanervala\b/i, /\bbarbeque nation\b/i, /\bblue tokai\b/i, /\bthird wave\b/i, /\bchaayos\b/i, /\bchai point\b/i, /\bsaravana bhavan\b/i, /\bdarshini\b/i, /\bbiryani\b/i, /\bdosa\b/i, /\btandoori\b/i, /\bpaneer\b/i, /\bmurgh\b/i, /\bkadhai\b/i, /\bpapad\b/i, /\bplatter\b/i, /\bwhisky\b/i, /\bwhiskey\b/i, /\bsupper\b/i, /\bwaitor\b/i, /\bwaiter\b/i, /\bblinkit\b/i, /\bzepto\b/i, /\binstamart\b/i, /\bbigbasket\b/i, /\bdmart\b/i, /\breliance fresh\b/i, /\bjiomart\b/i, /\bnature's basket\b/i, /\bfssai\b/i, /\bkitchen\b/i, /\bbistro\b/i, /\bdhbb?a\b/i, /\bbrewery\b/i, /\bpub\b/i, /\bfish and chips\b/i, /\blager\b/i, /\bale\b/i] },
  { category: 'transport', patterns: [/\brapido\b/i, /\bnamma yatri\b/i, /\bbluesmart\b/i, /\bindianoil\b/i, /\bbpcl\b/i, /\bhpcl\b/i, /\bbharat petroleum\b/i, /\bhindustan petroleum\b/i, /\bnayara\b/i, /\bshell\b.*(fuel|petrol|diesel|station)/i, /\bfastag\b/i, /\btoll plaza\b/i, /\bdelhi metro\b/i, /\bdmrc\b/i, /\bnamma metro\b/i, /\birctc\b/i, /\bmumbai metro\b/i, /\bdiesel\b/i, /\bpetrol\b/i] },
  { category: 'travel', patterns: [/\bindigo\b/i, /\bair india\b/i, /\bvistara\b/i, /\bakasa\b/i, /\bspicejet\b/i, /\bmakemytrip\b/i, /\bgoibibo\b/i, /\bcleartrip\b/i, /\btaj hotels?\b/i, /\boyo\b/i, /\bitc hotels?\b/i, /\bzostel\b/i, /\bcheck[- ]?in\b.*\bcheck[- ]?out\b/i, /\bpnr\b/i] },
  { category: 'bills', patterns: [/\btata power\b/i, /\bbescom\b/i, /\bmsedcl\b/i, /\badani electricity\b/i, /\bairtel\b/i, /\bjio\s*(fiber|postpaid|prepaid|telecom)\b/i, /\bact fibernet\b/i, /\bvodafone\b/i, /\bbilldesk\b/i, /\bmahanagar gas\b/i, /\bindraprastha gas\b/i, /\bjala? board\b/i, /\bbwssb\b/i, /\bconsumer no\b/i, /\bkwh\b/i, /\bunits consumed\b/i] },
  { category: 'health', patterns: [/\bapollo pharmacy\b/i, /\bmedplus\b/i, /\bpharmeasy\b/i, /\b1mg\b/i, /\btata 1mg\b/i, /\blal pathlabs\b/i, /\bthyrocare\b/i, /\bmax healthcare\b/i, /\bfortis\b/i, /\bmanipal hospital\b/i, /\bpracto\b/i, /\bprescription\b/i, /\btablet[s]?\b/i, /\bdiagnostic/i, /\bconsultation\b/i] },
  { category: 'shopping', patterns: [/\bflipkart\b/i, /\bmyntra\b/i, /\bnykaa\b/i, /\bajio\b/i, /\bmeesho\b/i, /\bdecathlon\b/i, /\bcroma\b/i, /\breliance digital\b/i, /\bvijay sales\b/i, /\blenskart\b/i, /\bfabindia\b/i, /\bwestside\b/i, /\bpantaloons\b/i, /\bshoppers stop\b/i] },
  { category: 'entertainment', patterns: [/\bbookmyshow\b/i, /\bpvr\b/i, /\binox\b/i, /\bcinepolis\b/i, /\bimax\b/i, /\bhotstar\b/i, /\bjiocinema\b/i, /\bson\s?liv\b/i, /\bbowling\b/i, /\barcade\b/i] },
  { category: 'subscriptions', patterns: [/\bchatgpt\b/i, /\bopenai\b/i, /\bvercel\b/i, /\bsupabase\b/i, /\bcloudflare\b/i, /\baws\b/i, /\bcult\.?fit\b/i, /\bgold's gym\b/i, /\bfitness\b.*\bmembership\b/i, /\bsaas\b/i] },
  { category: 'rent', patterns: [/\bhouse rent\b/i, /\bmonthly rent\b/i, /\bmaintenance charges?\b/i, /\bsecurity deposit\b/i, /\bnobroker\b/i, /\bmygate\b/i, /\bflat\s*(no|#)?\b/i] },
  { category: 'education', patterns: [/\bunacademy\b/i, /\bbyju\b/i, /\bphysics wallah\b/i, /\bupgrad\b/i, /\bexam fee\b/i, /\bsemester\b/i, /\bbookstore\b/i, /\bstationery\b/i] },
];

const KNOWN_BRAND_CASE = new Map([
  ['kfc', 'KFC'],
  ['dmart', 'DMart'],
  ['irctc', 'IRCTC'],
  ['pvr', 'PVR Cinemas'],
  ['inox', 'INOX'],
  ['hpcl', 'HPCL'],
  ['bpcl', 'BPCL'],
  ['bescom', 'BESCOM'],
  ['msedcl', 'MSEDCL'],
  ['bwssb', 'BWSSB'],
  ['dmrc', 'Delhi Metro'],
  ['aws', 'Amazon Web Services'],
  ['h&m', 'H&M'],
  ['cvs', 'CVS Pharmacy'],
  ['1mg', 'Tata 1mg'],
  ['mcdonald', "McDonald's"],
  ['mcdonalds', "McDonald's"],
  ['dominos', "Domino's Pizza"],
  ['haldiram', "Haldiram's"],
  ['haldirams', "Haldiram's"],
]);

const BOILERPLATE_LINE_RE = /^(tax\s+invoice|retail\s+invoice|invoice|cash\s+memo|bill\s+of\s+supply|estimate|proforma|receipt|e-receipt|customer\s+copy|merchant\s+copy|office\s+copy|duplicate|original\s+for\s+recipient|welcome(\s+to)?|thank\s+you|visit\s+again|page\s+\d+|[*\-=_~#.\s]{3,})$/i;
const METADATA_LINE_RE = /^(gstin|gst\s*no|fssai|cin|pan|tin|vat\s*reg|sac|hsn|tel|ph|phone|mob|mobile|fax|email|web|www\.|http|date|time|bill\s*(?:no|ho|n0)|inv(oice)?\s*(no|#)|order\s*(id|no|#)|receipt\s*(no|#)|txn|ref|table|takle|server|cashier|waitor|waiter|steward|kot|pax|covers|pos\s*(?:id|no|num|#|:|\d)|terminal\s*(?:id|no|num|#|:|\d)|operator|address|lane|street|road|floor|sector|block|city|pin|zip)\b/i;

const SUMMARY_STOP_RE = /\b(sub[\s-]*total|item\s+total|food\s+total|beverage\s+total|taxable\s+(value|amount)|net\s+(value|amount|payable|total|to\s+pay)|met\s+to\s+(?:pay|fay)|grand\s+total|bill\s+total|invoice\s+total|total\s+(payable|due|amount|paid|incl|before|after|qty|quantity|items|units|savings|discount|tax|gst|inr|usd|eur|gbp)|balance\s+due|amount\s+(due|paid|payable|tendered)|to\s+pay|cgst|sgst|igst|utgst|gst\b|v\.?\s*a\.?\s*t\.?\b|yoalts?\b|sales\s+tax|service\s+tax|cess|service\s+charge|delivery\s+(fee|charge)|packing|packaging\s+(fee|charge)|platform\s+fee|convenience\s+fee|handling\s+(fee|charge)|booking\s+fee|fuel\s+surcharge|surge|tip|gratuity|discount|promo|coupon|voucher|cashback|you\s+saved|savings|less\s*:|round\s*off|rounding|rounded|cash\s+paid|change\s+due|upi\s+paid|card\s+paid|visa|mastercard|rupay|paid\s+via)\b/i;

// ====================================================
// Numeric & Text Helpers
// ====================================================

export const parseNumericAmount = (raw) => {
  if (raw === null || raw === undefined) return null;
  let cleaned = String(raw).trim();
  if (!cleaned) return null;
  cleaned = cleaned
    .replace(/[₹$€£]/g, '')
    .replace(/\b(?:INR|USD|EUR|GBP|Rs\.?)(?=\s|\d|$)/gi, '')
    .replace(/\/-/g, '')
    .trim();

  // Remove space thousands separators (e.g., "1 240.00")
  cleaned = cleaned.replace(/(?<=\d)\s+(?=\d{3}\b)/g, '');

  // Handle European decimal comma when no dot is present and comma has 2 trailing digits (e.g. "42,50" -> "42.50")
  if (/^\d{1,3}(?:\.\d{3})*,\d{2}$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^\d+,\d{2}$/.test(cleaned)) {
    cleaned = cleaned.replace(',', '.');
  } else {
    cleaned = cleaned.replace(/,/g, '');
  }

  const num = parseFloat(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num >= 10000000) return null;
  return Number(num.toFixed(2));
};

const formatMerchantName = (raw) => {
  const cleaned = String(raw || '')
    .replace(/\s+/g, ' ')
    .replace(/^[|\-:*#.\s]+|[|\-:*#.\s]+$/g, '')
    .trim();
  if (!cleaned) return 'Expense from Receipt';

  const lower = cleaned.toLowerCase();
  for (const [key, display] of KNOWN_BRAND_CASE.entries()) {
    if (lower === key || lower.startsWith(`${key} `)) {
      return lower === key ? display : `${display}${cleaned.slice(key.length)}`;
    }
  }

  // Convert ALL CAPS lines to readable Title Case while keeping short acronyms
  if (cleaned === cleaned.toUpperCase() && /[A-Z]{3,}/.test(cleaned)) {
    return cleaned
      .split(' ')
      .map((word) => {
        const lw = word.toLowerCase();
        if (KNOWN_BRAND_CASE.has(lw)) return KNOWN_BRAND_CASE.get(lw);
        if (word.length <= 3 && /^[A-Z&]+$/.test(word)) return word;
        return lw.charAt(0).toUpperCase() + lw.slice(1);
      })
      .join(' ');
  }

  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
};

// ====================================================
// Browser Image Preprocessing
// ====================================================

/**
 * Enhances receipt readability before OCR in browser environments:
 * upscales low-resolution receipts and applies percentile contrast stretching.
 */
export const preprocessReceiptImage = async (image) => {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return image;
  }

  let objectUrl = null;
  try {
    let src = null;
    if (typeof image === 'string') {
      src = image;
    } else if (typeof Blob !== 'undefined' && image instanceof Blob) {
      objectUrl = URL.createObjectURL(image);
      src = objectUrl;
    } else {
      return image;
    }

    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = src;
    });

    if (!img.width || !img.height) return image;

    const scale = img.width < 1200 ? Math.min(2.2, 1400 / img.width) : 1;
    const width = Math.round(img.width * scale);
    const height = Math.round(img.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return image;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;

    // Sample inner 84% luminance percentiles so scanner borders don't compress receipt ink contrast
    const histogram = new Uint32Array(256);
    const lum = new Uint8Array(width * height);
    const xMin = Math.round(width * 0.08);
    const xMax = Math.round(width * 0.92);
    const yMin = Math.round(height * 0.05);
    const yMax = Math.round(height * 0.95);
    let sampledPixels = 0;

    for (let py = 0; py < height; py += 1) {
      for (let px = 0; px < width; px += 1) {
        const p = py * width + px;
        const i = p * 4;
        const y = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
        lum[p] = y;
        if (px >= xMin && px <= xMax && py >= yMin && py <= yMax) {
          histogram[y] += 1;
          sampledPixels += 1;
        }
      }
    }

    const totalSampled = Math.max(1, sampledPixels);
    const lowTarget = totalSampled * 0.015;
    const highTarget = totalSampled * 0.96;
    let acc = 0;
    let minY = 0;
    let maxY = 255;
    for (let v = 0; v < 256; v += 1) {
      acc += histogram[v];
      if (acc >= lowTarget && minY === 0) minY = v;
      if (acc >= highTarget) {
        maxY = v;
        break;
      }
    }
    const span = Math.max(24, maxY - minY);

    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const stretched = Math.max(0, Math.min(255, ((lum[p] - minY) * 255) / span));
      // Mild S-curve push toward crisp ink/paper separation without losing faint digits
      const finalVal = stretched < 120 ? stretched * 0.78 : Math.min(255, 120 + (stretched - 120) * 1.18);
      data[i] = finalVal;
      data[i + 1] = finalVal;
      data[i + 2] = finalVal;
      data[i + 3] = 255;
    }

    ctx.putImageData(imgData, 0, 0);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    return blob || image;
  } catch {
    return image;
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
};

// ====================================================
// Structured Parsers
// ====================================================

export const extractCurrency = (text) => {
  if (/₹|\bINR\b|\bRs\.?\b|\bRupees?\b/i.test(text)) return 'INR';
  if (/\b(?:GSTIN|TIN\s*NO|FSSAI|New Delhi|Mumbai|Bengaluru|Bangalore|Hyderabad|Chennai|Kolkata|Pune|Jaipur|Gurgaon|Noida)\b/i.test(text)) {
    return 'INR';
  }
  if (/£|\bGBP\b|\bPounds?\b/i.test(text)) return 'GBP';
  if (/€|\bEUR\b|\bEuros?\b/i.test(text)) return 'EUR';
  if (/\$|\bUSD\b|\bDollars?\b/i.test(text)) return 'USD';
  return 'INR';
};

export const extractInvoiceNumber = (text) => {
  const match = text.match(
    /(?:invoice|inv|bill|receipt|order|txn|transaction|booking|pnr|ref)\s*(?:no\.?|ho\.?|n0\.?|number|id|#|:)\s*[:#-]?\s*([A-Z0-9][A-Z0-9\-/]{2,24})/i
  );
  if (!match) return null;
  const candidate = match[1].trim();
  if (/^(date|time|total|amt|amount)$/i.test(candidate)) return null;
  return candidate;
};

export const extractPaymentMethod = (text) => {
  if (/\b(gpay|google pay|phonepe|paytm|bhim|upi)\b/i.test(text)) return 'UPI';
  if (/\bvisa\b/i.test(text)) return 'Visa Card';
  if (/\bmastercard\b/i.test(text)) return 'Mastercard';
  if (/\brupay\b/i.test(text)) return 'RuPay Card';
  if (/\bcredit\s*card\b/i.test(text)) return 'Credit Card';
  if (/\bdebit\s*card\b/i.test(text)) return 'Debit Card';
  if (/\bnet\s*banking\b/i.test(text)) return 'NetBanking';
  if (/\bapple\s*pay\b/i.test(text)) return 'Apple Pay';
  if (/\bcash\b/i.test(text) && !/\bcash\s*memo\b/i.test(text) && !/\bcashback\b/i.test(text)) return 'Cash';
  return null;
};

const pad2 = (n) => String(n).padStart(2, '0');

const toValidISODate = (year, month, day) => {
  let y = Number(year);
  if (y < 100) y += 2000;
  const m = Number(month);
  const d = Number(day);
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return `${y}-${pad2(m)}-${pad2(d)}`;
};

const MONTH_MAP = {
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

export const extractDate = (text) => {
  // 1. YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD
  const isoMatch = text.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (isoMatch) {
    const valid = toValidISODate(isoMatch[1], isoMatch[2], isoMatch[3]);
    if (valid) return valid;
  }

  // 2. Named months: "18 May 2026" or "18-May-26"
  const dmyTextMatch = text.match(
    /\b(\d{1,2})[\s\-/.]*(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[,\s\-/.]*(\d{2,4})\b/i
  );
  if (dmyTextMatch) {
    const m = MONTH_MAP[dmyTextMatch[2].toLowerCase()];
    const valid = toValidISODate(dmyTextMatch[3], m, dmyTextMatch[1]);
    if (valid) return valid;
  }

  // 3. Named months: "May 18, 2026"
  const mdyTextMatch = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?[,\s]+(\d{2,4})\b/i
  );
  if (mdyTextMatch) {
    const m = MONTH_MAP[mdyTextMatch[1].toLowerCase()];
    const valid = toValidISODate(mdyTextMatch[3], m, mdyTextMatch[2]);
    if (valid) return valid;
  }

  // 4. Numeric DD/MM/YYYY or MM/DD/YYYY
  const numericMatches = [...text.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/g)];
  const prefersMDY = /(\$|USD)/i.test(text) && !/(₹|\bINR\b|\bRs(?:\.|\s|\d)|\bGSTIN\b)/i.test(text);

  for (const match of numericMatches) {
    const a = Number(match[1]);
    const b = Number(match[2]);
    const year = match[3];
    if (a > 12) {
      const valid = toValidISODate(year, b, a);
      if (valid) return valid;
    } else if (b > 12) {
      const valid = toValidISODate(year, a, b);
      if (valid) return valid;
    } else {
      const valid = prefersMDY ? toValidISODate(year, a, b) : toValidISODate(year, b, a);
      if (valid) return valid;
    }
  }

  return new Date().toISOString().split('T')[0];
};

export const extractMerchant = (text) => {
  const lines = String(text || '').split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.length < 2 || line.length > 90) continue;
    if (BOILERPLATE_LINE_RE.test(line)) continue;
    if (METADATA_LINE_RE.test(line)) continue;
    if (SUMMARY_STOP_RE.test(line)) continue;
    if (/^[\d\s\-+()./:₹$€£]+$/.test(line)) continue;
    if (/\d{6,}/.test(line)) continue; // phone numbers / PIN / long IDs
    if (/^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/.test(line)) continue;
    // Skip lines that look like a price-ending item row
    if (/\s+[₹$€£]?\d[\d,]*\.\d{2}\s*$/.test(line)) continue;
    if (!/[a-zA-Z]{2,}/.test(line)) continue;

    return formatMerchantName(line);
  }

  return 'Expense from Receipt';
};

const isNonItemSummaryLine = (line) => {
  if (!line || line.length < 2) return true;
  if (BOILERPLATE_LINE_RE.test(line)) return true;
  if (METADATA_LINE_RE.test(line)) return true;
  if (SUMMARY_STOP_RE.test(line)) return true;
  // Filter noisy VAT / tax / surcharge operator lines like "AT. 812.50 : + 221.51" or "G.A.7. 820.00 : + 88.60"
  if (/[:+]\s*\+\s*[^\s]*\d[\d,.]*\s*$/.test(line) && /(?:@|\b(?:at|vat|gst|tax|8\d{1,2})\b|\.\d{2}\s*[:+])/i.test(line)) return true;
  if (/^[a-z¢]{0,2}\.?\s*[a48]\.?\s*[t7]\.?\s*(?:@|8)?\s*\d/i.test(line)) return true;
  if (/^(?:total\s*(?:[:(\-₹$€£\d]|$)|balance\b)/i.test(line)) return true;
  if (/\b(qty|quantity)\s*[:=]\s*\d+\b/i.test(line) && !/x\s*\d|@/i.test(line)) return true;
  if (/^\s*(item|dish|description|particulars|qty|gty|dty|rate|amnt|amt|amount|price|sr\.?\s*no)\b/i.test(line) && /\b(qty|gty|dty|rate|amnt|amt|amount|price)\b/i.test(line)) {
    return true;
  }
  return false;
};

const cleanItemName = (name) =>
  String(name || '')
    .replace(/^[\d]+[.)\s]+(?=[A-Za-z])/, '') // strip leading item serial like "1. "
    .replace(/^[-•·*]+\s*(?=[A-Za-z])/, '') // strip leading OCR bullet/dash artifacts
    .replace(/\s+[*#%¥]+$/g, '') // strip trailing POS tax flag markers
    .replace(/[.\-_·]{2,}\s*$/, '') // strip dot-leaders
    .replace(/\s+/g, ' ')
    .trim();

const AMOUNT_TOKEN = '(?:[₹$€£]|Rs\\.?|INR)?\\s*(\\d{1,3}(?:,\\d{2,3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)';

export const extractLineItems = (text) => {
  const lines = String(text || '').split(/\r?\n/);
  const items = [];
  let pendingWrappedName = '';

  const pushItem = ({ name, qty = 1, unitPrice = null, totalPrice }) => {
    const cleanName = cleanItemName(name);
    const total = typeof totalPrice === 'number' ? totalPrice : parseNumericAmount(totalPrice);
    if (!cleanName || cleanName.length < 2 || !/[a-zA-Z]/.test(cleanName)) return;
    if (SUMMARY_STOP_RE.test(cleanName) || METADATA_LINE_RE.test(cleanName)) return;
    if (!total || total <= 0 || total > 1000000) return;

    const cleanQty = Number.isFinite(qty) && qty > 0 && qty < 1000 ? Number(qty) : 1;
    const computedUnit =
      typeof unitPrice === 'number' && unitPrice > 0
        ? Number(unitPrice.toFixed(2))
        : Number((total / cleanQty).toFixed(2));

    items.push({
      id: `item-${items.length + 1}`,
      name: cleanName,
      qty: cleanQty,
      unitPrice: computedUnit,
      totalPrice: Number(total.toFixed(2)),
    });
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
      .replace(/(\.\d{2})\s*[.:,;]+\s*$/, '$1')
      .trim();
    if (!line) {
      pendingWrappedName = '';
      continue;
    }

    if (isNonItemSummaryLine(line)) {
      pendingWrappedName = '';
      continue;
    }

    // Wrapped line continuation: previous line was item title, current line has "2 x ₹150.00  ₹300.00" or "Qty 2  Rate 150.00  300.00"
    if (pendingWrappedName) {
      const wrappedQtyMatch = line.match(
        new RegExp(`^(?:qty[:\\s]*)?(\\d+(?:\\.\\d+)?)\\s*(?:x|\\*|@|nos?|pcs?|units?)\\s*${AMOUNT_TOKEN}(?:\\s*=\\s*|\\s+)${AMOUNT_TOKEN}?$`, 'i')
      );
      if (wrappedQtyMatch) {
        const q = parseFloat(wrappedQtyMatch[1]);
        const unit = parseNumericAmount(wrappedQtyMatch[2]);
        const tot = parseNumericAmount(wrappedQtyMatch[3]) ?? (unit ? Number((q * unit).toFixed(2)) : null);
        if (tot) {
          pushItem({ name: pendingWrappedName, qty: q, unitPrice: unit, totalPrice: tot });
          pendingWrappedName = '';
          continue;
        }
      }
    }

    // 1. "Item Name  18.42 L @ 96.72   1,781.58" or "Milk 1L @ 68.00 x 2 = 136.00"
    const atRateMatch = line.match(
      new RegExp(`^(.+?)\\s+(\\d+(?:\\.\\d+)?)\\s*(?:[a-z]{1,4})?\\s*@\\s*${AMOUNT_TOKEN}(?:\\s*[x*]\\s*(\\d+(?:\\.\\d+)?))?\\s*(?:=|\\s)\\s*${AMOUNT_TOKEN}$`, 'i')
    );
    if (atRateMatch) {
      const q1 = parseFloat(atRateMatch[2]);
      const unit = parseNumericAmount(atRateMatch[3]);
      const q2 = atRateMatch[4] ? parseFloat(atRateMatch[4]) : q1;
      const tot = parseNumericAmount(atRateMatch[5]);
      if (tot) {
        pushItem({ name: atRateMatch[1], qty: q2, unitPrice: unit, totalPrice: tot });
        pendingWrappedName = '';
        continue;
      }
    }

    // 2. "2 x Butter Chicken   560.00" or "2x Cold Coffee 240.00" or "2 * Paneer Tikka ₹440"
    const prefixQtyMatch = line.match(
      new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*[x*]\\s+(.+?)\\s+${AMOUNT_TOKEN}$`, 'i')
    ) || line.match(
      new RegExp(`^(\\d+)x\\s+(.+?)\\s+${AMOUNT_TOKEN}$`, 'i')
    );
    if (prefixQtyMatch) {
      const q = parseFloat(prefixQtyMatch[1]);
      const tot = parseNumericAmount(prefixQtyMatch[3]);
      if (tot) {
        pushItem({ name: prefixQtyMatch[2], qty: q, totalPrice: tot });
        pendingWrappedName = '';
        continue;
      }
    }

    // 3. "Paneer Tikka   2   160.00   320.00" (Name | Qty | UnitPrice | Total — even with single space from Tesseract)
    const tableRowMatch = line.match(
      new RegExp(`^(.+?)\\s+(\\d+(?:\\.\\d+)?)\\s+${AMOUNT_TOKEN}\\s+${AMOUNT_TOKEN}$`, 'i')
    );
    if (tableRowMatch) {
      const q = parseFloat(tableRowMatch[2]);
      const unit = parseNumericAmount(tableRowMatch[3]);
      const tot = parseNumericAmount(tableRowMatch[4]);
      const hasMathAlignment = unit && q > 0 && q < 200 && Math.abs(q * unit - tot) <= Math.max(2, tot * 0.15);
      const hasMultiSpace = /\s{2,}/.test(line);
      if (tot && (hasMultiSpace ? (!unit || Math.abs(q * unit - tot) <= Math.max(2, tot * 0.15)) : hasMathAlignment)) {
        pushItem({ name: tableRowMatch[1], qty: q, unitPrice: unit, totalPrice: tot });
        pendingWrappedName = '';
        continue;
      }
    }

    // 4. "2   Paneer Tikka   160.00   320.00" or "2   Paneer Tikka   320.00"
    const leadingQtyColsMatch = line.match(
      new RegExp(`^(\\d{1,3})\\s+([A-Za-z].+?)\\s+${AMOUNT_TOKEN}(?:\\s+${AMOUNT_TOKEN})?$`, 'i')
    );
    if (leadingQtyColsMatch) {
      const q = parseFloat(leadingQtyColsMatch[1]);
      const firstAmt = parseNumericAmount(leadingQtyColsMatch[3]);
      const secondAmt = parseNumericAmount(leadingQtyColsMatch[4]);
      const tot = secondAmt ?? firstAmt;
      const unit = secondAmt ? firstAmt : null;
      if (tot && q > 0 && q < 100) {
        pushItem({ name: leadingQtyColsMatch[2], qty: q, unitPrice: unit, totalPrice: tot });
        pendingWrappedName = '';
        continue;
      }
    }

    // 5. "Butter Naan x4   240.00", "Masala Dosa (x2)  180.00", or POS dot-matrix "Lahori Murgh 1 * 180.00" / "Heer Bottle 5 #0 300.00"
    const suffixQtyMatch = line.match(
      new RegExp(`^(.+?)\\s+(?:\\(?[x*]\\s*(\\d+)|(\\d+)\\s*[x*]\\)?)\\s+${AMOUNT_TOKEN}$`, 'i')
    );
    if (suffixQtyMatch) {
      const q = parseFloat(suffixQtyMatch[2] || suffixQtyMatch[3]);
      const tot = parseNumericAmount(suffixQtyMatch[4]);
      if (tot) {
        pushItem({ name: suffixQtyMatch[1], qty: q, totalPrice: tot });
        pendingWrappedName = '';
        continue;
      }
    }

    const posQtyFlagMatch = line.match(
      new RegExp(`^(.+?)\\s+(\\d{1,2})\\s*[*#%x×¥Hh+](?:\\s*0)?\\s+${AMOUNT_TOKEN}$`, 'i')
    );
    if (posQtyFlagMatch) {
      const q = parseFloat(posQtyFlagMatch[2]);
      const tot = parseNumericAmount(posQtyFlagMatch[3]);
      if (tot && q > 0 && q < 100) {
        pushItem({ name: posQtyFlagMatch[1], qty: q, totalPrice: tot });
        pendingWrappedName = '';
        continue;
      }
    }

    // 5b. POS line where qty digit wasn't scanned cleanly before marker: "Papad * 75.00" or "Beer Bottle #0 300.00"
    const flagOnlyMatch = line.match(
      new RegExp(`^(.+?)\\s+[*#%¥]+(?:\\s*0)?\\s+${AMOUNT_TOKEN}$`, 'i')
    );
    if (flagOnlyMatch) {
      const tot = parseNumericAmount(flagOnlyMatch[2]);
      if (tot) {
        pushItem({ name: flagOnlyMatch[1], qty: 1, totalPrice: tot });
        pendingWrappedName = '';
        continue;
      }
    }

    // 6. Standard single line "Item Name ..... ₹249.00" or "Uber Premier Base Fare   185.00"
    const singleLineMatch = line.match(
      new RegExp(`^(.+?)(?:[\\s\\.\\-_·]{2,}|\\s+(?=[₹$€£]|Rs\\.?|INR))${AMOUNT_TOKEN}$`, 'i')
    ) || line.match(
      /^([A-Za-z][A-Za-z0-9\s&/(),.'+-]{2,60}?)\s+((?:\d{1,3}(?:,\d{2,3})+|\d+)\.\d{2})$/
    );

    if (singleLineMatch) {
      const tot = parseNumericAmount(singleLineMatch[2]);
      if (tot) {
        pushItem({ name: singleLineMatch[1], qty: 1, totalPrice: tot });
        pendingWrappedName = '';
        continue;
      }
    }

    // Candidate for wrapped multi-line item title (only after header lines)
    if (i > 0 && /[A-Za-z]{3,}/.test(line) && !/\d{6,}/.test(line) && line.length <= 60) {
      pendingWrappedName = line;
    } else {
      pendingWrappedName = '';
    }
  }

  return items;
};

const extractLineTrailingAmount = (line) => {
  const matches = [
    ...line.matchAll(/([+-]?\s*(?:[₹$€£]|Rs\.?|INR)?\s*\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|[+-]?\s*(?:[₹$€£]|Rs\.?|INR)?\s*\d+(?:\.\d{1,2})?)/gi),
  ];
  if (matches.length === 0) return null;
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const rawMatched = matches[i][0];
    const leadingWs = rawMatched.match(/^\s*/)?.[0].length || 0;
    const raw = rawMatched.trim();
    const tokenIdx = matches[i].index + leadingWs;
    const endIdx = matches[i].index + rawMatched.length;
    // Skip percentages like "18%" or "2.5%"
    if (line[endIdx] === '%') continue;
    // Skip digits embedded in alphanumeric codes like "SWG-99214" or "HP-9821"
    const prevChar = tokenIdx > 0 ? line[tokenIdx - 1] : '';
    if (/[A-Za-z0-9]/.test(prevChar)) continue;
    if (prevChar === '-' && tokenIdx > 1 && /[A-Za-z0-9]/.test(line[tokenIdx - 2])) continue;
    const isNeg = raw.startsWith('-');
    const parsed = parseNumericAmount(raw.replace(/^[+-]\s*/, ''));
    if (parsed !== null) {
      return isNeg ? -parsed : parsed;
    }
  }
  return null;
};

export const extractBreakdownAndTotal = (text, items = []) => {
  const lines = String(text || '').split(/\r?\n/);

  let subtotal = null;
  const taxes = [];
  const fees = [];
  let discount = 0;
  let roundOff = 0;
  const totalCandidates = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Ignore metadata reference numbers, GSTIN/FSSAI/HSN, and item/qty counts
    if (
      /\b(gstin|fssai|hsn|sac|total\s+(qty|quantity|items|units|savings))\b/i.test(line)
      || /\b(bill|invoice|inv|order|receipt|txn|ref|pump|nozzle|vehicle|reg|meter|consumer|account|customer|pnr|train|flight)\s*(no|num|number|id|#)\b/i.test(line)
    ) {
      continue;
    }

    const amt = extractLineTrailingAmount(line);
    if (amt === null) continue;
    const absAmt = Math.abs(amt);

    // Priority 1: Grand / Final Totals
    if (/\b(grand\s+total|net\s+payable|net\s+to\s+pay|met\s+to\s+(?:pay|fay)|total\s+payable|amount\s+payable|payable\s+amount|final\s+total|bill\s+total|invoice\s+total|total\s+due|balance\s+due|amount\s+due|total\s*\(incl\.?\s*tax\)|total\s+incl\.?\s*gst|to\s+pay)\b/i.test(line)) {
      totalCandidates.push({ priority: 100, amount: absAmt, raw: line });
      continue;
    }

    // Priority 2: Subtotal / Taxable Value
    if (/\b(sub[\s-]*total|item\s+total|food\s+total|beverage\s+total|taxable\s+(value|amount)|total\s+before\s+tax|merchandise\s+total)\b/i.test(line)) {
      subtotal = absAmt;
      continue;
    }

    // Priority 3: Taxes (including dotted V.A.T. & noisy thermal VAT lines like "AT. 812.50 : + 221.51")
    if (
      (/\b(cgst|sgst|igst|utgst|gst|sales\s+tax|service\s+tax|cess|tax)\b/i.test(line)
      || /\bv\.?\s*a\.?\s*t\.?\b/i.test(line)
      || /\byoalts?\b/i.test(line)
      || (/^[a-z¢]{0,2}\.?\s*[a48]\.?\s*[t7]\.?\s*(?:@|8)?\s*\d/i.test(line) && /[:+]\s*\+/.test(line)))
      && !/\btax\s+invoice\b/i.test(line)
    ) {
      const isVatLine = /\bv\.?\s*a\.?\s*t\.?\b|\byoalts?\b|^[a-z¢]{0,2}\.?\s*[a48]\.?\s*[t7]\./i.test(line);
      const labelMatch = line.match(/\b((?:c|s|i|ut)?gst(?:\s*@?\s*\d+(?:\.\d+)?%)?|sales\s+tax|service\s+tax|cess|tax)\b/i);
      const label = isVatLine ? 'VAT' : (labelMatch ? labelMatch[1].toUpperCase() : 'Tax');
      taxes.push({ label, amount: absAmt });
      continue;
    }

    // Priority 4: Fees & Tips
    if (/\b(service\s+charge|delivery\s+(?:fee|charge)|pack(?:ing|aging)\s+(?:fee|charge)|platform\s+fee|convenience\s+fee|handling\s+(?:fee|charge)|surge|tip|gratuity|booking\s+fee|fuel\s+surcharge)\b/i.test(line)) {
      const feeMatch = line.match(/\b(service\s+charge|delivery\s+(?:fee|charge)|pack(?:ing|aging)\s+(?:fee|charge)|platform\s+fee|convenience\s+fee|handling\s+(?:fee|charge)|tip|gratuity|booking\s+fee|fuel\s+surcharge)\b/i);
      const label = feeMatch
        ? feeMatch[1].replace(/\b\w/g, (c) => c.toUpperCase())
        : 'Fee';
      fees.push({ label, amount: absAmt });
      continue;
    }

    // Priority 5: Discounts / Coupons
    if (/\b(discount|promo|coupon|voucher|cashback|instant\s+off|less\s*:)\b/i.test(line) && !/\btotal\b/i.test(line)) {
      discount = Number((discount + absAmt).toFixed(2));
      continue;
    }

    // Priority 6: Round off
    if (/\b(round\s*off|rounding|rounded)\b/i.test(line)) {
      if (absAmt < 5) {
        roundOff = Number((roundOff + amt).toFixed(2));
      }
      continue;
    }

    // Priority 7: Generic Total / Amount Paid
    if (/\b(total\s+amount|amount\s+paid|paid\s+amount|total)\b/i.test(line)) {
      totalCandidates.push({ priority: 70, amount: absAmt, raw: line });
      continue;
    }
    if (/\b(amount|fare|bill)\b/i.test(line)) {
      totalCandidates.push({ priority: 45, amount: absAmt, raw: line });
    }
  }

  // Pick highest priority total (if tied on priority, prefer the later line on the receipt)
  totalCandidates.sort((a, b) => a.priority - b.priority);
  const bestCandidate = totalCandidates.length > 0 ? totalCandidates[totalCandidates.length - 1] : null;

  const itemsSum = items.reduce((s, it) => s + Number(it.totalPrice || 0), 0);
  const taxesSum = taxes.reduce((s, t) => s + Number(t.amount || 0), 0);
  const feesSum = fees.reduce((s, f) => s + Number(f.amount || 0), 0);

  if (subtotal === null && itemsSum > 0) {
    subtotal = Number(itemsSum.toFixed(2));
  }

  let total = bestCandidate?.amount ?? null;
  let confidence = bestCandidate ? (bestCandidate.priority >= 70 ? 0.92 : 0.78) : 0;

  if (total === null && (subtotal || itemsSum > 0)) {
    const base = subtotal ?? itemsSum;
    total = Number(Math.max(0, base + taxesSum + feesSum - discount + roundOff).toFixed(2));
    confidence = total > 0 ? 0.75 : 0;
  }

  // Fallback: look for currency-prefixed values (e.g., "$18.25" or "₹450.00")
  if (!total) {
    const currencyMatches = [
      ...String(text || '').matchAll(/(?:[₹$€£]|INR|Rs\.?)\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/gi),
    ]
      .map((m) => parseNumericAmount(m[1]))
      .filter((v) => v !== null);
    if (currencyMatches.length > 0) {
      total = Math.max(...currencyMatches);
      confidence = 0.68;
    }
  }

  return {
    total: total ?? 0,
    confidence,
    rawMatch: bestCandidate?.raw || null,
    breakdown: {
      subtotal: subtotal !== null ? Number(subtotal.toFixed(2)) : null,
      taxes,
      fees,
      discount: discount > 0 ? Number(discount.toFixed(2)) : 0,
      roundOff: Math.abs(roundOff) > 0.001 ? Number(roundOff.toFixed(2)) : 0,
      taxesTotal: Number(taxesSum.toFixed(2)),
      feesTotal: Number(feesSum.toFixed(2)),
    },
  };
};

export const extractAmount = (text) => {
  const { total, confidence, rawMatch } = extractBreakdownAndTotal(text, []);
  if (!total || total <= 0) return null;
  return {
    amount: total,
    confidence,
    rawMatch,
  };
};

const AMBIGUOUS_WORD_BOUNDARY_KEYWORDS = new Set([
  'via',
  'bill',
  'hospital',
  'ticket',
  'gas',
  'bus',
  'max',
  'cab',
  'tax',
  'rent',
  'pub',
]);

const sanitizeCategoryNoise = (text) => String(text || '')
  .toLowerCase()
  .replace(/\bpaid\s+via\b/g, 'paid through')
  .replace(/\bbill\s*(?:no|ho|n0|num|number|id|#|:|date|total|amount|of\s+supply)\b/g, 'receipt ref')
  .replace(/\b(?:e-?ticket(?:ing)?|train\s+ticket|flight\s+ticket|bus\s+ticket)\b/g, 'travel pass')
  .replace(/\b(?:sparkling|mineral|drinking|coconut|spring|rose|tonic|micellar|bottled|aerated|soda|plain|distilled)\s+(?:water|hater)\b/g, 'beverage');

const matchesCategoryKeyword = (sanitizedLowerText, keyword) => {
  if (AMBIGUOUS_WORD_BOUNDARY_KEYWORDS.has(keyword)) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(sanitizedLowerText);
  }
  return sanitizedLowerText.includes(keyword);
};

export const categorizeExpense = (text) => {
  const rawLower = String(text || '').toLowerCase();
  const sanitized = sanitizeCategoryNoise(rawLower);

  let bestMatch = { category: 'other', confidence: 0 };

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    const matches = keywords.filter((keyword) => matchesCategoryKeyword(sanitized, keyword)).length;
    const confidence = matches / keywords.length;

    if (confidence > bestMatch.confidence) {
      bestMatch = { category, confidence };
    }
  }

  // Regional & multi-signal merchant patterns override weak single generic hits (like 'retail' on BigBasket)
  let bestRegional = null;
  for (const rule of REGIONAL_MERCHANT_CATEGORIES) {
    const hitCount = rule.patterns.filter((rx) => rx.test(rawLower)).length;
    if (hitCount > 0) {
      const conf = Math.min(0.85, 0.45 + hitCount * 0.15);
      if (!bestRegional || conf > bestRegional.confidence) {
        bestRegional = { category: rule.category, confidence: conf };
      }
    }
  }

  // Prefer base CATEGORY_KEYWORDS when strongly matched (>= 2 hits) or when it's an explicit utility/SaaS override like 'Amazon Web Services'
  if (bestRegional && (bestMatch.confidence === 0 || (bestMatch.confidence < 0.08 && !/\bweb services\b/i.test(rawLower)))) {
    return bestRegional;
  }

  return bestMatch;
};

/**
 * Pure parser turning raw OCR text into a full digitalized receipt object.
 */
export const parseReceiptText = (rawText) => {
  const text = String(rawText || '').trim();
  const currency = extractCurrency(text);
  const items = extractLineItems(text);
  const { total, confidence, rawMatch, breakdown } = extractBreakdownAndTotal(text, items);
  const date = extractDate(text);
  const merchant = extractMerchant(text);
  const invoiceNumber = extractInvoiceNumber(text);
  const paymentMethod = extractPaymentMethod(text);
  const categoryData = categorizeExpense(text);

  return {
    success: text.length > 0,
    amount: total,
    amountConfidence: confidence,
    currency,
    date,
    merchant,
    invoiceNumber,
    paymentMethod,
    category: categoryData.category,
    categoryConfidence: categoryData.confidence,
    items,
    breakdown,
    rawText: text,
    rawMatch,
    timestamp: new Date().toISOString(),
  };
};

// ====================================================
// Tesseract.js Execution
// ====================================================

export const extractTextFromImage = async (image, onProgress = null) => {
  let worker = null;
  try {
    const prepared = await preprocessReceiptImage(image);
    const logger = (m) => {
      if (onProgress && (m.status === 'recognizing text' || m.status === 'recognizing')) {
        onProgress(Math.round(m.progress * 100));
      }
    };

    if (typeof Tesseract.createWorker === 'function') {
      worker = await Tesseract.createWorker(OCR_CONFIG.language, OCR_CONFIG.oem, { logger });
      if (typeof worker.setParameters === 'function') {
        await worker.setParameters({
          tessedit_pageseg_mode: String(OCR_CONFIG.psm || '6'),
          preserve_interword_spaces: '1',
        });
      }
      const { data: { text } } = await worker.recognize(prepared);
      return text;
    }

    const { data: { text } } = await Tesseract.recognize(prepared, OCR_CONFIG.language, { logger });
    return text;
  } catch (error) {
    console.error('Error extracting text from image:', error);
    throw new Error(`OCR failed: ${error.message}`, { cause: error });
  } finally {
    if (worker && typeof worker.terminate === 'function') {
      await worker.terminate().catch(() => {});
    }
  }
};

export const processReceiptImage = async (image, onProgress = null) => {
  try {
    if (onProgress) onProgress({ step: 'extracting', progress: 0 });
    const text = await extractTextFromImage(image, (progress) => {
      if (onProgress) onProgress({ step: 'extracting', progress });
    });

    if (!text || text.trim().length === 0) {
      throw new Error('No text found in image. Please ensure the receipt is clear and readable.');
    }

    if (onProgress) onProgress({ step: 'analyzing', progress: 85 });
    const parsed = parseReceiptText(text);
    if (onProgress) onProgress({ step: 'complete', progress: 100 });

    return parsed;
  } catch (error) {
    console.error('Error processing receipt:', error);
    return {
      success: false,
      error: error.message,
      amount: 0,
      amountConfidence: 0,
      currency: 'INR',
      date: new Date().toISOString().split('T')[0],
      merchant: null,
      invoiceNumber: null,
      paymentMethod: null,
      category: 'other',
      categoryConfidence: 0,
      items: [],
      breakdown: { subtotal: null, taxes: [], fees: [], discount: 0, roundOff: 0, taxesTotal: 0, feesTotal: 0 },
      rawText: null,
    };
  }
};

export const validateOCRResult = (ocrResult) => {
  const issues = [];

  if (!ocrResult.success) {
    issues.push('OCR extraction failed');
  }

  if (ocrResult.amount <= 0) {
    issues.push('Amount could not be extracted');
  } else if (ocrResult.amountConfidence < 0.5) {
    issues.push('Low confidence in amount extraction');
  }

  if (!ocrResult.date) {
    issues.push('Date could not be extracted');
  }

  if (!ocrResult.merchant) {
    issues.push('Merchant name could not be extracted');
  }

  if (ocrResult.categoryConfidence < 0.3) {
    issues.push('Category suggestion may be inaccurate');
  }

  return {
    isValid: issues.length === 0,
    isUsable: ocrResult.amount > 0 || Boolean(ocrResult.items && ocrResult.items.length > 0),
    issues,
    warnings: ocrResult.categoryConfidence < 0.6 ? ['Category suggestion may not be accurate'] : [],
  };
};

export const batchProcessReceipts = async (images, onProgress = null) => {
  const results = [];

  for (let i = 0; i < images.length; i++) {
    const image = images[i];
    const result = await processReceiptImage(image, (status) => {
      if (onProgress) {
        const overallProgress = ((i + status.progress / 100) / images.length) * 100;
        onProgress({
          ...status,
          currentFile: i + 1,
          totalFiles: images.length,
          overallProgress: Math.round(overallProgress),
        });
      }
    });
    results.push(result);
  }

  return results;
};

export const formatOCRForUI = (ocrResult) => {
  return {
    title: ocrResult.merchant || 'Expense from Receipt',
    amount: ocrResult.amount?.toString() || '',
    date: ocrResult.date || new Date().toISOString().split('T')[0],
    category: ocrResult.category || 'other',
    suggestedCategory: ocrResult.category,
    currency: ocrResult.currency || 'INR',
    invoiceNumber: ocrResult.invoiceNumber || '',
    paymentMethod: ocrResult.paymentMethod || '',
    items: Array.isArray(ocrResult.items) ? ocrResult.items : [],
    breakdown: ocrResult.breakdown || {
      subtotal: null,
      taxes: [],
      fees: [],
      discount: 0,
      roundOff: 0,
      taxesTotal: 0,
      feesTotal: 0,
    },
    confidence: {
      amount: Math.round((ocrResult.amountConfidence || 0) * 100),
      category: Math.round((ocrResult.categoryConfidence || 0) * 100),
    },
    raw: ocrResult,
    isAutoFilled: true,
  };
};

export const checkOCRSupport = () => {
  try {
    return typeof Tesseract !== 'undefined';
  } catch {
    return false;
  }
};

export const getOCRVersion = () => {
  try {
    return Tesseract.version || 'unknown';
  } catch {
    return 'unavailable';
  }
};
