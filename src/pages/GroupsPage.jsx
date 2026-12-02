import { useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { Plus, Users, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CreateGroupModal } from '../components/modals/CreateGroupModal';
import { EmptyState } from '../components/shared/EmptyState';

export const GroupsPage = () => {
  const { groups = [] } = useAppContext();
  const navigate = useNavigate();
  const [showCreateModal, setShowCreateModal] = useState(false);

  return (
    <div className="min-h-full bg-[var(--color-bg)] text-[var(--color-text-primary)]">
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="section-label">Shared ledgers</div>
            <h1 className="section-title text-2xl sm:text-3xl mt-0.5">Groups &amp; trips</h1>
            <p className="section-copy text-sm mt-1">Organize bills for households, weekend trips, and regular outings.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="button-primary self-start sm:self-auto"
          >
            <Plus size={16} strokeWidth={1.75} />
            <span>New group</span>
          </button>
        </div>

        {groups.length === 0 ? (
          <EmptyState
            icon={Users}
            headline="Create your first group"
            message="Organize shared expenses for trips, flatmates, or events, then invite members with one link."
            primaryCTA="New group"
            primaryAction={() => setShowCreateModal(true)}
            secondaryCTA="Back to dashboard"
            secondaryAction={() => navigate('/dashboard')}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {groups.map((group) => {
              const memberCount = group.group_members?.length || 1;
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => navigate(`/group/${group.id}`)}
                  className="card-interactive p-5 text-left flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="w-10 h-10 rounded-[var(--radius-sm)] bg-[var(--color-surface-sunken)] flex items-center justify-center text-[var(--color-text-muted)]">
                      <Users size={18} strokeWidth={1.5} />
                    </div>
                    <div>
                      <h2 className="section-title text-lg truncate">{group.name}</h2>
                      <p className="section-copy text-sm mt-1 line-clamp-2">
                        {group.description || 'Shared expense ledger'}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                    <span>
                      {memberCount} {memberCount === 1 ? 'member' : 'members'}
                    </span>
                    <ArrowRight size={15} strokeWidth={1.5} />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {showCreateModal && <CreateGroupModal onClose={() => setShowCreateModal(false)} />}
    </div>
  );
};
