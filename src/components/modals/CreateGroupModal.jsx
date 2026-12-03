import { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { X, Users, Check } from 'lucide-react';
import { createGroup } from '../../services/db';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../ui/toast-context';
import { useFriends } from '../../context/FriendContext';
import { useAppContext } from '../../context/AppContext';
import { useModalFocus } from '../../hooks/useModalFocus';

export const CreateGroupModal = ({ onClose, onSuccess }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFriendIds, setSelectedFriendIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();
  const { friends = [] } = useFriends() || {};
  const { refreshData } = useAppContext() || {};
  const dialogRef = useRef(null);

  useModalFocus(true, dialogRef, onClose);

  const toggleMember = (uid) => {
    setSelectedFriendIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsSubmitting(true);
    try {
      const group = await createGroup(name.trim(), description.trim(), selectedFriendIds);
      await refreshData?.();
      if (onSuccess) onSuccess(group);
      onClose();
      navigate(`/group/${group.id}`);
      toast.success('Group created');
    } catch {
      toast.error('Failed to create group');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 overscroll-contain">
      <div className="absolute inset-0 bg-[var(--color-scrim)]" onClick={onClose} aria-hidden="true" />
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-group-title"
        initial={{ opacity: 0, scale: 0.97, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-md panel-strong flex flex-col max-h-[90vh] overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--color-border)] shrink-0">
          <div className="flex items-center gap-2.5">
            <Users size={18} strokeWidth={1.5} className="text-[var(--color-accent-ink)]" aria-hidden="true" />
            <h3 id="create-group-title" className="section-title text-lg">New group</h3>
          </div>
          <button
            type="button"
            className="icon-btn text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)]"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-5 overflow-y-auto">
          <div className="space-y-1.5">
            <label htmlFor="new-group-name" className="block text-sm font-medium text-[var(--color-text-primary)]">
              Group name
            </label>
            <input
              id="new-group-name"
              type="text"
              name="groupName"
              autoComplete="off"
              placeholder="Goa trip, Flat 4B…"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="new-group-desc" className="block text-sm font-medium text-[var(--color-text-primary)]">
              Description <span className="text-[var(--color-text-muted)] font-normal">(optional)</span>
            </label>
            <textarea
              id="new-group-desc"
              name="groupDescription"
              placeholder="What is this group for?…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="field min-h-[84px] resize-none"
            />
          </div>

          {friends.length > 0 && (
            <div className="space-y-2">
              <span className="block text-sm font-medium text-[var(--color-text-primary)]">
                Add friends <span className="text-[var(--color-text-muted)] font-normal">(optional)</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {friends.map((f) => {
                  const label = f.display_name || f.full_name || f.username || 'Friend';
                  const active = selectedFriendIds.includes(f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => toggleMember(f.id)}
                      aria-pressed={active}
                      className={`chip ${active ? 'chip-active' : ''}`}
                    >
                      {active && <Check size={12} strokeWidth={2.2} aria-hidden="true" />}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button type="button" className="button-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} className="button-primary disabled:opacity-50">
              {isSubmitting ? 'Creating…' : 'Create group'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
