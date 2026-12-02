import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import * as db from '../services/db';

const AppContext = createContext();

export const useAppContext = () => {
  return useContext(AppContext);
};

export const AppProvider = ({ children }) => {
  const { user } = useAuth();

  const [friends, setFriends] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [balances, setBalances] = useState({});
  const [categories, setCategories] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loadingData, setLoadingData] = useState(true);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('dark');
    window.localStorage.setItem('spendi_theme', 'light');
  }, []);

  const loadData = useCallback(async () => {
    try {
      setLoadingData(true);
      const [expensesData, friendsData, aggregatedBalances, categoriesData, groupsData] = await Promise.all([
        db.getExpenses(),
        db.getFriendsAndBalances(),
        db.getAggregatedBalances(),
        db.getCategories(),
        db.getGroups()
      ]);
      setExpenses(expensesData || []);

      const friendsList = (friendsData || []).map(f => f.name);
      setFriends(friendsList);

      setBalances(aggregatedBalances || { youOwe: [], owesYou: [] });
      setCategories(categoriesData || []);
      setGroups(groupsData || []);
    } catch (err) {
      console.error('Error fetching data:', err);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    if (user) {
      Promise.all([
        db.getExpenses(),
        db.getFriendsAndBalances(),
        db.getAggregatedBalances(),
        db.getCategories(),
        db.getGroups()
      ])
        .then(([expensesData, friendsData, aggregatedBalances, categoriesData, groupsData]) => {
          if (!isMounted) return;
          setExpenses(expensesData || []);
          const friendsList = (friendsData || []).map(f => f.name);
          setFriends(friendsList);
          setBalances(aggregatedBalances || { youOwe: [], owesYou: [] });
          setCategories(categoriesData || []);
          setGroups(groupsData || []);
        })
        .catch(err => {
          console.error('Error fetching data:', err);
        })
        .finally(() => {
          if (isMounted) setLoadingData(false);
        });
    } else {
      setTimeout(() => {
        if (!isMounted) return;
        setFriends([]);
        setExpenses([]);
        setBalances({});
        setCategories([]);
        setGroups([]);
        setLoadingData(false);
      }, 0);
    }
    return () => { isMounted = false; };
  }, [user]);

  const addFriend = async (_name) => {
    console.warn('Legacy addFriend called');
    return false;
  };

  const addExpense = async (expenseData) => {
    if (!user) return;
    try {
      await db.addExpense(expenseData);
      await loadData();
    } catch (err) {
      console.error('Failed to save expense', err);
      throw err;
    }
  };

  const editExpense = async (id, updates) => {
    if (!user) return;
    try {
      await db.updateExpense(id, updates);
      await loadData();
    } catch (err) {
      console.error('Failed to update expense', err);
      throw err;
    }
  };

  const removeExpense = async (id) => {
    if (!user) return;
    try {
      await db.deleteExpense(id);
      await loadData();
    } catch (err) {
      console.error('Failed to delete expense', err);
      throw err;
    }
  };

  const value = {
    user,
    friends,
    expenses,
    balances,
    categories,
    groups,
    theme: 'light',
    addFriend,
    addExpense,
    editExpense,
    removeExpense,
    refreshData: loadData,
    loadingData
  };

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
};
