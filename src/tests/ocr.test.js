import { describe, it, expect } from 'vitest';
import {
  formatOCRForUI,
  validateOCRResult,
  checkOCRSupport,
  getOCRVersion,
} from '../services/ocr';

describe('OCR Service Helpers', () => {
  it('validates a successful and complete OCR result', () => {
    const ocrResult = {
      success: true,
      amount: 45.5,
      amountConfidence: 0.95,
      date: '2026-09-01',
      merchant: 'Supermarket Grocery',
      category: 'food',
      categoryConfidence: 0.8,
      rawText: 'Total: $45.50\nSupermarket Grocery',
    };

    const validation = validateOCRResult(ocrResult);
    expect(validation.isValid).toBe(true);
    expect(validation.isUsable).toBe(true);
    expect(validation.issues).toHaveLength(0);
  });

  it('detects missing amount in OCR result', () => {
    const ocrResult = {
      success: true,
      amount: 0,
      amountConfidence: 0,
      date: '2026-09-01',
      merchant: 'Cafe',
      category: 'food',
      categoryConfidence: 0.5,
    };

    const validation = validateOCRResult(ocrResult);
    expect(validation.isValid).toBe(false);
    expect(validation.isUsable).toBe(false);
    expect(validation.issues).toContain('Amount could not be extracted');
  });

  it('formats OCR result accurately for UI consumption', () => {
    const ocrResult = {
      success: true,
      amount: 18.25,
      amountConfidence: 0.9,
      date: '2026-08-15',
      merchant: 'Starbucks Coffee',
      category: 'food',
      categoryConfidence: 0.75,
    };

    const formatted = formatOCRForUI(ocrResult);
    expect(formatted.title).toBe('Starbucks Coffee');
    expect(formatted.amount).toBe('18.25');
    expect(formatted.date).toBe('2026-08-15');
    expect(formatted.category).toBe('food');
    expect(formatted.isAutoFilled).toBe(true);
    expect(formatted.confidence.amount).toBe(90);
    expect(formatted.confidence.category).toBe(75);
  });

  it('provides safe fallbacks for OCR environment checks', () => {
    const isSupported = checkOCRSupport();
    expect(typeof isSupported).toBe('boolean');

    const version = getOCRVersion();
    expect(typeof version).toBe('string');
  });
});
