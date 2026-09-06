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
      setLoading(false);
      return;
    }
    try {
      const rows = await base44.entities.UserProfile.filter({ user_id: user.id });
      if (rows && rows.length) {
        setProfile(rows[0]);
      } else {
        // auto-create a minimal profile for first login (admin by default if role admin)
        const created = await base44.entities.UserProfile.create({
          user_id: user.id,
          full_name: user.full_name || user.email,
          email: user.email,
          role: user.role === "admin" ? "Administrator" : "Agent",
          permissions: [],
          status: "active",
        });
        setProfile(created);
      }
      setLoading(false);
    } catch (e) {
      // Retry once after a short delay — handles transient API timing issues on first load
      if (retryCount < 2) {
        setTimeout(() => load(retryCount + 1), 1000);
        return;
      }
      setProfile(null);
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [user?.id]);

  return (
    <ProfileContext.Provider value={{ profile, loading, refresh: load }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  return useContext(ProfileContext);
}