import { useState, useEffect, useMemo, useRef } from 'react';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useFriends } from '../context/FriendContext';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Plus,
  RotateCcw,
  Camera,
  ChevronDown,
  UploadCloud,
  X,
  Loader2,
} from 'lucide-react';
import { ReceiptOCR } from '../components/modals/ReceiptOCR';
import { DigitalReceiptCard } from '../components/expenses/DigitalReceiptCard';
import { CategoryIcon } from '../utils/icons';
import { CategoryModal } from '../components/modals/CategoryModal';
import { ParticipantSearchPicker } from '../components/ui/FriendPicker';
import { addCustomCategory } from '../services/db';
import { processReceiptImage, validateOCRResult, formatOCRForUI } from '../services/ocr';
import { computeFinalSplits, getSplitTotal } from '../utils/splits';
import { formatCurrencyAmount, formatINR } from '../utils/format';
import { useToast } from '../components/ui/toast-context';

const PRIMARY_CATEGORY_ORDER = ['food', 'transport', 'shopping', 'entertainment', 'bills', 'other'];

const FALLBACK_CATEGORIES = [
  { slug: 'food', name: 'Food & Drinks' },
  { slug: 'transport', name: 'Transport' },
  { slug: 'shopping', name: 'Shopping' },
  { slug: 'entertainment', name: 'Entertainment' },
  { slug: 'bills', name: 'Bills & Utilities' },
  { slug: 'other', name: 'Other' },
];

const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

const sanitizeAmount = (raw) => {
  let value = String(raw).replace(/[^0-9.]/g, '');
  const firstDot = value.indexOf('.');
  if (firstDot !== -1) value = value.slice(0, firstDot + 1) + value.slice(firstDot + 1).replace(/\./g, '');
  const [intPart, decPart] = value.split('.');
  if (decPart && decPart.length > 2) value = `${intPart}.${decPart.slice(0, 2)}`;
  return value;
};

