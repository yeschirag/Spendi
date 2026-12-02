import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useAppContext } from '../../context/AppContext';
import { X } from 'lucide-react';
import { useToast } from '../ui/toast-context';

export const FriendModal = ({ onClose }) => {
  const { addFriend } = useAppContext();
  const toast = useToast();
  const [name, setName] = useState('');

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (addFriend(name.trim())) {
      toast.success('Friend added');
      onClose();
    } else {
      toast.error('Could not add friend');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 overscroll-contain">
      <div className="absolute inset-0 bg-[#1F1B16]/45" onClick={onClose} aria-hidden="true" />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="friend-modal-title"
        initial={{ opacity: 0, scale: 0.97, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-sm panel-strong flex flex-col max-h-[90vh] overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--color-border)] shrink-0">
          <h3 id="friend-modal-title" className="section-title text-lg">Add friend</h3>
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
            <label htmlFor="friendName" className="block text-sm font-medium text-[var(--color-text-primary)]">
              Friend&apos;s name
            </label>
            <input
              type="text"
              id="friendName"
              placeholder="Aman Sharma"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field"
            />
          </div>
          <div className="flex items-center justify-end gap-2.5">
            <button type="button" className="button-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="button-primary">
              Add friend
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
