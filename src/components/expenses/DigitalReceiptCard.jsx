import { useMemo } from 'react';
import { ReceiptText, Plus, Trash2, Users, Check, FileText, CreditCard } from 'lucide-react';
import { formatCurrencyAmount } from '../../utils/format';
import { computeItemizedParticipantSplits } from '../../utils/splits';

const emptyBreakdown = {
  subtotal: null,
  taxes: [],
  fees: [],
  discount: 0,
  roundOff: 0,
  taxesTotal: 0,
  feesTotal: 0,
};

/**
 * Digitalized receipt viewer, editor, and per-item bill splitter.
 * Renders extracted bill items, taxes, fees, discounts, and invoice metadata
 * cleanly in both dark and light mode across desktop and mobile.
 */
export const DigitalReceiptCard = ({
  receipt,
  totalAmount,
  editable = false,
  onChangeReceipt,
  participants = [],
  itemAssignees = {},
  onToggleAssignee,
  onApplyItemSplit,
  compact = false,
  showSplitter = false,
}) => {
  const currency = receipt?.currency || 'INR';
  const items = useMemo(() => (Array.isArray(receipt?.items) ? receipt.items : []), [receipt]);
  const breakdown = useMemo(() => receipt?.breakdown || emptyBreakdown, [receipt]);

  const itemsTotal = useMemo(
    () => Number(items.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0).toFixed(2)),
    [items]
  );

  const effectiveTotal = useMemo(() => {
    const parsed = Number(totalAmount);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    const base = breakdown.subtotal ?? itemsTotal;
    const taxes = Number(breakdown.taxesTotal || 0);
    const fees = Number(breakdown.feesTotal || 0);
    const discount = Number(breakdown.discount || 0);
    const roundOff = Number(breakdown.roundOff || 0);
    return Number(Math.max(0, base + taxes + fees - discount + roundOff).toFixed(2));
  }, [totalAmount, breakdown, itemsTotal]);

  const itemizedPreview = useMemo(() => {
    if (!showSplitter || participants.length < 2 || items.length === 0) return null;
    return computeItemizedParticipantSplits({
      items,
      itemAssignees,
      splitWith: participants,
      totalAmount: effectiveTotal,
    });
  }, [showSplitter, participants, items, itemAssignees, effectiveTotal]);

  const updateItemsList = (nextItems) => {
    if (!onChangeReceipt) return;
    const nextSubtotal = Number(nextItems.reduce((s, it) => s + (Number(it.totalPrice) || 0), 0).toFixed(2));
    onChangeReceipt({
      ...receipt,
      items: nextItems,
      breakdown: {
        ...breakdown,
        subtotal: nextItems.length > 0 ? nextSubtotal : null,
      },
    });
  };

  const handleItemFieldChange = (index, field, value) => {
    const next = items.map((item, idx) => {
      if (idx !== index) return item;
      if (field === 'name') return { ...item, name: value };
      if (field === 'qty') {
        const q = Math.max(0.01, parseFloat(value) || 0);
        const unit = Number(item.unitPrice) || Number(item.totalPrice) || 0;
        return {
          ...item,
          qty: q,
          totalPrice: Number((q * unit).toFixed(2)),
        };
      }
      if (field === 'totalPrice') {
        const tot = Math.max(0, parseFloat(value) || 0);
        const q = Number(item.qty) || 1;
        return {
          ...item,
          totalPrice: tot,
          unitPrice: q > 0 ? Number((tot / q).toFixed(2)) : tot,
        };
      }
      return item;
    });
    updateItemsList(next);
  };

  const handleAddItem = () => {
    const nextIdx = items.length + 1;
    updateItemsList([
      ...items,
      {
        id: `item-${Date.now()}-${nextIdx}`,
        name: '',
        qty: 1,
        unitPrice: 0,
        totalPrice: 0,
      },
    ]);
  };

  const handleRemoveItem = (index) => {
    updateItemsList(items.filter((_, idx) => idx !== index));
  };

  const hasBreakdownDetails =
    (breakdown.taxes && breakdown.taxes.length > 0)
    || (breakdown.fees && breakdown.fees.length > 0)
    || Number(breakdown.discount || 0) > 0
    || Math.abs(Number(breakdown.roundOff || 0)) > 0.005;

  return (
    <div
      data-testid="digital-receipt-card"
      className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-sunken)] overflow-hidden"
    >
      {/* Receipt top ticket bar */}
      <div className="px-4 py-3 border-b border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ReceiptText size={16} strokeWidth={1.6} className="text-[var(--color-accent-ink)] shrink-0" />
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-primary)]">
            Digitalized Bill
          </span>
          <span className="tag-neutral px-2 py-0.5 text-[11px] font-mono">
            {items.length} {items.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[var(--color-text-muted)]">
          {receipt?.invoiceNumber && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--color-surface-sunken)] border border-[var(--color-border)]">
              <FileText size={11} />
              #{receipt.invoiceNumber}
            </span>
          )}
          {receipt?.paymentMethod && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--color-surface-sunken)] border border-[var(--color-border)]">
              <CreditCard size={11} />
              {receipt.paymentMethod}
            </span>
          )}
          <span className="px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--color-surface-sunken)] border border-[var(--color-border)]">
            {currency}
          </span>
        </div>
      </div>

      {/* Itemized table */}
      <div className={compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3'}>
        {items.length === 0 ? (
          <div className="py-4 text-center space-y-2">
            <p className="text-xs text-[var(--color-text-muted)]">
              No individual line items extracted from this receipt.
            </p>
            {editable && (
              <button
                type="button"
                onClick={handleAddItem}
                className="button-secondary text-xs px-3 py-1.5 inline-flex"
              >
                <Plus size={13} strokeWidth={1.7} />
                Add line item
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[var(--color-border)] rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden">
            {!compact && (
              <div className="grid grid-cols-[1fr_auto_auto] sm:grid-cols-[1fr_56px_84px_auto] gap-2 px-3 py-2 text-[11px] font-medium text-[var(--color-text-muted)] uppercase tracking-wide bg-[var(--color-surface-elevated)]">
                <span>Item</span>
                <span className="text-right">Qty</span>
                <span className="text-right">Amount</span>
                {editable && <span className="w-7" />}
              </div>
            )}

            {items.map((item, idx) => {
              const itemId = item.id || `item-${idx + 1}`;
              const assignedPeople = Array.isArray(itemAssignees[itemId]) ? itemAssignees[itemId] : [];
              const displayAssignees = assignedPeople.length > 0 ? assignedPeople : participants;

              return (
                <div key={itemId} className="px-3 py-2.5 space-y-2">
                  {editable ? (
                    <div className="grid grid-cols-[1fr_58px_86px_28px] gap-2 items-center">
                      <input
                        aria-label={`Item ${idx + 1} name`}
                        type="text"
                        value={item.name}
                        onChange={(e) => handleItemFieldChange(idx, 'name', e.target.value)}
                        placeholder="Item description…"
                        className="field py-1.5 px-2.5 text-base sm:text-xs min-w-0"
                      />
                      <input
                        aria-label={`Item ${idx + 1} quantity`}
                        type="number"
                        step="any"
                        min="0.01"
                        value={item.qty ?? 1}
                        onChange={(e) => handleItemFieldChange(idx, 'qty', e.target.value)}
                        className="field py-1.5 px-2 text-base sm:text-xs text-right data-number min-w-0"
                      />
                      <input
                        aria-label={`Item ${idx + 1} price`}
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.totalPrice ?? 0}
                        onChange={(e) => handleItemFieldChange(idx, 'totalPrice', e.target.value)}
                        className="field py-1.5 px-2 text-base sm:text-xs text-right data-number min-w-0"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        aria-label={`Remove ${item.name || `item ${idx + 1}`}`}
                        className="p-1.5 rounded-[var(--radius-xs)] text-[var(--color-text-muted)] hover:text-[var(--color-negative)] hover:bg-[var(--color-negative-muted)] transition-colors flex items-center justify-center"
                      >
                        <Trash2 size={13} strokeWidth={1.6} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-[var(--color-text-primary)] break-words">
                          {item.name}
                        </div>
                        <div className="text-xs font-mono text-[var(--color-text-muted)] mt-0.5">
                          Qty {item.qty ?? 1}
                          {Number(item.unitPrice) > 0 && Number(item.qty) !== 1
                            ? ` × ${formatCurrencyAmount(item.unitPrice, currency)}`
                            : ''}
                        </div>
                      </div>
                      <span className="data-number text-sm text-[var(--color-text-primary)] shrink-0">
                        {formatCurrencyAmount(item.totalPrice, currency)}
                      </span>
                    </div>
                  )}

                  {/* Interactive per-item splitter */}
                  {showSplitter && participants.length > 1 && onToggleAssignee && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[11px] text-[var(--color-text-muted)] mr-1 inline-flex items-center gap-1">
                        <Users size={11} />
                        Split:
                      </span>
                      {participants.map((person) => {
                        const checked = displayAssignees.includes(person);
                        const isExplicit = assignedPeople.length > 0;
                        return (
                          <button
                            key={person}
                            type="button"
                            onClick={() => onToggleAssignee(itemId, person)}
                            aria-pressed={checked}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                              checked
                                ? isExplicit
                                  ? 'bg-[var(--color-accent)] border-[var(--color-accent)] text-white'
                                  : 'bg-[var(--color-surface-elevated)] border-[var(--color-border-strong)] text-[var(--color-text-primary)]'
                                : 'bg-transparent border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[var(--color-border-strong)]'
                            }`}
                          >
                            {checked && <Check size={10} strokeWidth={2.5} />}
                            <span className="truncate max-w-[90px]">{person}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {editable && items.length > 0 && (
          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={handleAddItem}
              className="button-quiet text-xs px-2 py-1"
            >
              <Plus size={13} strokeWidth={1.7} />
              Add item
            </button>
            <span className="text-xs font-mono text-[var(--color-text-muted)]">
              Items subtotal: {formatCurrencyAmount(itemsTotal, currency)}
            </span>
          </div>
        )}

        {/* Taxes, Fees, Discounts & Total Ledger */}
        <div className="rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 space-y-1.5 text-xs font-mono">
          {breakdown.subtotal !== null && breakdown.subtotal !== undefined && (hasBreakdownDetails || items.length > 0) && (
            <div className="flex items-center justify-between text-[var(--color-text-secondary)]">
              <span>Subtotal</span>
              <span>{formatCurrencyAmount(breakdown.subtotal, currency)}</span>
            </div>
          )}

          {(breakdown.taxes || []).map((tax, tIdx) => (
            <div key={`${tax.label}-${tIdx}`} className="flex items-center justify-between text-[var(--color-text-secondary)]">
              <span>{tax.label || 'Tax'}</span>
              <span>+{formatCurrencyAmount(tax.amount, currency)}</span>
            </div>
          ))}

          {(breakdown.fees || []).map((fee, fIdx) => (
            <div key={`${fee.label}-${fIdx}`} className="flex items-center justify-between text-[var(--color-text-secondary)]">
              <span>{fee.label || 'Fee'}</span>
              <span>+{formatCurrencyAmount(fee.amount, currency)}</span>
            </div>
          ))}

          {Number(breakdown.discount || 0) > 0 && (
            <div className="flex items-center justify-between text-[var(--color-positive)]">
              <span>Discount</span>
              <span>-{formatCurrencyAmount(breakdown.discount, currency)}</span>
            </div>
          )}

          {Math.abs(Number(breakdown.roundOff || 0)) > 0.005 && (
            <div className="flex items-center justify-between text-[var(--color-text-muted)]">
              <span>Round off</span>
              <span>{formatCurrencyAmount(breakdown.roundOff, currency)}</span>
            </div>
          )}

          <div className="pt-1.5 border-t border-dashed border-[var(--color-border-strong)] flex items-center justify-between text-sm font-semibold text-[var(--color-text-primary)]">
            <span>Receipt total</span>
            <span>{formatCurrencyAmount(effectiveTotal, currency)}</span>
          </div>
        </div>

        {/* Itemized participant split preview & apply bar */}
        {itemizedPreview && (
          <div className="rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--color-text-primary)]">
                Itemized split preview (taxes & fees prorated)
              </span>
              {onApplyItemSplit && (
                <button
                  type="button"
                  onClick={() => onApplyItemSplit(itemizedPreview.shares)}
                  className="button-primary text-xs px-3 py-1.5"
                >
                  Apply to exact split
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {participants.map((person) => (
                <div
                  key={person}
                  className="px-2.5 py-1 rounded-[var(--radius-xs)] bg-[var(--color-surface-sunken)] border border-[var(--color-border)] text-xs flex items-center gap-2"
                >
                  <span className="text-[var(--color-text-secondary)]">{person}</span>
                  <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                    {formatCurrencyAmount(itemizedPreview.shares[person] || 0, currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
