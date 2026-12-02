/**
 * OCR Service for Spendi
 * Uses Tesseract.js for client-side receipt and invoice recognition
 * Extracts expense details: amount, date, merchant, category
 */

import Tesseract from 'tesseract.js';

// ====================================================
// Constants
// ====================================================

const OCR_CONFIG = {
  language: 'eng',
  oem: Tesseract.OEM.LSTM_ONLY,
  psm: Tesseract.PSM.AUTO
};

const AMOUNT_PATTERNS = [
  /total[\s:]+[$₹€£]?\s*(\d+\.?\d*)/gi,
  /amount[\s:]+[$₹€£]?\s*(\d+\.?\d*)/gi,
  /[$₹€£]\s*(\d+\.?\d*)/g,
  /(\d+\.?\d*)\s*(?:dollars?|rupees?|euros?|pounds?)/gi,
  /total.*?[$₹€£]?\s*(\d+\.?\d*)/gi
];

const DATE_PATTERNS = [
  /(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/g,
  /(\d{4})[-/](\d{1,2})[-/](\d{1,2})/g,
  /(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})[,]?\s+(\d{4})/gi
];

// Keyword lists cover the modern merchant spectrum surfaced in
// VaultBank/SerenMind-style receipts (Apple, Uber, Starbucks, Amazon, Netflix,
// Airlines, Grocery, etc.). Lists are tuned to *contain* the brand string OR a
// common synonym so receipts from any of these vendors get a confident category.
const CATEGORY_KEYWORDS = {
  'food': [
    'restaurant', 'cafe', 'coffee', 'pizza', 'burger', 'sandwich', 'food', 'dining',
    'lunch', 'dinner', 'breakfast', 'grocery', 'supermarket', 'bakery', 'starbucks',
    'mcdonald', 'subway', 'kfc', 'chipotle', 'panera', 'dominos', 'dunkin', 'tim hortons',
    'whole foods', 'trader joe', 'safeway', 'kroger', 'publix', 'aldi', 'wegmans',
    'applebee', 'cheesecake factory', 'chick-fil-a'
  ],
  'transport': [
    'taxi', 'uber', 'lyft', 'ola', 'grab', 'bolt', 'via', 'cab', 'rideshare',
    'fuel', 'gas', 'petrol', 'parking', 'toll', 'bus', 'train', 'metro', 'subway pass',
    'airline', 'airlines', 'flight', 'airport', 'united', 'delta', 'american airlines',
    'southwest', 'jetblue', 'british airways', 'lufthansa', 'emirates', 'qatar airways',
    'hotel', 'marriott', 'hilton', 'hyatt', 'airbnb', 'booking.com', 'expedia'
  ],
  'shopping': [
    'retail', 'store', 'shop', 'mall', 'clothing', 'apparel', 'amazon', 'target',
    'walmart', 'costco', 'best buy', 'ikea', 'apple store', 'apple.com/bill', 'itunes',
    'ebay', 'etsy', 'shein', 'boots', 'primark', 'h&m', 'zara', 'nike', 'adidas',
    'uniqlo', 'macy', 'nordstrom'
  ],
  'entertainment': [
    'cinema', 'movie', 'theatre', 'theater', 'concert', 'entertainment', 'game',
    'spotify', 'netflix', 'hulu', 'disney+', 'disney plus', 'apple tv', 'apple music',
    'youtube premium', 'prime video', 'hbo', 'max', 'ticket', 'amc', 'regal cinemas',
    'steam', 'playstation', 'xbox', 'nintendo'
  ],
  'bills': [
    'electric', 'electricity', 'water', 'internet', 'broadband', 'wifi', 'phone',
    'mobile', 'cellular', 'utility', 'utilities', 'bill', 'subscription', 'gym',
    'comcast', 'verizon', 'at&t', 't-mobile', 'spectrum', 'xfinity', 'pg&e', 'duke energy'
  ],
  'rent': [
    'rent', 'lease', 'landlord', 'apartment', 'housing', 'mortgage', 'property management'
  ],
  'health': [
    'pharmacy', 'cvs', 'walgreens', 'rite aid', 'doctor', 'hospital', 'medical',
    'health', 'dentist', 'clinic', 'urgent care', 'blue cross', 'aetna', 'cigna',
    'kaiser', 'labcorp', 'quest diagnostics'
  ],
  'education': [
    'tuition', 'university', 'college', 'school', 'course', 'udemy', 'coursera',
    'edx', 'duolingo', 'textbook', 'education', 'khan academy'
  ],
  'travel': [
    'airline', 'airlines', 'flight', 'airport', 'tsa', 'boarding pass', 'hotel',
    'marriott', 'hilton', 'hyatt', 'airbnb', 'booking.com', 'expedia', 'kayak',
    'rental car', 'hertz', 'avis', 'enterprise', 'cruise', 'passport', 'visa fee'
  ],
  'subscriptions': [
    'subscription', 'recurring', 'monthly plan', 'annual plan', 'apple.com/bill',
    'icloud', 'google one', 'dropbox', 'github', 'figma', 'notion', 'slack',
    'adobe', 'microsoft 365', 'office 365', 'linkedin premium', 'tinder', 'bumble',
    'patreon', 'onlyfans', 'substack'
  ]
};

