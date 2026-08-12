import { useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { Plus, Users, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CreateGroupModal } from '../components/modals/CreateGroupModal';
import { EmptyState } from '../components/shared/EmptyState';

export const GroupsPage = () => {
  const { groups } = useAppContext();
  const navigate = useNavigate();
  const [showCreateModal, setShowCreateModal] = useState(false);

  return (
    <div className="flex-1 p-6 md:p-16 flex flex-col max-w-7xl mx-auto w-full bg-transparent min-h-screen animate-fade-in pb-32 md:pb-16">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-12 gap-6">
        <div className="hidden md:block">
          <div className="section-kicker">Groups</div>
          <h1 className="section-title text-5xl md:text-7xl mb-4 text-[var(--color-text-primary)]">
            Groups & Trips.
          </h1>
          <p className="section-copy text-lg md:text-xl">
            Shared experiences, split perfectly.
          </p>
        </div>
        <button 
          onClick={() => setShowCreateModal(true)}
          className="w-full md:w-auto flex items-center justify-center gap-3 button-primary px-6 py-3 font-semibold text-sm"
        >
          <Plus size={20} />
          <span>New Group</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {groups.map(group => (
          <div 
            key={group.id} 
            onClick={() => navigate(`/group/${group.id}`)}
            className="group relative overflow-hidden panel p-8 hover:-translate-y-[1px] transition-all cursor-pointer"
          >
            <div className="w-16 h-16 rounded-full panel-soft flex items-center justify-center mb-6 text-[var(--color-text-secondary)] group-hover:text-[var(--color-text-primary)] group-hover:scale-110 transition-all">
              <Users size={28} />
            </div>
            
            <h3 className="section-title text-2xl text-[var(--color-text-primary)] mb-2">{group.name}</h3>
            {group.description && (
              <p className="section-copy text-sm line-clamp-2">{group.description}</p>
            )}
            
            <div className="mt-8 flex items-center justify-between border-t border-[var(--color-border)] pt-6">
              <div className="flex items-center gap-2 text-[var(--color-text-muted)] text-sm font-medium">
                <Users size={16} />
                <span>{group.group_members?.length || 1} members</span>
              </div>
              <ArrowRight size={20} className="text-[var(--color-text-muted)] group-hover:text-[var(--color-text-primary)] group-hover:-rotate-45 transition-all" />
            </div>
          </div>
        ))}

        {groups.length === 0 && (
          <div className="col-span-full">
            <EmptyState
              icon={Users}
              headline="Create Your First Group"
              message="Organize shared expenses for trips, apartments, events, and more. Create a group and invite friends to start splitting."
              primaryCTA="New Group"
              primaryAction={() => setShowCreateModal(true)}
              secondaryCTA="Back to Home"
              secondaryAction={() => navigate('/dashboard')}
            />
          </div>
        )}
      </div>

      {showCreateModal && <CreateGroupModal onClose={() => setShowCreateModal(false)} />}
    </div>
  );
};
