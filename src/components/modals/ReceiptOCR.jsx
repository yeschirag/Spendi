import { useRef, useState, useEffect, useCallback } from 'react';
import { Upload, Camera, Loader2, CheckCircle2, AlertCircle, X, ChevronDown } from 'lucide-react';
import { processReceiptImage, validateOCRResult, formatOCRForUI } from '../../services/ocr';
import { AnimatePresence, motion } from 'framer-motion';
import { useAppContext } from '../../context/AppContext';
import { DigitalReceiptCard } from '../expenses/DigitalReceiptCard';

const FALLBACK_CATEGORIES = [
  { slug: 'food', name: 'Food & Drinks' },
  { slug: 'transport', name: 'Transport' },
  { slug: 'shopping', name: 'Shopping' },
  { slug: 'entertainment', name: 'Entertainment' },
  { slug: 'bills', name: 'Bills & Utilities' },
  { slug: 'health', name: 'Health' },
  { slug: 'other', name: 'Other' },
];

export const ReceiptOCR = ({ onExtract, onCancel, isOpen }) => {
  const { categories } = useAppContext();
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);

  const categoryOptions = categories && categories.length > 0 ? categories : FALLBACK_CATEGORIES;

  const handleClose = useCallback(() => {
    setLoading(false);
    setProgress(0);
    setError(null);
    setPreview(null);
    setResult(null);
    onCancel?.();
  }, [onCancel]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose]);

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processImage(file);
  };

  const processImage = async (file) => {
    try {
      setLoading(true);
      setError(null);
      setProgress(0);

      const reader = new FileReader();
      reader.onload = (e) => setPreview(e.target.result);
      reader.readAsDataURL(file);

      const ocrResult = await processReceiptImage(file, (status) => {
        setProgress(status.progress || 0);
      });

      const validation = validateOCRResult(ocrResult);
      if (!validation.isUsable) {
        setError('Could not extract expense details from this image. Try a clearer photo or enter details manually.');
        setLoading(false);
        return;
      }

      const formattedResult = formatOCRForUI(ocrResult);
      setResult(formattedResult);
      setLoading(false);
    } catch (err) {
      setError(err.message || 'Failed to process image');
      setLoading(false);
    }
  };

  const handleConfirm = () => {
    if (result) {
      onExtract({
        ...result,
        merchant: result.title,
        receiptData: {
          merchant: result.title,
          currency: result.currency || 'INR',
          invoiceNumber: result.invoiceNumber || null,
          paymentMethod: result.paymentMethod || null,
          items: Array.isArray(result.items) ? result.items : [],
          breakdown: result.breakdown || null,
        },
      });
      handleClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overscroll-contain">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 bg-[var(--color-scrim)]"
            onClick={handleClose}
            aria-hidden="true"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ocr-dialog-title"
            initial={{ scale: 0.97, opacity: 0, y: 6 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.97, opacity: 0, y: 4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className={`relative z-10 panel-strong w-full ${result ? 'max-w-xl' : 'max-w-md'} max-h-[90vh] flex flex-col overflow-hidden transition-[max-width] duration-200`}
          >
            <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between shrink-0">
              <div>
                <div className="section-label">Receipt OCR</div>
                <h2 id="ocr-dialog-title" className="section-title text-lg">
                  Scan receipt
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="p-1.5 rounded-[var(--radius-xs)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)] transition-colors"
                aria-label="Close"
              >
                <X size={18} strokeWidth={1.5} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {loading && !result && (
                <div className="aspect-video rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-sunken)] flex items-center justify-center p-6">
                  <div className="text-center w-full max-w-xs space-y-3">
                    <Loader2 size={28} strokeWidth={1.5} className="text-[var(--color-accent)] animate-spin mx-auto" />
                    <p className="text-sm font-medium text-[var(--color-text-primary)]">Reading receipt…</p>
                    <div className="w-full h-1.5 bg-[var(--color-surface)] rounded-full overflow-hidden border border-[var(--color-border)]">
                      <div
                        className="bg-[var(--color-accent)] h-full transition-[width] duration-150"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <p className="data-number text-xs text-[var(--color-text-muted)]">{progress}%</p>
                  </div>
                </div>
              )}

              {(preview || result) && !loading && (
                <div className="space-y-4">
                  {preview && (
                    <div className="aspect-video rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-sunken)] overflow-hidden">
                      <img src={preview} alt="Receipt preview" className="w-full h-full object-cover" />
                    </div>
                  )}

                  {result && (
                    <div className="space-y-4 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-sunken)] p-4">
                      <div className="space-y-1.5">
                        <label htmlFor="ocr-amount" className="block text-xs font-medium text-[var(--color-text-secondary)]">
                          Amount
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            id="ocr-amount"
                            type="number"
                            value={result.amount}
                            onChange={(e) => setResult({ ...result, amount: e.target.value })}
                            className="field flex-1 data-number text-lg"
                          />
                          <div
                            className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-2 shrink-0 ${
                              result.confidence.amount > 70 ? 'tag-positive' : 'tag-warning'
                            }`}
                          >
                            {result.confidence.amount > 70 ? (
                              <CheckCircle2 size={14} strokeWidth={1.5} />
                            ) : (
                              <AlertCircle size={14} strokeWidth={1.5} />
                            )}
                            <span className="data-number">{result.confidence.amount}%</span>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="ocr-merchant" className="block text-xs font-medium text-[var(--color-text-secondary)]">
                          Merchant
                        </label>
                        <input
                          id="ocr-merchant"
                          type="text"
                          value={result.title}
                          onChange={(e) => setResult({ ...result, title: e.target.value })}
                          className="field text-sm"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label htmlFor="ocr-date" className="block text-xs font-medium text-[var(--color-text-secondary)]">
                            Date
                          </label>
                          <input
                            id="ocr-date"
                            type="date"
                            value={result.date}
                            onChange={(e) => setResult({ ...result, date: e.target.value })}
                            className="field text-sm"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label htmlFor="ocr-category" className="block text-xs font-medium text-[var(--color-text-secondary)]">
                            Category {(result.confidence?.category ?? 100) < 60 && <span className="text-[var(--color-warning)]">(verify)</span>}
                          </label>
                          <div className="relative">
                            <select
                              id="ocr-category"
                              value={result.category}
                              onChange={(e) => setResult({ ...result, category: e.target.value })}
                              className="field appearance-none pr-8 text-sm cursor-pointer"
                            >
                              {categoryOptions.map((c) => (
                                <option key={c.id || c.slug} value={c.slug}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                            <ChevronDown size={14} strokeWidth={1.5} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
                          </div>
                        </div>
                      </div>

                      <DigitalReceiptCard
                        receipt={{
                          merchant: result.title,
                          currency: result.currency || 'INR',
                          invoiceNumber: result.invoiceNumber || null,
                          paymentMethod: result.paymentMethod || null,
                          items: result.items || [],
                          breakdown: result.breakdown || null,
                        }}
                        totalAmount={parseFloat(result.amount) || 0}
                        editable
                        compact
                        onChangeReceipt={(updated) =>
                          setResult((prev) => ({
                            ...prev,
                            items: updated.items,
                            breakdown: updated.breakdown,
                          }))
                        }
                      />
                    </div>
                  )}

                  {error && !result && (
                    <div role="alert" className="p-3.5 rounded-[var(--radius-sm)] tag-negative flex items-start gap-2.5">
                      <AlertCircle size={18} strokeWidth={1.5} className="shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium">Extraction failed</p>
                        <p className="text-xs mt-0.5">{error}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {!loading && !preview && (
                <div className="space-y-4">
                  <p className="section-copy text-sm">
                    Take a photo or upload a receipt image. Spendi extracts the merchant, date, and total automatically.
                  </p>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="panel-soft p-5 flex flex-col items-center justify-center gap-2 hover:bg-[var(--color-surface-sunken-hover)] transition-colors"
                    >
                      <Camera size={22} strokeWidth={1.5} className="text-[var(--color-text-secondary)]" />
                      <span className="text-sm font-medium text-[var(--color-text-primary)]">Take photo</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="panel-soft p-5 flex flex-col items-center justify-center gap-2 hover:bg-[var(--color-surface-sunken-hover)] transition-colors"
                    >
                      <Upload size={22} strokeWidth={1.5} className="text-[var(--color-text-secondary)]" />
                      <span className="text-sm font-medium text-[var(--color-text-primary)]">Upload file</span>
                    </button>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </div>
              )}

              <div className="flex gap-2.5 pt-1">
                <button type="button" onClick={handleClose} className="button-secondary flex-1">
                  Cancel
                </button>
                {result && (
                  <button type="button" onClick={handleConfirm} className="button-primary flex-1">
                    Use details
                  </button>
                )}
                {preview && !result && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreview(null);
                      fileInputRef.current?.click();
                    }}
                    className="button-primary flex-1"
                  >
                    Try another
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
