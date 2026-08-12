import { useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useFriends } from '../context/FriendContext';
import { useAppContext } from '../context/AppContext';
import { ArrowLeft, Receipt, CheckCircle, AlertCircle } from 'lucide-react';
import { CategoryIcon } from '../utils/icons';

export const FriendDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { friends } = useFriends();
  const { expenses, balances } = useAppContext();

  const friend = friends.find(f => f.id === id);

  // Filter expenses that involve this friend
  const mutualExpenses = useMemo(() => {
    if (!friend) return [];
    const friendName = friend.display_name || friend.full_name;
    return expenses.filter(exp => 
      exp.paidBy === friendName || 
      (exp.splitWith && exp.splitWith.includes(friendName))
    ).sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [expenses, friend]);

  if (!friend) {
    return (
      <div className="flex-1 p-6 flex flex-col items-center justify-center min-h-screen text-white/50">
        <p>Friend not found or loading...</p>
        <button onClick={() => navigate('/friends')} className="mt-4 text-white underline">Go back</button>
      </div>
    );
  }

  const friendName = friend.display_name || friend.full_name;
  
  // Calculate balance with this specific friend
  const owesYou = balances?.owesYou?.find(b => b.name === friendName)?.amount || 0;
  const youOwe = balances?.youOwe?.find(b => b.name === friendName)?.amount || 0;
  
  const isSettled = owesYou === 0 && youOwe === 0;

  return (
    <div className="flex-1 p-6 md:p-16 max-w-5xl mx-auto w-full bg-transparent min-h-[100dvh] pb-32 animate-fade-in">
      <button 
        onClick={() => navigate('/friends')}
        className="hidden md:flex items-center gap-2 text-white/50 hover:text-white transition-colors mb-12 text-sm uppercase tracking-widest font-medium w-fit"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        <ArrowLeft size={16} />
        Back to Network
      </button>

      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-8 mb-16">
        <div className="flex items-center gap-6">
          <div className="w-20 h-20 md:w-24 md:h-24 rounded-full bg-brand-graphite/20 border border-border flex items-center justify-center overflow-hidden shrink-0 shadow-2xl">
            {friend.avatar_url ? (
              <img src={friend.avatar_url} alt={friendName} className="w-full h-full object-cover" />
            ) : (
              <span className="text-4xl text-white font-medium" style={{ fontFamily: "'Instrument Serif', serif" }}>
                {friendName.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div>
            <h1 className="text-5xl md:text-6xl text-white font-normal tracking-tight" style={{ fontFamily: "'Instrument Serif', serif" }}>
              {friendName}
            </h1>
            <p className="text-white/40 mt-2 font-light tracking-wide">{friend.email}</p>
          </div>
        </div>

        <div className="p-6 md:p-8 rounded-3xl bg-brand-graphite/20 border border-border flex-shrink-0 w-full md:w-auto text-center md:text-right">
          <p className="text-xs text-white/40 uppercase tracking-widest font-medium mb-2">Settlement Status</p>
          {isSettled ? (
            <div className="flex flex-col items-center md:items-end gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle size={20} className="text-green-400" />
                <p className="text-xl text-green-400 font-semibold" style={{ fontFamily: "'Inter', sans-serif" }}>All Settled</p>
              </div>
              <p className="text-sm text-white/50 font-light">No outstanding balance</p>
            </div>
          ) : youOwe > 0 ? (
            <div className="flex flex-col items-center md:items-end gap-3">
              <p className="text-3xl text-red-400 font-semibold tracking-tight" style={{ fontFamily: "'Instrument Serif', serif" }}>
                ₹{youOwe.toFixed(2)}
              </p>
              <div className="flex items-center gap-2 text-white/60">
                <AlertCircle size={16} />
                <span className="text-xs font-medium uppercase tracking-wider">You owe</span>
              </div>
              <button 
                onClick={() => navigate('/add-expense')}
                className="mt-2 px-4 py-2 bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-300 hover:text-red-200 rounded-lg text-xs font-semibold transition-colors"
              >
                Settle Now
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center md:items-end gap-3">
              <p className="text-3xl text-green-400 font-semibold tracking-tight" style={{ fontFamily: "'Instrument Serif', serif" }}>
                ₹{owesYou.toFixed(2)}
              </p>
              <div className="flex items-center gap-2 text-white/60">
                <AlertCircle size={16} />
                <span className="text-xs font-medium uppercase tracking-wider">They owe</span>
              </div>
              <button 
                onClick={() => navigate('/add-expense')}
                className="mt-2 px-4 py-2 bg-green-500/20 hover:bg-green-500/30 border border-green-500/40 text-green-300 hover:text-green-200 rounded-lg text-xs font-semibold transition-colors"
              >
                Request Payment
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="mb-8">
        <h2 className="text-2xl text-white font-normal tracking-tight mb-6" style={{ fontFamily: "'Instrument Serif', serif" }}>
          Mutual Expenses
        </h2>
        
        {mutualExpenses.length === 0 ? (
          <div className="text-center py-20 border border-border rounded-3xl bg-brand-graphite/20">
            <Receipt size={40} className="mx-auto text-white/20 mb-4" />
            <p className="text-white/40 font-light tracking-wide">No mutual expenses found.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {mutualExpenses.map((expense) => (
              <div key={expense.id} onClick={() => navigate(`/edit-expense/${expense.id}`)} className="group flex items-center justify-between p-6 rounded-3xl bg-brand-graphite/25 border border-border/40 hover:border-border hover:bg-brand-graphite/45 transition-all cursor-pointer">
                <div className="flex items-center gap-6 flex-1 min-w-0">
                  <div className="w-12 h-12 shrink-0 rounded-2xl bg-brand-graphite/30 flex items-center justify-center border border-border">
                    <CategoryIcon slug={expense.category} className="text-white/80 w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-2xl text-white font-normal mb-1 truncate" style={{ fontFamily: "'Instrument Serif', serif" }}>{expense.title}</h4>
                    <div className="flex items-center gap-2 text-xs text-white/40 font-light uppercase tracking-wide">
                      <span>{new Date(expense.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                      <span className="w-1 h-1 rounded-full bg-white/20"></span>
                      <span>Paid by {expense.paidBy}</span>
                    </div>
                  </div>
                </div>
                <div className="text-3xl text-white font-normal tracking-tight pl-4" style={{ fontFamily: "'Instrument Serif', serif" }}>
                  ₹{expense.amount.toFixed(0)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