// ====================================================
// OCR Processing
// ====================================================

/**
 * Extract text from image using Tesseract.js
 * @param {File|Blob|string} image - Image file, blob, or URL
 * @param {Function} onProgress - Progress callback (0-100)
 * @returns {Promise<string>} Extracted text
 */
export const extractTextFromImage = async (image, onProgress = null) => {
  try {
    return await new Promise((resolve, reject) => {
      Tesseract.recognize(image, OCR_CONFIG.language, {
        logger: m => {
          if (onProgress && m.status === 'recognizing') {
            onProgress(Math.round(m.progress * 100));
          }
        }
      })
      .then(({ data: { text } }) => {
        resolve(text);
      })
      .catch(reject);
    });
  } catch (error) {
    console.error('Error extracting text from image:', error);
    throw new Error(`OCR failed: ${error.message}`, { cause: error });
  }
};

/**
 * Extract amount from text using regex patterns
 * @param {string} text - OCR text
 * @returns {Object|null} Extracted amount and confidence
 */
export const extractAmount = (text) => {
  for (const pattern of AMOUNT_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      for (let i = match.length - 1; i >= 0; i--) {
        const value = match[i];
        const amount = parseFloat(value.replace(/[^0-9.]/g, ''));
        
        if (amount > 0 && amount < 1000000) { // Sanity check
          return {
            amount: parseFloat(amount.toFixed(2)),
            confidence: 0.9,
            rawMatch: value
          };
        }
      }
    }
  }
  return null;
};

/**
 * Extract date from text using regex patterns
 * @param {string} text - OCR text
 * @returns {string|null} ISO date string (YYYY-MM-DD)
 */
export const extractDate = (text) => {
  for (const pattern of DATE_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      try {
        const dateStr = match[0];
        const date = new Date(dateStr);
        
        if (!isNaN(date.getTime())) {
          return date.toISOString().split('T')[0];
        }
      } catch {
        continue;
      }
    }
  }
  return new Date().toISOString().split('T')[0]; // Default to today
};

/**
 * Extract merchant name from text
 * Looks for common receipt headers
 * @param {string} text - OCR text
 * @returns {string|null} Merchant name
 */
export const extractMerchant = (text) => {
  const lines = text.split('\n');
  
  // First non-empty line is often the merchant name
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length > 2 && trimmed.length < 100 && !trimmed.match(/^\d+\.?\d*$/)) {
      // Exclude pure numbers and very long lines
      if (!trimmed.match(/\d{5,}/)) { // Exclude lines with long number sequences (likely order IDs)
        return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
      }
    }
  }
  
  return 'Expense from Receipt';
};

/**
 * Process receipt image and extract expense data
 * @param {File|Blob|string} image - Receipt image
 * @param {Function} onProgress - Progress callback
 * @returns {Promise<Object>} Extracted expense data
 */
