import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { SpendiLogo } from '../components/ui/SpendiLogo';

const AuthContext = createContext();

export const useAuth = () => {
  return useContext(AuthContext);
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = async (userId) => {
    try {
      let { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error) throw error;

      // Auto-heal missing profile for existing accounts
      if (!data && userId) {
        const { data: { user: authUser } } = await supabase.auth.getUser();
        if (authUser) {
          const { data: newProfile, error: insertError } = await supabase
            .from('profiles')
            .insert([{
              id: authUser.id,
              email: authUser.email,
              full_name: authUser.user_metadata?.full_name,
              avatar_url: authUser.user_metadata?.avatar_url
            }])
            .select()
            .single();

          if (!insertError) data = newProfile;
        }
      }

      return data;
    } catch (err) {
      console.error('Error fetching user profile:', err);
      return null;
    }
  };

  useEffect(() => {
    let active = true;
    let isInitial = true;

    const handleAuthChange = async (session) => {
      if (!active) return;
      const authUser = session?.user ?? null;
      setUser(authUser);

      if (authUser) {
        const profileData = await fetchProfile(authUser.id);
        if (active) {
          setProfile(profileData);
        }
      } else {
        if (active) {
          setProfile(null);
        }
      }

      if (active) {
        setLoading(false);
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (isInitial) {
        isInitial = false;
        handleAuthChange(session);
      }
    }).catch((err) => {
      console.error('Error getting initial session:', err);
      if (active) {
        setLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setTimeout(() => {
        if (!active) return;
        if (event === 'INITIAL_SESSION' && !isInitial) {
          return;
        }
        isInitial = false;
        handleAuthChange(session);
      }, 0);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signUp = (email, password, fullName, phone) => {
    return supabase.auth.signUp({
      email: String(email || '').trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
        data: {
          full_name: fullName?.trim(),
          phone: phone?.trim()
        }
      }
    });
  };

  const login = (email, password) => {
    return supabase.auth.signInWithPassword({
      email: String(email || '').trim(),
      password
    });
  };

  const signInWithGoogle = () => {
    return supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/dashboard`
      }
    });
  };

  const logout = () => {
    return supabase.auth.signOut();
  };

  const updateProfile = async (updates) => {
    if (!user) return null;
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', user.id)
        .select()
        .single();

      if (error) throw error;
      setProfile(data);
      return data;
    } catch (err) {
      console.error('Error updating profile:', err);
      throw err;
    }
  };

  const value = {
    user,
    profile,
    signUp,
    login,
    signInWithGoogle,
    logout,
    updateProfile,
  };

  return (
    <AuthContext.Provider value={value}>
      {loading ? (
        <div className="min-h-[100dvh] bg-[var(--color-bg)] flex flex-col items-center justify-center gap-4 px-6">
          <SpendiLogo to={null} size="lg" />
          <div className="w-40 h-1 bg-[var(--color-surface-sunken)] rounded-full overflow-hidden">
            <div className="h-full bg-[var(--color-accent)] w-1/2 animate-progress-slide" />
          </div>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};
