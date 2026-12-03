import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useAuth } from './AuthContext';
import * as db from '../services/db';
import { getSettlementHistory } from '../services/settlement';

const AppContext = createContext();

const applyThemeToDom = (nextTheme) => {
  const root = window.document.documentElement;
  if (nextTheme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  try {
    window.localStorage.setItem('spendi_theme', nextTheme);
  } catch {
    // ignore
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', nextTheme === 'dark' ? '#141415' : '#F7F4EE');
  }
};

const resolveToggleOrigin = (event) => {
  if (event?.currentTarget instanceof Element) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }
  if (typeof event?.clientX === 'number' && typeof event?.clientY === 'number' && (event.clientX > 0 || event.clientY > 0)) {
    return { x: event.clientX, y: event.clientY };
  }
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
};

export const useAppContext = () => {
  return useContext(AppContext);
};

export const AppProvider = ({ children }) => {
  const { user } = useAuth();

  const [friends, setFriends] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [balances, setBalances] = useState({});
  const [categories, setCategories] = useState([]);
  const [groups, setGroups] = useState([]);
  const [tourReplayKey, setTourReplayKey] = useState(0);
  const [theme, setTheme] = useState(() => {
    try {
      const stored = window.localStorage.getItem('spendi_theme');
      if (stored === 'light' || stored === 'dark') return stored;
    } catch {
      // ignore storage access issues
    }
    return 'dark';
  });
  const [loadingData, setLoadingData] = useState(true);
  const themeRef = useRef(theme);
  const activeTransitionRef = useRef(null);

  useEffect(() => {
    themeRef.current = theme;
    applyThemeToDom(theme);
  }, [theme]);

  const toggleTheme = useCallback(async (event) => {
    const nextTheme = themeRef.current === 'dark' ? 'light' : 'dark';
    themeRef.current = nextTheme;
    const prefersReduced =
      typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (
      prefersReduced
      || typeof document === 'undefined'
      || typeof document.startViewTransition !== 'function'
    ) {
      setTheme(nextTheme);
      applyThemeToDom(nextTheme);
      return;
    }

    const { x, y } = resolveToggleOrigin(event);
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const root = document.documentElement;
    root.classList.add('theme-transitioning');

    const transition = document.startViewTransition(() => {
      applyThemeToDom(nextTheme);
      flushSync(() => {
        setTheme(nextTheme);
      });
    });
    activeTransitionRef.current = transition;

    try {
      await transition.ready;
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 500,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'both',
          pseudoElement: '::view-transition-new(root)',
        }
      );
      await transition.finished;
    } catch {
      // ignore if interrupted by a rapid second toggle
    } finally {
      if (activeTransitionRef.current === transition) {
        activeTransitionRef.current = null;
        root.classList.remove('theme-transitioning');
      }
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      setLoadingData(true);
      const [expensesData, friendsData, aggregatedBalances, categoriesData, groupsData, settlementsData, notificationsData] = await Promise.all([
        db.getExpenses(),
        db.getFriendsAndBalances(),
        db.getAggregatedBalances(),
        db.getCategories(),
        db.getGroups(),
        getSettlementHistory().catch(() => []),
        db.getNotifications().catch(() => []),
      ]);
      setExpenses(expensesData || []);

      const friendsList = (friendsData || []).map(f => f.name);
      setFriends(friendsList);

      setBalances(aggregatedBalances || { youOwe: [], owesYou: [] });
      setCategories(categoriesData || []);
      setGroups(groupsData || []);
      setSettlements(settlementsData || []);
      setNotifications(notificationsData || []);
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
        db.getGroups(),
        getSettlementHistory().catch(() => []),
        db.getNotifications().catch(() => []),
      ])
        .then(([expensesData, friendsData, aggregatedBalances, categoriesData, groupsData, settlementsData, notificationsData]) => {
          if (!isMounted) return;
          setExpenses(expensesData || []);
          const friendsList = (friendsData || []).map(f => f.name);
          setFriends(friendsList);
          setBalances(aggregatedBalances || { youOwe: [], owesYou: [] });
          setCategories(categoriesData || []);
          setGroups(groupsData || []);
          setSettlements(settlementsData || []);
          setNotifications(notificationsData || []);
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
        setSettlements([]);
        setNotifications([]);
        setBalances({});
        setCategories([]);
        setGroups([]);
        setLoadingData(false);
      }, 0);
    }
    return () => { isMounted = false; };
  }, [user]);

  const markNotificationRead = useCallback(async (notificationId) => {
    setNotifications((prev) => prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n)));
    await db.markNotificationRead(notificationId);
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await db.markAllNotificationsRead();
  }, []);

  const triggerTourReplay = useCallback(() => {
    try {
      window.localStorage.removeItem('spendi_tour_completed');
    } catch {
      // ignore
    }
    setTourReplayKey((k) => k + 1);
  }, []);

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
    settlements,
    notifications,
    unreadNotificationsCount: notifications.filter((n) => !n.is_read).length,
    balances,
    categories,
    groups,
    theme,
    setTheme,
    toggleTheme,
    tourReplayKey,
    triggerTourReplay,
    markNotificationRead,
    markAllNotificationsRead,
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