export const processReceiptImage = async (image, onProgress = null) => {
  try {
    // Step 1: Extract text from image
    if (onProgress) onProgress({ step: 'extracting', progress: 0 });
    const text = await extractTextFromImage(image, (progress) => {
      if (onProgress) onProgress({ step: 'extracting', progress });
    });
    
    if (!text || text.trim().length === 0) {
      throw new Error('No text found in image. Please ensure the receipt is clear and readable.');
    }
    
    // Step 2: Extract key information
    if (onProgress) onProgress({ step: 'analyzing', progress: 50 });
    
    const amountData = extractAmount(text) || { amount: 0, confidence: 0 };
    const date = extractDate(text);
    const merchant = extractMerchant(text);
    const categoryData = categorizeExpense(text);
    
    // Step 3: Compile results
    if (onProgress) onProgress({ step: 'complete', progress: 100 });
    
    return {
      success: true,
      amount: amountData.amount,
      amountConfidence: amountData.confidence,
      date,
      merchant,
      category: categoryData.category,
      categoryConfidence: categoryData.confidence,
      rawText: text,
      rawMatch: amountData.rawMatch,
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    console.error('Error processing receipt:', error);
    return {
      success: false,
      error: error.message,
      amount: 0,
      amountConfidence: 0,
      date: new Date().toISOString().split('T')[0],
      merchant: null,
      category: 'other',
      categoryConfidence: 0,
      rawText: null
    };
  }
};

/**
 * Categorize expense based on keywords found in text
 * @param {string} text - OCR text
 * @returns {Object} Category and confidence
 */
export const categorizeExpense = (text) => {
  const lowerText = text.toLowerCase();
  let bestMatch = { category: 'other', confidence: 0 };

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    const matches = keywords.filter(keyword => lowerText.includes(keyword)).length;
    const confidence = matches / keywords.length;

    if (confidence > bestMatch.confidence) {
      bestMatch = { category, confidence };
    }
  }

  return bestMatch;
};

/**
 * Validate OCR results
 * @param {Object} ocrResult - Result from processReceiptImage
 * @returns {Object} Validation result with issues array
 */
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
    isUsable: ocrResult.amount > 0,
    issues,
    warnings: ocrResult.categoryConfidence < 0.6 ? ['Category suggestion may not be accurate'] : []
  };
};

/**
 * Batch process multiple receipt images
 * @param {Array<File>} images - Array of receipt images
 * @param {Function} onProgress - Progress callback
 * @returns {Promise<Array>} Array of OCR results
 */
export const batchProcessReceipts = async (images, onProgress = null) => {
  const results = [];
  
  for (let i = 0; i < images.length; i++) {
    const image = images[i];
    const result = await processReceiptImage(image, (status) => {
      if (onProgress) {
        const overallProgress = ((i + (status.progress / 100)) / images.length) * 100;
        onProgress({
          ...status,
          currentFile: i + 1,
          totalFiles: images.length,
          overallProgress: Math.round(overallProgress)
        });
      }
    });
    results.push(result);
  }
  
  return results;
};

/**
 * Format OCR result for UI display
 * @param {Object} ocrResult - Result from processReceiptImage
 * @returns {Object} Formatted result for UI
 */
export const formatOCRForUI = (ocrResult) => {
  return {
    title: ocrResult.merchant || 'Expense from Receipt',
    amount: ocrResult.amount?.toString() || '',
    date: ocrResult.date || new Date().toISOString().split('T')[0],
    category: ocrResult.category || 'other',
    suggestedCategory: ocrResult.category,
    confidence: {
      amount: Math.round(ocrResult.amountConfidence * 100),
      category: Math.round(ocrResult.categoryConfidence * 100)
    },
    raw: ocrResult,
    isAutoFilled: true
  };
};

// ====================================================
// Utilities
// ====================================================

/**
 * Check if browser supports OCR
 * @returns {boolean} Support status
 */
export const checkOCRSupport = () => {
  try {
    return typeof Tesseract !== 'undefined';
  } catch {
    return false;
  }
};

/**
 * Get OCR library version
 * @returns {string} Version string
 */
export const getOCRVersion = () => {
  try {
    return Tesseract.version || 'unknown';
  } catch {
    return 'unavailable';
  }
};
