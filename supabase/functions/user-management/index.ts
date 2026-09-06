import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface UserProfile {
  id?: string;
  user_id?: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  role: string;
  permissions?: string[];
  project_ids?: string[];
  lob_ids?: string[];
  status?: string;
  force_password_change?: boolean;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Create service-role client for admin operations
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Create client with user's JWT to verify permissions
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace("Bearer ", "");
    const userClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    // Verify the caller is authenticated and is an admin
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const callerId = userData.user.id;
    const { data: callerProfile } = await adminClient
      .from("user_profiles")
      .select("role, permissions")
      .eq("user_id", callerId)
      .maybeSingle();

    if (!callerProfile) {
      return jsonResponse({ error: "Profile not found" }, 403);
    }

    const isAdmin =
      callerProfile.role === "Super Admin" ||
      callerProfile.role === "Admin" ||
      (callerProfile.permissions || []).includes("Manage Users");

    if (!isAdmin) {
      return jsonResponse({ error: "Insufficient permissions" }, 403);
    }

    const body = await req.json();
    const action = body.action;

    // ============================================================
    // CREATE USER
    // ============================================================
    if (action === "create_user") {
      const { first_name, last_name, email, password, role, project_ids, lob_ids, status } = body;

      if (!first_name || !last_name || !email || !password || !role) {
        return jsonResponse({ error: "Missing required fields" }, 400);
      }

      // Check if email already exists in auth.users
      const { data: existingUsers } = await adminClient.auth.admin.listUsers();
      const emailExists = (existingUsers?.users || []).some(
        (u) => u.email?.toLowerCase() === email.toLowerCase()
      );
      if (emailExists) {
        return jsonResponse({ error: "A user with this email already exists" }, 409);
      }

      // Create auth user
      const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });

      if (authError) {
        return jsonResponse({ error: authError.message }, 400);
      }

      const newUserId = authData.user.id;

      // Fetch default permissions for the role
      const { data: roleData } = await adminClient
        .from("roles")
        .select("permissions")
        .eq("name", role)
        .maybeSingle();

      const permissions = roleData?.permissions || [];

      // Create user profile
      const { data: profile, error: profileError } = await adminClient
        .from("user_profiles")
        .insert({
          user_id: newUserId,
          first_name,
          last_name,
          full_name: `${first_name} ${last_name}`,
          email,
          role,
          permissions,
          project_ids: project_ids || [],
          lob_ids: lob_ids || [],
          status: status || "active",
          force_password_change: true,
        })
        .select()
        .maybeSingle();

      if (profileError) {
        // Cleanup: delete the auth user if profile creation failed
        await adminClient.auth.admin.deleteUser(newUserId);
        return jsonResponse({ error: profileError.message }, 400);
      }

      // Log audit
      await adminClient.from("audit_logs").insert({
        user_id: callerId,
        user_name: userData.user.email,
        user_role: callerProfile.role,
        action: "User created",
        module: "Users",
        record_id: profile.id,
        record_type: "UserProfile",
        new_value: JSON.stringify({ first_name, last_name, email, role, status }),
      });

      return jsonResponse({ success: true, profile });
    }

    // ============================================================
    // UPDATE USER
    // ============================================================
    if (action === "update_user") {
      const { profile_id, first_name, last_name, role, project_ids, lob_ids, status, permissions } = body;

      if (!profile_id) {
        return jsonResponse({ error: "Missing profile_id" }, 400);
      }

      const update: Record<string, unknown> = {};
      if (first_name !== undefined) update.first_name = first_name;
      if (last_name !== undefined) {
        update.last_name = last_name;
        update.full_name = `${first_name || ""} ${last_name}`.trim();
      }
      if (first_name !== undefined && last_name === undefined) {
        update.full_name = `${first_name} ${body.existing_last_name || ""}`.trim();
      }
      if (role !== undefined) {
        update.role = role;
        // Update permissions to match role defaults if switching roles
        const { data: roleData } = await adminClient
          .from("roles")
          .select("permissions")
          .eq("name", role)
          .maybeSingle();
        if (roleData) update.permissions = roleData.permissions;
      }
      if (permissions !== undefined) update.permissions = permissions;
      if (project_ids !== undefined) update.project_ids = project_ids;
      if (lob_ids !== undefined) update.lob_ids = lob_ids;
      if (status !== undefined) update.status = status;

      // Get previous value for audit
      const { data: prevProfile } = await adminClient
        .from("user_profiles")
        .select("*")
        .eq("id", profile_id)
        .maybeSingle();

      const { data: updated, error: updateError } = await adminClient
        .from("user_profiles")
        .update(update)
        .eq("id", profile_id)
        .select()
        .maybeSingle();

      if (updateError) {
        return jsonResponse({ error: updateError.message }, 400);
      }

      await adminClient.from("audit_logs").insert({
        user_id: callerId,
        user_name: userData.user.email,
        user_role: callerProfile.role,
        action: "User updated",
        module: "Users",
        record_id: profile_id,
        record_type: "UserProfile",
        previous_value: JSON.stringify(prevProfile),
        new_value: JSON.stringify(update),
      });

      return jsonResponse({ success: true, profile: updated });
    }

    // ============================================================
    // RESET PASSWORD
    // ============================================================
    if (action === "reset_password") {
      const { user_id, new_password } = body;
      if (!user_id || !new_password) {
        return jsonResponse({ error: "Missing user_id or new_password" }, 400);
      }

      const { error: pwdError } = await adminClient.auth.admin.updateUserById(user_id, {
        password: new_password,
      });

      if (pwdError) {
        return jsonResponse({ error: pwdError.message }, 400);
      }

      // Set force_password_change flag
      await adminClient
        .from("user_profiles")
        .update({ force_password_change: true })
        .eq("user_id", user_id);

      await adminClient.from("audit_logs").insert({
        user_id: callerId,
        user_name: userData.user.email,
        user_role: callerProfile.role,
        action: "Password reset",
        module: "Users",
        record_id: user_id,
        record_type: "UserProfile",
      });

      return jsonResponse({ success: true });
    }

    // ============================================================
    // TOGGLE STATUS (activate/deactivate)
    // ============================================================
    if (action === "toggle_status") {
      const { profile_id, status } = body;
      if (!profile_id || !status) {
        return jsonResponse({ error: "Missing profile_id or status" }, 400);
      }

      const { data: prevProfile } = await adminClient
        .from("user_profiles")
        .select("*")
        .eq("id", profile_id)
        .maybeSingle();

      const { data: updated, error: updateError } = await adminClient
        .from("user_profiles")
        .update({ status })
        .eq("id", profile_id)
        .select()
        .maybeSingle();

      if (updateError) {
        return jsonResponse({ error: updateError.message }, 400);
      }

      // If deactivating, ban the user in auth
      if (status === "inactive" && prevProfile?.user_id) {
        await adminClient.auth.admin.updateUserById(prevProfile.user_id, {
          ban_duration: "876000h",
        });
      } else if (status === "active" && prevProfile?.user_id) {
        // Unban
        await adminClient.auth.admin.updateUserById(prevProfile.user_id, {
          ban_duration: "none",
        });
      }

      await adminClient.from("audit_logs").insert({
        user_id: callerId,
        user_name: userData.user.email,
        user_role: callerProfile.role,
        action: status === "active" ? "User activated" : "User deactivated",
        module: "Users",
        record_id: profile_id,
        record_type: "UserProfile",
        previous_value: JSON.stringify({ status: prevProfile?.status }),
        new_value: JSON.stringify({ status }),
      });

      return jsonResponse({ success: true, profile: updated });
    }

    // ============================================================
    // DELETE USER
    // ============================================================
    if (action === "delete_user") {
      const { profile_id } = body;
      if (!profile_id) {
        return jsonResponse({ error: "Missing profile_id" }, 400);
      }

      const { data: profile } = await adminClient
        .from("user_profiles")
        .select("user_id, email")
        .eq("id", profile_id)
        .maybeSingle();

      if (profile?.user_id) {
        await adminClient.auth.admin.deleteUser(profile.user_id);
      }

      await adminClient.from("audit_logs").insert({
        user_id: callerId,
        user_name: userData.user.email,
        user_role: callerProfile.role,
        action: "User deleted",
        module: "Users",
        record_id: profile_id,
        record_type: "UserProfile",
        new_value: JSON.stringify({ email: profile?.email }),
      });

      return jsonResponse({ success: true });
    }

    // ============================================================
    // FORCE PASSWORD CHANGE
    // ============================================================
    if (action === "force_password_change") {
      const { profile_id, force } = body;
      if (!profile_id) {
        return jsonResponse({ error: "Missing profile_id" }, 400);
      }

      await adminClient
        .from("user_profiles")
        .update({ force_password_change: force })
        .eq("id", profile_id);

      return jsonResponse({ success: true });
    }

    // ============================================================
    // GENERATE UNIQUE EMAIL
    // ============================================================
    if (action === "generate_email") {
      const { first_name, last_name } = body;
      if (!first_name || !last_name) {
        return jsonResponse({ error: "Missing first_name or last_name" }, 400);
      }

      const baseEmail = `${first_name}.${last_name}@crystel.co`.toLowerCase();

      // Check for duplicates
      const { data: existingUsers } = await adminClient.auth.admin.listUsers();
      const allEmails = (existingUsers?.users || []).map((u) => u.email?.toLowerCase());

      let email = baseEmail;
      let counter = 2;
      while (allEmails.includes(email)) {
        email = `${first_name}.${last_name}${counter}@crystel.co`.toLowerCase();
        counter++;
      }

      return jsonResponse({ email });
    }

    return jsonResponse({ error: "Unknown action" }, 400);
  } catch (err) {
    console.error("user-management error:", err);
    return jsonResponse({ error: err.message || "Internal server error" }, 500);
  }
});
