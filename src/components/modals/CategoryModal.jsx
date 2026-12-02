import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { X, Tag, Coffee, Car, ShoppingBag, Film, Zap, Home, Heart, GraduationCap, Plane, CreditCard, MoreHorizontal } from 'lucide-react';

const availableIcons = {
  Tag, Coffee, Car, ShoppingBag, Film, Zap, Home, Heart, GraduationCap, Plane, CreditCard, MoreHorizontal,
};

const availableColors = [
  '#C23E17', '#15803D', '#0369A1', '#9A5B00', '#7C3AED', '#5E554A', '#1F1B16',
];

export const CategoryModal = ({ onClose, onSubmit }) => {
  const [name, setName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('Tag');
  const [selectedColor, setSelectedColor] = useState('#C23E17');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsSubmitting(true);
    try {
      await onSubmit({ name: name.trim(), icon: selectedIcon, color: selectedColor });
      onClose();
    } catch (err) {
      console.error(err);
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 overscroll-contain">
      <div className="absolute inset-0 bg-[#1F1B16]/45" onClick={onClose} aria-hidden="true" />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-category-title"
        initial={{ opacity: 0, scale: 0.97, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-md panel-strong flex flex-col max-h-[90vh] overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--color-border)] shrink-0">
          <h3 id="new-category-title" className="section-title text-lg">New category</h3>
          <button
            type="button"
            className="p-1.5 rounded-[var(--radius-xs)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)] transition-colors"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-5 overflow-y-auto">
          <div className="space-y-1.5">
            <label htmlFor="cat-name" className="block text-sm font-medium text-[var(--color-text-primary)]">
              Category name
            </label>
            <input
              id="cat-name"
              type="text"
              placeholder="Groceries, coffee, rent"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-[var(--color-text-primary)]">Icon</span>
            <div className="grid grid-cols-6 gap-2">
              {Object.keys(availableIcons).map((iconName) => {
                const IconComponent = availableIcons[iconName];
                const selected = selectedIcon === iconName;
                return (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() => setSelectedIcon(iconName)}
                    aria-label={iconName}
                    aria-pressed={selected}
                    className={`h-10 rounded-[var(--radius-sm)] border flex items-center justify-center transition-colors ${
                      selected
                        ? 'bg-[var(--color-text-primary)] border-[var(--color-text-primary)] text-[var(--color-surface)]'
                        : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-sunken)]'
                    }`}
                  >
                    <IconComponent size={16} strokeWidth={1.5} />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-[var(--color-text-primary)]">Color marker</span>
            <div className="flex flex-wrap gap-2.5">
              {availableColors.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setSelectedColor(color)}
                  aria-label={`Color ${color}`}
                  aria-pressed={selectedColor === color}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    selectedColor === color ? 'ring-2 ring-offset-2 ring-[var(--color-accent)] scale-105' : ''
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button type="button" className="button-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} className="button-primary disabled:opacity-50">
              {isSubmitting ? 'Creating…' : 'Create'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
