import { useMemo, useState } from 'react';
import { Check, Plus, Search, UserPlus, X } from 'lucide-react';

const DEFAULT_EMPTY_LIMIT = 15;
const DEFAULT_SEARCH_LIMIT = 30;

const getFriendLabel = (friend) =>
  typeof friend === 'string'
    ? friend
    : friend?.display_name || friend?.full_name || friend?.username || friend?.email || 'Friend';

const getFriendSub = (friend) => {
  if (!friend || typeof friend === 'string') return null;
  if (friend.username) return `@${friend.username}`;
  return null;
};

/**
 * Scalable searchable multi-select friend picker (handles 3 or 500+ friends without DOM bloat).
 */
export const FriendPicker = ({
  friends = [],
  selectedIds = [],
  onToggle,
  onClearAll,
  placeholder = 'Search friends by name or @username…',
  emptyLimit = DEFAULT_EMPTY_LIMIT,
  searchLimit = DEFAULT_SEARCH_LIMIT,
  onInviteAction,
  inviteActionLabel = 'Invite a friend',
}) => {
  const [query, setQuery] = useState('');

  const byId = useMemo(
    () => Object.fromEntries((friends || []).map((f) => [f.id, f])),
    [friends]
  );

  const normalizedQuery = query.trim().toLowerCase().replace(/^@/, '');

  const { visibleItems, totalMatches, truncatedCount } = useMemo(() => {
    const matched = !normalizedQuery
      ? friends
      : friends.filter((f) => {
          const hay = [
            f.display_name,
            f.full_name,
            f.username,
            f.email,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return hay.includes(normalizedQuery);
        });

    const limit = normalizedQuery ? searchLimit : emptyLimit;
    return {
      visibleItems: matched.slice(0, limit),
      totalMatches: matched.length,
      truncatedCount: Math.max(0, matched.length - limit),
    };
  }, [friends, normalizedQuery, emptyLimit, searchLimit]);

  return (
    <div className="space-y-2.5">
      <div className="relative">
        <Search
          size={15}
          strokeWidth={1.5}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="text"
          aria-label={placeholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="field pl-9 pr-9 py-2 text-base sm:text-sm"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="icon-btn absolute right-1 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
            aria-label="Clear friend search"
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        )}
      </div>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {selectedIds.map((uid) => {
            const f = byId[uid];
            const label = f ? getFriendLabel(f) : 'Friend';
            return (
              <button
                key={uid}
                type="button"
                onClick={() => onToggle(uid)}
                className="chip chip-active text-xs py-1 px-2.5"
                aria-label={`Remove ${label}`}
              >
                <span>{label}</span>
                <X size={12} strokeWidth={2} aria-hidden="true" />
              </button>
            );
          })}
          {onClearAll && selectedIds.length > 1 && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] px-1.5"
            >
              Clear all
            </button>
          )}
        </div>
      )}

      {friends.length === 0 ? (
        <div className="p-4 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-sunken)] text-xs text-[var(--color-text-muted)] flex items-center justify-between gap-2">
          <span>No friends available to add yet.</span>
          {onInviteAction && (
            <button type="button" onClick={onInviteAction} className="text-[var(--color-accent-ink)] hover:underline font-medium shrink-0">
              {inviteActionLabel}
            </button>
          )}
        </div>
      ) : totalMatches === 0 ? (
        <div className="p-4 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-sunken)] text-xs text-[var(--color-text-muted)] flex items-center justify-between gap-2">
          <span>No friends matching &ldquo;{query.trim()}&rdquo;.</span>
          {onInviteAction && (
            <button type="button" onClick={onInviteAction} className="text-[var(--color-accent-ink)] hover:underline font-medium shrink-0">
              {inviteActionLabel}
            </button>
          )}
        </div>
      ) : (
        <div className="border border-[var(--color-border)] rounded-[var(--radius-sm)] bg-[var(--color-surface-elevated)] overflow-hidden">
          <div className="max-h-52 overflow-y-auto divide-y divide-[var(--color-border)]">
            {visibleItems.map((friend) => {
              const checked = selectedIds.includes(friend.id);
              const label = getFriendLabel(friend);
              const sub = getFriendSub(friend);
              return (
                <button
                  key={friend.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => onToggle(friend.id)}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                    checked
                      ? 'bg-[var(--color-accent-tint)]'
                      : 'hover:bg-[var(--color-neutral-bg)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-sunken)] flex items-center justify-center overflow-hidden shrink-0 text-xs font-semibold text-[var(--color-text-primary)]">
                      {friend.avatar_url ? (
                        <img src={friend.avatar_url} alt={label} className="w-full h-full object-cover" />
                      ) : (
                        label.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">{label}</div>
                      {sub && <div className="text-xs text-[var(--color-text-muted)] truncate">{sub}</div>}
                    </div>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-[var(--radius-xs)] flex items-center justify-center border shrink-0 transition-colors ${
                      checked
                        ? 'bg-[var(--color-accent)] border-[var(--color-accent)] text-white'
                        : 'bg-[var(--color-surface)] border-[var(--color-border-strong)] text-transparent'
                    }`}
                    aria-hidden="true"
                  >
                    <Check size={12} strokeWidth={2.3} />
                  </span>
                </button>
              );
            })}
          </div>
          {truncatedCount > 0 && (
            <div className="px-3.5 py-2 bg-[var(--color-surface-sunken)] border-t border-[var(--color-border)] text-[11px] text-[var(--color-text-muted)]">
              Showing {visibleItems.length} of {totalMatches} friends — type above to narrow results
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * Scalable search + bounded suggestion chips for adding participants to an expense split.
 */
export const ParticipantSearchPicker = ({
  availableFriends = [],
  selectedNames = [],
  onAdd,
  quickLimit = 6,
  searchLimit = 12,
}) => {
  const [query, setQuery] = useState('');

  const remaining = useMemo(
    () => availableFriends.filter((name) => !selectedNames.includes(name)),
    [availableFriends, selectedNames]
  );

  if (remaining.length === 0) return null;

  const trimmed = query.trim().toLowerCase();
  const filtered = trimmed
    ? remaining.filter((name) => name.toLowerCase().includes(trimmed))
    : remaining;
  const limit = trimmed ? searchLimit : quickLimit;
  const visible = filtered.slice(0, limit);
  const hiddenCount = Math.max(0, filtered.length - limit);

  return (
    <div className="space-y-2 pt-1">
      <div className="relative">
        <UserPlus
          size={15}
          strokeWidth={1.5}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="text"
          aria-label="Search friends to add to split"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search people to add…"
          className="field pl-9 pr-9 py-2 text-base sm:text-sm"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="icon-btn absolute right-1 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
            aria-label="Clear participant search"
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <p className="text-xs text-[var(--color-text-muted)] px-1">
          No matches for &ldquo;{query.trim()}&rdquo;.
        </p>
      ) : (
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-1.5">
            {visible.map((friendName) => (
              <button
                key={friendName}
                type="button"
                onClick={() => {
                  onAdd(friendName);
                  setQuery('');
                }}
                className="chip text-xs"
              >
                <Plus size={13} strokeWidth={1.5} aria-hidden="true" />
                <span>{friendName}</span>
              </button>
            ))}
          </div>
          {hiddenCount > 0 && (
            <p className="text-[11px] text-[var(--color-text-muted)] px-0.5">
              +{hiddenCount} more — type a name above to find anyone quickly
            </p>
          )}
        </div>
      )}
    </div>
  );
};
