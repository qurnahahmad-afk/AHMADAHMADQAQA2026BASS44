import React, { createContext, useContext, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

const ProfileContext = createContext({ profile: null, loading: true, refresh: () => {} });

export function UserProfileProvider({ children }) {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async (retryCount = 0) => {
    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }
    try {
      // user.profile is already fetched from auth.me() — use it directly
      if (user.profile) {
        setProfile(user.profile);
        setLoading(false);
        return;
      }
      // Fallback: fetch from user_profiles table
      const rows = await base44.entities.UserProfile.filter({ user_id: user.id });
      if (rows && rows.length) {
        setProfile(rows[0]);
      }
      setLoading(false);
    } catch (e) {
      if (retryCount < 2) {
        setTimeout(() => load(retryCount + 1), 1000);
        return;
      }
      setProfile(null);
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [user?.id, user?.profile?.id]);

  return (
    <ProfileContext.Provider value={{ profile, loading, refresh: load }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  return useContext(ProfileContext);
}