export const AddExpensePage = () => {
  const { friends = [], groups = [], categories = [], addExpense, refreshData, user } = useAppContext();
  const { profile } = useAuth() || {};
  const { friends: friendRecords = [] } = useFriends() || {};
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const location = useLocation();

  const initialGroupId = searchParams.get('group') || '';
  const initialFriendParam = searchParams.get('friend') || '';
  const initialReceipt = location.state?.receiptData || null;
  const prefillTitle = searchParams.get('title') || initialReceipt?.merchant || '';
  const prefillAmount = searchParams.get('amount') || '';
  const prefillDate = searchParams.get('date') || '';
  const prefillCategory = searchParams.get('category') || '';

  const prefillFriendName = useMemo(() => {
    if (!initialFriendParam) return '';
    const byObj = (friendRecords || []).find(
      (f) => f.id === initialFriendParam || f.display_name === initialFriendParam || f.full_name === initialFriendParam
    );
    if (byObj) return byObj.display_name || byObj.full_name || byObj.email || '';
    if ((friends || []).includes(initialFriendParam)) return initialFriendParam;
    return '';
  }, [initialFriendParam, friendRecords, friends]);

  const [selectedGroupId, setSelectedGroupId] = useState(initialGroupId);
  const [title, setTitle] = useState(prefillTitle);
  const [amount, setAmount] = useState(prefillAmount);
  const [currency, setCurrency] = useState(initialReceipt?.currency || profile?.currency || 'INR');
  const [date, setDate] = useState(prefillDate || new Date().toISOString().split('T')[0]);
  const [category, setCategory] = useState(prefillCategory || 'food');
  const [notes, setNotes] = useState('');
  const [splitWith, setSplitWith] = useState(() =>
    prefillFriendName && prefillFriendName !== 'You' ? ['You', prefillFriendName] : ['You']
  );
  const [paidBy, setPaidBy] = useState('You');
  const [isMultiPayer, setIsMultiPayer] = useState(false);
  const [paidByMap, setPaidByMap] = useState({});
  const [extraPayers, setExtraPayers] = useState([]);
  const [splitType, setSplitType] = useState('equal');
  const [splitsData, setSplitsData] = useState({});
  const [receiptData, setReceiptData] = useState(initialReceipt);
  const [itemAssignees, setItemAssignees] = useState({});
  const [isOcrOpen, setIsOcrOpen] = useState(false);
  const [isCatOpen, setIsCatOpen] = useState(false);
  const [receiptFileName, setReceiptFileName] = useState('');
  const [scanningFile, setScanningFile] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const lastAutoRef = useRef({});
  const fileDropRef = useRef(null);

  const selectedGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId),
    [groups, selectedGroupId]
  );

  const availableFriends = useMemo(() => {
    if (selectedGroup) {
      return (selectedGroup.group_members || [])
        .filter((m) => m.user_id !== user?.id)
        .map((m) => m.profiles?.display_name || m.profiles?.full_name || m.profiles?.email || 'Member');
    }
    return friends || [];
  }, [selectedGroup, friends, user?.id]);

  const payerPool = useMemo(
    () => Array.from(new Set(['You', ...splitWith, ...availableFriends])),
    [splitWith, availableFriends]
  );

  const activeMultiPayerPool = useMemo(
    () =>
      Array.from(
        new Set([
          'You',
          ...splitWith,
          ...extraPayers,
          ...Object.keys(paidByMap).filter((k) => (parseFloat(paidByMap[k]) || 0) > 0),
        ])
      ),
    [splitWith, extraPayers, paidByMap]
  );

  const additionalPayerCandidates = useMemo(
    () => availableFriends.filter((f) => !activeMultiPayerPool.includes(f)),
    [availableFriends, activeMultiPayerPool]
  );

  const categoryList = useMemo(() => {
    const source = categories && categories.length > 0 ? categories : FALLBACK_CATEGORIES;
    return [...source].sort((a, b) => {
      const ai = PRIMARY_CATEGORY_ORDER.indexOf(a.slug);
      const bi = PRIMARY_CATEGORY_ORDER.indexOf(b.slug);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi) || a.name.localeCompare(b.name);
    });
  }, [categories]);

  const categoryName = (slug) => {
    const found = categoryList.find((c) => c.slug === slug);
    return found?.name || 'Expense';
  };

  const formatMoney = (val) =>
    currency === 'INR' ? formatINR(val) : formatCurrencyAmount(val, currency);
  const currencySymbol = CURRENCY_SYMBOLS[currency] || '₹';

  const amountNum = parseFloat(amount) || 0;
  const splitWithKey = splitWith.join('|');

  useEffect(() => {
    if (splitType === 'equal') return;
    setSplitsData((prev) => {
      const next = { ...prev };
      splitWith.forEach((name) => {
        const autoDefault =
          splitType === 'percentage'
            ? (100 / splitWith.length).toFixed(2)
            : splitType === 'shares'
            ? '1'
            : amountNum > 0
            ? (amountNum / splitWith.length).toFixed(2)
            : '0.00';
        const wasAuto =
          next[name] !== undefined &&
          lastAutoRef.current[name] !== undefined &&
          next[name] === lastAutoRef.current[name];
        if (next[name] === undefined || wasAuto) {
          next[name] = autoDefault;
          lastAutoRef.current[name] = autoDefault;
        }
      });
      Object.keys(next).forEach((k) => {
        if (!splitWith.includes(k)) {
          delete next[k];
          delete lastAutoRef.current[k];
        }
      });
      return next;
    });
  }, [splitType, splitWithKey, splitWith, amountNum]);

  const handleGroupChange = (newGroupId) => {
    setSelectedGroupId(newGroupId);
    setPaidBy('You');
    setIsMultiPayer(false);
    setPaidByMap({});
    setExtraPayers([]);
    setSplitWith(['You']);
    setSplitsData({});
    lastAutoRef.current = {};
  };

  const handleAmountChange = (e) => {
    setFormError(null);
    setAmount(sanitizeAmount(e.target.value));
  };

  const addParticipant = (friend) => {
    setSplitWith((prev) => (prev.includes(friend) ? prev : [...prev, friend]));
  };

  const removeParticipant = (person) => {
    if (splitWith.length <= 1) return;
    setSplitWith((prev) => prev.filter((p) => p !== person));
  };

  const handleSplitDataChange = (friend, value) => {
    setFormError(null);
    lastAutoRef.current[friend] = undefined;
    setSplitsData((prev) => ({ ...prev, [friend]: value }));
  };

  const toggleMultiPayer = () => {
    setFormError(null);
    if (!isMultiPayer) {
      setPaidByMap({ [paidBy]: amountNum > 0 ? amountNum.toFixed(2) : '' });
      if (paidBy !== 'You' && !splitWith.includes(paidBy)) {
        setExtraPayers([paidBy]);
      }
      setIsMultiPayer(true);
    } else {
      setIsMultiPayer(false);
    }
  };

  const totalPaidMulti = useMemo(
    () => activeMultiPayerPool.reduce((sum, person) => sum + (parseFloat(paidByMap[person]) || 0), 0),
    [activeMultiPayerPool, paidByMap]
  );

  const isMultiPaidBalanced = !isMultiPayer || (amountNum > 0 && Math.abs(totalPaidMulti - amountNum) < 0.01);

  const getSplitTotalValue = () => getSplitTotal(splitWith, splitsData);
  const isAmountValid = amountNum > 0;
  const isValidForm = () => {
    if (!isAmountValid || splitWith.length === 0 || !isMultiPaidBalanced) return false;
    if (splitType === 'percentage') return Math.abs(getSplitTotalValue() - 100) < 0.1;
    if (splitType === 'exact') return Math.abs(getSplitTotalValue() - amountNum) < 0.01;
    if (splitType === 'shares') return getSplitTotalValue() > 0;
    return true;
  };

  const finalSplitsPreview = useMemo(
    () => computeFinalSplits({ amount: amountNum, splitWith, splitType, splitsData }),
    [amountNum, splitWith, splitType, splitsData]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAmountValid) {
      setFormError('Enter an amount greater than 0.');
      return;
    }
    if (splitWith.length === 0) {
      setFormError('Include at least one participant.');
      return;
    }
    if (isMultiPayer && !isMultiPaidBalanced) {
      setFormError(`Payments total ${formatMoney(totalPaidMulti)} instead of ${formatMoney(amountNum)}.`);
      return;
    }
    if (splitType === 'percentage' && Math.abs(getSplitTotalValue() - 100) >= 0.1) {
      setFormError(`Percentages must total 100% (currently ${getSplitTotalValue().toFixed(1)}%).`);
      return;
    }
    if (splitType === 'exact' && Math.abs(getSplitTotalValue() - amountNum) >= 0.01) {
      setFormError(`Exact shares must match ${formatMoney(amountNum)} (currently ${formatMoney(getSplitTotalValue())}).`);
      return;
    }
    if (splitType === 'shares' && getSplitTotalValue() <= 0) {
      setFormError('Assign at least 1 share to a participant.');
      return;
    }

    const cleanedPaidByMap = isMultiPayer
      ? Object.fromEntries(
          activeMultiPayerPool
            .map((p) => [p, Number((parseFloat(paidByMap[p]) || 0).toFixed(2))])
            .filter(([, val]) => val > 0)
        )
      : null;

    const finalReceiptData = receiptData
      ? {
          ...receiptData,
          currency,
          ...(Object.keys(itemAssignees).length > 0 ? { itemAssignees } : {}),
        }
      : null;

    setFormError(null);
    setSubmitting(true);
    try {
      const payload = {
        title: title.trim() || categoryName(category),
        amount: amountNum,
        date,
        category,
        paidBy: isMultiPayer
          ? Object.entries(cleanedPaidByMap).sort((a, b) => b[1] - a[1])[0]?.[0] || 'You'
          : paidBy,
        splitWith,
        splitType: splitType === 'exact' || splitType === 'shares' ? 'custom' : splitType,
        splitsData: finalSplitsPreview,
        groupId: selectedGroupId || null,
        receiptData: finalReceiptData,
      };
      if (currency !== 'INR') payload.currency = currency;
      if (splitType === 'percentage') payload.splitPercentages = splitsData;
      if (cleanedPaidByMap) payload.paidByMap = cleanedPaidByMap;
      if (notes.trim()) payload.description = notes.trim();

      await addExpense(payload);
      toast.success('Expense saved');
      navigate(selectedGroupId ? `/group/${selectedGroupId}` : '/dashboard');
    } catch (err) {
      setFormError(err.message || 'Could not save expense.');
    } finally {
      setSubmitting(false);
    }
  };

  const applyOcrData = (ocrData) => {
    if (!ocrData) return;
    if (ocrData.title) setTitle(ocrData.title);
    if (ocrData.amount !== undefined && ocrData.amount !== null && ocrData.amount !== '') {
      setAmount(sanitizeAmount(String(ocrData.amount)));
    }
    if (ocrData.date) setDate(ocrData.date);
    if (ocrData.category) setCategory(ocrData.category);
    if (ocrData.currency && CURRENCY_SYMBOLS[ocrData.currency]) {
      setCurrency(ocrData.currency);
    }

    const nextReceipt = ocrData.receiptData || (
      ocrData.items || ocrData.breakdown || ocrData.invoiceNumber || ocrData.paymentMethod
        ? {
            merchant: ocrData.title || ocrData.merchant || null,
            currency: ocrData.currency || currency || 'INR',
            invoiceNumber: ocrData.invoiceNumber || null,
            paymentMethod: ocrData.paymentMethod || null,
            items: Array.isArray(ocrData.items) ? ocrData.items : [],
            breakdown: ocrData.breakdown || null,
          }
        : null
    );
    if (nextReceipt) {
      setReceiptData(nextReceipt);
      setItemAssignees({});
    }
    setFormError(null);
    setIsOcrOpen(false);
  };

  const toggleItemAssignee = (itemId, person) => {
    setItemAssignees((prev) => {
      const current = Array.isArray(prev[itemId]) && prev[itemId].length > 0 ? prev[itemId] : splitWith;
      const exists = current.includes(person);
      const next = exists ? current.filter((p) => p !== person) : [...current, person];
      if (next.length === 0) return prev;
      return { ...prev, [itemId]: next };
    });
  };

  const applyItemizedSplits = (shares) => {
    if (!shares) return;
    Object.keys(shares).forEach((name) => {
      lastAutoRef.current[name] = undefined;
    });
    setSplitType('exact');
    setSplitsData(shares);
    setFormError(null);
    toast.success('Applied itemized split to exact shares');
  };

  const processDroppedReceipt = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload a PNG or JPG receipt image for OCR.');
      return;
    }
    setReceiptFileName(file.name);
    setScanningFile(true);
    try {
      const raw = await processReceiptImage(file);
      const validation = validateOCRResult(raw);
      if (!validation.isUsable) {
        toast.info('Image attached. Could not extract fields automatically.');
        return;
      }
      const formatted = formatOCRForUI(raw);
      applyOcrData(formatted);
      toast.success('Receipt details extracted');
    } catch {
      toast.error('Could not scan receipt image.');
    } finally {
      setScanningFile(false);
    }
  };

  const handleCreateCategory = async (newCategory) => {
    try {
      const created = await addCustomCategory(newCategory.name, newCategory.icon, newCategory.color);
      await refreshData();
      setCategory(created.slug);
      toast.success('Category added');
    } catch {
      toast.error('Could not create category');
    } finally {
      setIsCatOpen(false);
    }
  };

  const resetForm = () => {
    setAmount('');
    setTitle('');
    setNotes('');
    setCurrency(profile?.currency || 'INR');
    setDate(new Date().toISOString().split('T')[0]);
    setCategory('food');
    setPaidBy('You');
    setIsMultiPayer(false);
    setPaidByMap({});
    setExtraPayers([]);
    setSplitWith(['You']);
    setSplitType('equal');
    setSplitsData({});
    setReceiptData(null);
    setItemAssignees({});
    setReceiptFileName('');
    setFormError(null);
  };

  return (
    <div className="min-h-full bg-[var(--color-bg)] text-[var(--color-text-primary)]">
      <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="button-quiet px-2"
          >
            <ArrowLeft size={16} strokeWidth={1.5} />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={resetForm}
            className="button-quiet text-xs"
          >
            <RotateCcw size={14} strokeWidth={1.5} />
            <span>Reset</span>
          </button>
        </div>

        <section className="panel-strong p-5 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--color-border)]">
            <div>
              <h1 className="section-title text-2xl sm:text-3xl">Add expense</h1>
              <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
                Log a bill and split it across friends or a group.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOcrOpen(true)}
              className="button-secondary text-xs px-3 py-2 shrink-0"
            >
              <Camera size={15} strokeWidth={1.5} />
              <span className="hidden sm:inline">Scan receipt</span>
              <span className="sm:hidden">Scan</span>
            </button>
          </div>

          {formError && (
            <div role="alert" className="p-3.5 rounded-[var(--radius-sm)] tag-negative text-sm">
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Total Amount */}
            <div className="panel-soft p-5 flex flex-col items-center justify-center text-center relative">
              <div className="flex items-center gap-2 mb-2">
                <label htmlFor="expense-amount" className="text-xs font-medium text-[var(--color-text-muted)]">
                  Total amount
                </label>
                <select
                  aria-label="Currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-xs)] px-1.5 py-0.5 text-xs data-number text-[var(--color-text-secondary)] focus:outline-none cursor-pointer"
                >
                  {Object.keys(CURRENCY_SYMBOLS).map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-center gap-1.5">
                <span className="data-number text-3xl sm:text-4xl text-[var(--color-accent)]">{currencySymbol}</span>
                <input
                  id="expense-amount"
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={handleAmountChange}
                  className="w-44 bg-transparent border-0 text-center data-number text-3xl sm:text-4xl text-[var(--color-text-primary)] focus:outline-none"
                  placeholder="0.00"
                />
              </div>
            </div>

            {/* Description & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-[1.4fr_0.8fr] gap-4">
              <div className="space-y-1.5">
                <label htmlFor="expense-note" className="block text-sm font-medium text-[var(--color-text-primary)]">
                  Description
                </label>
                <input
                  id="expense-note"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Groceries, Friday dinner, cab ride"
                  className="field"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="expense-date" className="block text-sm font-medium text-[var(--color-text-primary)]">
                  Date
                </label>
                <input
                  id="expense-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="field"
                />
              </div>
            </div>

            {/* Paid by & Group */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="expense-paidby" className="block text-sm font-medium text-[var(--color-text-primary)]">
                    Paid by
                  </label>
                  {payerPool.length > 1 && (
                    <button
                      type="button"
                      onClick={toggleMultiPayer}
                      className="text-xs font-medium text-[var(--color-accent-ink)] hover:underline"
                    >
                      {isMultiPayer ? 'Single payer' : 'Multiple payers'}
                    </button>
                  )}
                </div>

                {!isMultiPayer ? (
                  <div className="relative">
                    <select
                      id="expense-paidby"
                      value={paidBy}
                      onChange={(e) => setPaidBy(e.target.value)}
                      className="field appearance-none pr-10 cursor-pointer"
                    >
                      {payerPool.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={16} strokeWidth={1.5} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
                  </div>
                ) : (
                  <div className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-2.5">
                    {activeMultiPayerPool.map((person) => (
                      <div key={person} className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--color-text-primary)] truncate">{person}</span>
                        <div className="focus-well flex items-center rounded-[var(--radius-xs)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2 py-1">
                          <span className="text-xs text-[var(--color-text-muted)] mr-1">{currencySymbol}</span>
                          <input
                            aria-label={`${person} amount paid`}
                            type="number"
                            step="0.01"
                            min="0"
                            inputMode="decimal"
                            value={paidByMap[person] ?? ''}
                            onChange={(e) => setPaidByMap((prev) => ({ ...prev, [person]: e.target.value }))}
                            className="w-20 bg-transparent text-right data-number text-base sm:text-xs focus:outline-none"
                            placeholder="0.00"
                          />
                        </div>
                      </div>
                    ))}
                    {additionalPayerCandidates.length > 0 && (
                      <div className="relative pt-1">
                        <select
                          aria-label="Add another payer"
                          value=""
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val) setExtraPayers((prev) => (prev.includes(val) ? prev : [...prev, val]));
                          }}
                          className="field py-1.5 text-xs pr-8 cursor-pointer appearance-none"
                        >
                          <option value="">+ Add another payer…</option>
                          {additionalPayerCandidates.map((cand) => (
                            <option key={cand} value={cand}>
                              {cand}
                            </option>
                          ))}
                        </select>
                        <ChevronDown size={13} strokeWidth={1.5} className="absolute right-2.5 top-[calc(50%+2px)] -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
                      </div>
                    )}
                    <div className={`text-[11px] font-medium pt-1 border-t border-[var(--color-border)] flex justify-between ${isMultiPaidBalanced ? 'text-[var(--color-positive)]' : 'text-[var(--color-warning)]'}`}>
                      <span>Paid total</span>
                      <span className="data-number">{formatMoney(totalPaidMulti)} / {formatMoney(amountNum)}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="expense-group" className="block text-sm font-medium text-[var(--color-text-primary)]">
                  Group
                </label>
                <div className="relative">
                  <select
                    id="expense-group"
                    value={selectedGroupId}
                    onChange={(e) => handleGroupChange(e.target.value)}
                    className="field appearance-none pr-10 cursor-pointer"
                  >
                    <option value="">Personal (no group)</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} strokeWidth={1.5} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Category */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--color-text-primary)]">Category</span>
                <button
                  type="button"
                  onClick={() => setIsCatOpen(true)}
                  className="text-xs font-medium text-[var(--color-accent-ink)] hover:underline inline-flex items-center gap-1"
                >
                  <Plus size={13} strokeWidth={1.75} />
                  <span>New category</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {categoryList.map((cat) => {
                  const selected = category === cat.slug;
                  return (
                    <button
                      key={cat.id || cat.slug}
                      type="button"
                      onClick={() => setCategory(cat.slug)}
                      className={`chip ${selected ? 'chip-active' : ''}`}
                    >
                      <CategoryIcon slug={cat.slug} size={14} />
                      <span>{cat.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Digitalized Receipt Breakdown & Interactive Item Splitter */}
            {receiptData && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[var(--color-text-primary)]">
                    Extracted receipt items
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setReceiptData(null);
                      setItemAssignees({});
                    }}
                    className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-negative)] transition-colors"
                  >
                    Remove receipt data
                  </button>
                </div>
                <DigitalReceiptCard
                  receipt={receiptData}
                  totalAmount={amountNum}
                  editable
                  showSplitter
                  participants={splitWith}
                  itemAssignees={itemAssignees}
                  onChangeReceipt={setReceiptData}
                  onToggleAssignee={toggleItemAssignee}
                  onApplyItemSplit={applyItemizedSplits}
                />
              </div>
            )}

            {/* Split method */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--color-text-primary)]">Split method</span>
                <span className="text-xs text-[var(--color-text-muted)]">
                  {splitWith.length} {splitWith.length === 1 ? 'person' : 'people'}
                </span>
              </div>

              <div className="segmented-track grid grid-cols-4">
                {[
                  { key: 'equal', label: 'Equal' },
                  { key: 'exact', label: 'Exact' },
                  { key: 'percentage', label: 'Percent' },
                  { key: 'shares', label: 'Shares' },
                ].map((m) => {
                  const active = splitType === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setSplitType(m.key)}
                      className={`relative py-2 text-xs sm:text-sm font-medium rounded-[var(--radius-pill)] transition-colors ${
                        active ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="add-expense-split-mode"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="segmented-pill"
                        />
                      )}
                      <span className="relative z-10">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Participants */}
            <div className="space-y-3">
              <span className="block text-sm font-medium text-[var(--color-text-primary)]">Participants</span>

              <div className="divide-y divide-[var(--color-border)] border border-[var(--color-border)] rounded-[var(--radius-md)] overflow-hidden bg-[var(--color-surface-elevated)]">
                {splitWith.map((person) => (
                  <div key={person} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border)] flex items-center justify-center text-xs font-semibold text-[var(--color-text-primary)] shrink-0">
                        {(person === 'You' ? 'Y' : person).charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                          {person}
                        </div>
                        <div className="text-xs text-[var(--color-text-muted)]">
                          {selectedGroup ? selectedGroup.name : 'Personal split'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {splitType !== 'equal' ? (
                        <div className="flex items-center gap-2">
                          <div className="focus-well flex items-center rounded-[var(--radius-xs)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1">
                            {splitType === 'exact' && <span className="text-xs text-[var(--color-text-muted)] mr-1">{currencySymbol}</span>}
                            <input
                              aria-label={`${person} split share`}
                              type="number"
                              step={splitType === 'shares' ? '0.5' : '0.01'}
                              min="0"
                              inputMode="decimal"
                              value={splitsData[person] ?? ''}
                              onChange={(e) => handleSplitDataChange(person, e.target.value)}
                              className="w-16 sm:w-20 bg-transparent text-right data-number text-base sm:text-sm focus:outline-none"
                              placeholder="0"
                            />
                            {splitType === 'percentage' && <span className="text-xs text-[var(--color-text-muted)] ml-1">%</span>}
                            {splitType === 'shares' && <span className="text-xs text-[var(--color-text-muted)] ml-1">x</span>}
                          </div>
                          {splitType === 'shares' && amountNum > 0 && (
                            <span className="data-number text-xs text-[var(--color-text-muted)] min-w-[4rem] text-right">
                              {formatMoney(finalSplitsPreview[person] || 0)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="data-number text-sm text-[var(--color-text-primary)]">
                          {formatMoney(finalSplitsPreview[person] ?? (amountNum / (splitWith.length || 1)))}
                        </span>
                      )}

                      {splitWith.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeParticipant(person)}
                          className="icon-btn text-[var(--color-text-muted)] hover:text-[var(--color-negative)] hover:bg-[var(--color-negative-muted)]"
                          aria-label={`Remove ${person}`}
                        >
                          <X size={14} strokeWidth={1.5} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {splitType !== 'equal' && splitWith.length > 0 && (
                <div
                  className={`flex items-center justify-between px-3.5 py-2.5 text-xs font-medium ${
                    isValidForm() ? 'tag-positive' : 'tag-warning'
                  }`}
                >
                  <span>
                    {splitType === 'percentage'
                      ? `Total ${getSplitTotalValue().toFixed(1)}% of 100%`
                      : splitType === 'shares'
                      ? `${getSplitTotalValue()} total ${getSplitTotalValue() === 1 ? 'share' : 'shares'}`
                      : `Total ${formatMoney(getSplitTotalValue())} of ${formatMoney(amountNum)}`}
                  </span>
                  <span>
                    {splitType === 'shares'
                      ? getSplitTotalValue() > 0 ? 'Proportional' : 'Add shares'
                      : isValidForm() ? 'Balanced' : 'Adjust shares to match'}
                  </span>
                </div>
              )}

              <ParticipantSearchPicker
                availableFriends={availableFriends}
                selectedNames={splitWith}
                onAdd={addParticipant}
              />
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <label htmlFor="expense-extra-notes" className="block text-sm font-medium text-[var(--color-text-primary)]">
                Notes <span className="text-xs font-normal text-[var(--color-text-muted)]">(optional)</span>
              </label>
              <input
                id="expense-extra-notes"
                type="text"
                maxLength={240}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Table number, trip detail, or reminder"
                className="field text-base sm:text-sm"
              />
            </div>

            {/* Receipt OCR Dropzone */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[var(--color-text-primary)]">Receipt image</span>
                <span className="text-xs text-[var(--color-text-muted)]">Optional OCR auto-fill</span>
              </div>
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileDropRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileDropRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) processDroppedReceipt(file);
                }}
                className={`dropzone ${dragging ? 'dropzone-active' : ''}`}
              >
                <input
                  ref={fileDropRef}
                  type="file"
                  className="hidden"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) processDroppedReceipt(file);
                  }}
                />
                {scanningFile ? (
                  <div className="flex items-center justify-center gap-2 text-sm text-[var(--color-text-secondary)]">
                    <Loader2 size={16} strokeWidth={1.5} className="animate-spin text-[var(--color-accent)]" />
                    <span>Reading receipt…</span>
                  </div>
                ) : receiptFileName ? (
                  <div className="flex items-center justify-center gap-2 text-xs text-[var(--color-text-primary)]">
                    <span>Attached: {receiptFileName}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReceiptFileName('');
                      }}
                      className="text-[var(--color-accent-ink)] hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1">
                    <UploadCloud size={20} strokeWidth={1.5} className="text-[var(--color-text-muted)]" />
                    <p className="text-xs font-medium text-[var(--color-text-primary)]">
                      Drop a receipt image here or <span className="text-[var(--color-accent-ink)]">browse</span>
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)]">PNG or JPG up to 10 MB</p>
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="button-primary w-full py-3 disabled:opacity-50"
            >
              {submitting ? 'Saving expense…' : 'Save expense'}
            </button>
          </form>
        </section>
      </div>

      <ReceiptOCR isOpen={isOcrOpen} onExtract={applyOcrData} onCancel={() => setIsOcrOpen(false)} />
      {isCatOpen && <CategoryModal onClose={() => setIsCatOpen(false)} onSubmit={handleCreateCategory} />}
    </div>
  );
};
