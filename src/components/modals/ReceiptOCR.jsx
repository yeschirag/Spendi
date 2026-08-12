import React, { useRef, useState } from 'react';
import { Upload, Camera, Loader, CheckCircle, AlertCircle, X } from 'lucide-react';
import { processReceiptImage, validateOCRResult, formatOCRForUI } from '../../services/ocr';
import { motion, AnimatePresence } from 'framer-motion';

export const ReceiptOCR = ({ onExtract, onCancel, isOpen }) => {
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);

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

      // Show preview
      const reader = new FileReader();
      reader.onload = (e) => {
        setPreview(e.target.result);
      };
      reader.readAsDataURL(file);

      // Process with OCR
      const ocrResult = await processReceiptImage(file, (status) => {
        setProgress(status.progress || 0);
      });

      // Validate result
      const validation = validateOCRResult(ocrResult);
      
      if (!validation.isUsable) {
        setError('Could not extract expense information from image. Please try another image or enter manually.');
        setLoading(false);
        return;
      }

      // Format for UI
      const formattedResult = formatOCRForUI(ocrResult);
      setResult(formattedResult);
    } catch (err) {
      setError(err.message || 'Failed to process image');
      setLoading(false);
    }
  };

  const handleConfirm = () => {
    if (result) {
      onExtract(result);
      handleClose();
    }
  };

  const handleClose = () => {
    setLoading(false);
    setProgress(0);
    setError(null);
    setPreview(null);
    setResult(null);
    onCancel?.();
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Overlay */}
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40" onClick={handleClose} />

      {/* Modal */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          className="bg-brand-graphite/95 border border-border rounded-3xl max-w-md w-full shadow-2xl"
        >
          <div className="p-6 md:p-8">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl md:text-3xl text-white font-normal" style={{ fontFamily: "var(--font-display)" }}>
                Extract from Receipt
              </h2>
              <button
                onClick={handleClose}
                className="p-2 hover:bg-white/10 rounded-full transition-colors"
              >
                <X size={20} className="text-white/50" />
              </button>
            </div>

            {/* Loading State */}
            {loading && !result && (
              <div className="space-y-6">
                <div className="aspect-video bg-white/5 border border-white/10 rounded-2xl flex items-center justify-center">
                  <div className="text-center">
                    <Loader size={40} className="text-white/30 animate-spin mx-auto mb-4" />
                    <p className="text-white/60 text-sm">Processing image...</p>
                    <div className="mt-4 w-full bg-white/10 rounded-full h-2">
                      <div 
                        className="bg-brand-porcelain h-full rounded-full transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <p className="text-white/40 text-xs mt-2">{progress}%</p>
                  </div>
                </div>
              </div>
            )}

            {/* Preview + Results */}
            {(preview || result) && !loading && (
              <div className="space-y-6">
                {preview && (
                  <div className="aspect-video bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
                    <img src={preview} alt="Receipt preview" className="w-full h-full object-cover" />
                  </div>
                )}

                {result && (
                  <div className="space-y-4 bg-white/5 border border-white/10 rounded-2xl p-4">
                    {/* Extracted Amount */}
                    <div>
                      <p className="text-xs text-white/40 uppercase tracking-widest mb-1" style={{ fontFamily: "var(--font-body)" }}>
                        Amount
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={result.amount}
                          onChange={(e) => setResult({ ...result, amount: e.target.value })}
                          className="flex-1 bg-brand-black/30 border border-border rounded-lg px-3 py-2 text-white text-lg font-mono focus:outline-none focus:border-brand-porcelain"
                        />
                        <div className={`flex items-center gap-1 text-xs px-3 py-2 rounded-lg ${
                          result.confidence.amount > 70 ? 'bg-green-500/20 text-green-300' : 'bg-yellow-500/20 text-yellow-300'
                        }`}>
                          {result.confidence.amount > 70 ? <CheckCircle size={14} /> : <AlertCircle size={14} />}
                          {result.confidence.amount}%
                        </div>
                      </div>
                    </div>

                    {/* Extracted Title */}
                    <div>
                      <p className="text-xs text-white/40 uppercase tracking-widest mb-1" style={{ fontFamily: "var(--font-body)" }}>
                        Merchant
                      </p>
                      <input
                        type="text"
                        value={result.title}
                        onChange={(e) => setResult({ ...result, title: e.target.value })}
                        className="w-full bg-brand-black/30 border border-border rounded-lg px-3 py-2 text-white focus:outline-none focus:border-brand-porcelain"
                      />
                    </div>

                    {/* Extracted Date */}
                    <div>
                      <p className="text-xs text-white/40 uppercase tracking-widest mb-1" style={{ fontFamily: "var(--font-body)" }}>
                        Date
                      </p>
                      <input
                        type="date"
                        value={result.date}
                        onChange={(e) => setResult({ ...result, date: e.target.value })}
                        className="w-full bg-brand-black/30 border border-border rounded-lg px-3 py-2 text-white focus:outline-none focus:border-brand-porcelain cursor-pointer"
                        style={{ colorScheme: 'dark' }}
                      />
                    </div>

                    {/* Category */}
                    <div>
                      <p className="text-xs text-white/40 uppercase tracking-widest mb-1" style={{ fontFamily: "var(--font-body)" }}>
                        Category {result.confidence.category < 60 && <span className="text-yellow-400">(Low confidence)</span>}
                      </p>
                      <select
                        value={result.category}
                        onChange={(e) => setResult({ ...result, category: e.target.value })}
                        className="w-full bg-brand-black/30 border border-border rounded-lg px-3 py-2 text-white focus:outline-none focus:border-brand-porcelain cursor-pointer"
                      >
                        <option value="food">Food & Drinks</option>
                        <option value="transport">Transport</option>
                        <option value="shopping">Shopping</option>
                        <option value="entertainment">Entertainment</option>
                        <option value="bills">Bills & Utilities</option>
                        <option value="health">Health</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                  </div>
                )}

                {error && !result && (
                  <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-2xl flex items-start gap-3">
                    <AlertCircle size={20} className="text-red-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-red-300 font-medium text-sm">Extraction Failed</p>
                      <p className="text-red-200/70 text-xs mt-1">{error}</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Initial State - Upload Options */}
            {!loading && !preview && (
              <div className="space-y-4">
                <p className="text-white/60 text-sm text-center mb-6" style={{ fontFamily: "var(--font-body)" }}>
                  Take a photo or upload an image of your receipt. We'll extract the details automatically.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex flex-col items-center justify-center gap-2 p-6 bg-white/5 hover:bg-white/10 border border-border rounded-2xl transition-colors"
                  >
                    <Camera size={24} className="text-brand-porcelain" />
                    <span className="text-xs font-medium text-white uppercase tracking-wider">Take Photo</span>
                  </button>

                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex flex-col items-center justify-center gap-2 p-6 bg-white/5 hover:bg-white/10 border border-border rounded-2xl transition-colors"
                  >
                    <Upload size={24} className="text-brand-porcelain" />
                    <span className="text-xs font-medium text-white uppercase tracking-wider">Upload</span>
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

            {/* Action Buttons */}
            <div className="flex gap-3 mt-8">
              <button
                onClick={handleClose}
                className="flex-1 px-4 py-3 border border-white/20 text-white hover:bg-white/5 rounded-lg font-medium transition-colors text-sm uppercase tracking-wider"
              >
                Cancel
              </button>
              {result && (
                <button
                  onClick={handleConfirm}
                  className="flex-1 px-4 py-3 bg-brand-porcelain text-brand-black hover:bg-white rounded-lg font-medium transition-colors text-sm uppercase tracking-wider"
                >
                  Use This Data
                </button>
              )}
              {preview && !result && (
                <button
                  onClick={() => {
                    setPreview(null);
                    fileInputRef.current?.click();
                  }}
                  className="flex-1 px-4 py-3 bg-brand-porcelain text-brand-black hover:bg-white rounded-lg font-medium transition-colors text-sm uppercase tracking-wider"
                >
                  Try Another
                </button>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </>
  );
};
