/*
# Create Authentication & RBAC Tables

## Overview
This migration creates the core authentication and role-based access control (RBAC) infrastructure for the QMS application. It replaces the previous localStorage-based mock authentication with real Supabase Auth backed by database tables with Row Level Security (RLS).

## New Tables

### 1. `user_profiles`
Stores application-level user data that extends the Supabase `auth.users` table.
- `id` (uuid, primary key) — auto-generated
- `user_id` (uuid, foreign key to `auth.users.id`) — links to the Supabase auth account
- `first_name` (text) — user's first name
- `last_name` (text) — user's last name
- `full_name` (text) — computed "First Last" for convenience
- `email` (text, unique) — the user's email (e.g., FirstName.LastName@crystel.co)
- `role` (text, default 'Agent') — the role name
- `permissions` (jsonb, default '[]') — array of permission strings
- `project_ids` (jsonb, default '[]') — array of assigned project IDs
- `lob_ids` (jsonb, default '[]') — array of assigned LOB IDs
- `status` (text, default 'active') — 'active' or 'inactive'
- `force_password_change` (boolean, default true) — admin can force a password change on next login
- `last_login` (timestamptz) — last successful login timestamp
- `created_date` (timestamptz, default now())
- `updated_date` (timestamptz, default now())

### 2. `roles`
Stores configurable role definitions with their default permission sets.
- `id` (uuid, primary key)
- `name` (text, unique) — role name
- `description` (text) — role description
- `permissions` (jsonb, default '[]') — array of permission strings
- `is_system` (boolean, default false) — system roles cannot be deleted
- `created_date` (timestamptz, default now())

### 3. `audit_logs`
Records important user/account changes for security auditing.
- `id` (uuid, primary key)
- `user_id` (uuid) — the auth user who performed the action
- `user_name` (text) — display name of the actor
- `user_role` (text) — role of the actor
- `action` (text) — what was done
- `module` (text) — which module
- `record_id` (text) — ID of the affected record
- `record_type` (text) — type of record
- `previous_value` (text) — JSON of previous state
- `new_value` (text) — JSON of new state
- `reason` (text) — optional reason
- `status` (text, default 'success')
- `created_date` (timestamptz, default now())

## Security (RLS)
All tables have RLS enabled with ownership and permission-based policies.

## Important Notes
1. Admin operations (create user, reset password, toggle status) are handled through a SECURITY DEFINER edge function using the service role key.
2. The `roles` table is seeded with 8 standard roles and their default permissions.
3. Audit logs are write-once (no update/delete) for data integrity.
*/

-- ============================================================
-- TABLES (created first, before functions that reference them)
-- ============================================================

-- User profiles table
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  first_name text NOT NULL DEFAULT '',
  last_name text NOT NULL DEFAULT '',
  full_name text NOT NULL,
  email text UNIQUE NOT NULL,
  role text NOT NULL DEFAULT 'Agent',
  permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  project_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  lob_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'active',
  force_password_change boolean NOT NULL DEFAULT true,
  last_login timestamptz,
  created_date timestamptz NOT NULL DEFAULT now(),
  updated_date timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

-- Roles table
CREATE TABLE IF NOT EXISTS public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  description text NOT NULL DEFAULT '',
  permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_system boolean NOT NULL DEFAULT false,
  created_date timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;

-- Audit logs table
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  user_name text,
  user_role text,
  action text NOT NULL,
  module text NOT NULL DEFAULT '',
  record_id text,
  record_type text,
  previous_value text DEFAULT '',
  new_value text DEFAULT '',
  reason text DEFAULT '',
  status text NOT NULL DEFAULT 'success',
  created_date timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_user_profiles_user_id ON public.user_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_profiles_email ON public.user_profiles(email);
CREATE INDEX IF NOT EXISTS idx_user_profiles_status ON public.user_profiles(status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON public.audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_date ON public.audit_logs(created_date);

-- ============================================================
-- HELPER FUNCTIONS (after tables exist)
-- ============================================================

-- Check if current user is an admin or has Manage Users permission
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE user_id = auth.uid()
    AND (role IN ('Super Admin', 'Admin') OR permissions ? 'Manage Users')
  );
$$;

-- Check if current user has a specific permission
CREATE OR REPLACE FUNCTION public.has_permission(perm text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE user_id = auth.uid()
    AND (
      role = 'Super Admin'
      OR role = 'Admin'
      OR permissions @> to_jsonb(ARRAY[perm])
    )
  );
$$;

-- ============================================================
-- RLS POLICIES — user_profiles
-- ============================================================

-- SELECT: users can read their own profile; admins/managers can read all
DROP POLICY IF EXISTS "select_own_profile" ON public.user_profiles;
CREATE POLICY "select_own_profile"
ON public.user_profiles FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "select_all_profiles_admin" ON public.user_profiles;
CREATE POLICY "select_all_profiles_admin"
ON public.user_profiles FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.user_id = auth.uid()
    AND (up.role IN ('Super Admin', 'Admin') OR up.permissions ? 'Manage Users' OR up.permissions ? 'View Users')
  )
);

-- UPDATE: users can update their own profile; admins can update any
DROP POLICY IF EXISTS "update_own_profile" ON public.user_profiles;
CREATE POLICY "update_own_profile"
ON public.user_profiles FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_all_profiles_admin" ON public.user_profiles;
CREATE POLICY "update_all_profiles_admin"
ON public.user_profiles FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.user_id = auth.uid()
    AND (up.role IN ('Super Admin', 'Admin') OR up.permissions ? 'Edit User' OR up.permissions ? 'Manage Users')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.user_id = auth.uid()
    AND (up.role IN ('Super Admin', 'Admin') OR up.permissions ? 'Edit User' OR up.permissions ? 'Manage Users')
  )
);

-- INSERT: only admins or users with Create User permission
DROP POLICY IF EXISTS "insert_profile_admin" ON public.user_profiles;
CREATE POLICY "insert_profile_admin"
ON public.user_profiles FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.user_id = auth.uid()
    AND (up.role IN ('Super Admin', 'Admin') OR up.permissions ? 'Create User' OR up.permissions ? 'Manage Users')
  )
);

-- DELETE: only admins/managers
DROP POLICY IF EXISTS "delete_profile_admin" ON public.user_profiles;
CREATE POLICY "delete_profile_admin"
ON public.user_profiles FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.user_id = auth.uid()
    AND (up.role IN ('Super Admin', 'Admin') OR up.permissions ? 'Manage Users')
  )
);

-- ============================================================
-- RLS POLICIES — roles
-- ============================================================

DROP POLICY IF EXISTS "select_roles_all" ON public.roles;
CREATE POLICY "select_roles_all"
ON public.roles FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "insert_roles_admin" ON public.roles;
CREATE POLICY "insert_roles_admin"
ON public.roles FOR INSERT
TO authenticated
WITH CHECK (public.has_permission('Manage Roles'));

DROP POLICY IF EXISTS "update_roles_admin" ON public.roles;
CREATE POLICY "update_roles_admin"
ON public.roles FOR UPDATE
TO authenticated
USING (public.has_permission('Manage Roles'))
WITH CHECK (public.has_permission('Manage Roles'));

DROP POLICY IF EXISTS "delete_roles_admin" ON public.roles;
CREATE POLICY "delete_roles_admin"
ON public.roles FOR DELETE
TO authenticated
USING (public.has_permission('Manage Roles'));

-- ============================================================
-- RLS POLICIES — audit_logs
-- ============================================================

DROP POLICY IF EXISTS "select_audit_own" ON public.audit_logs;
CREATE POLICY "select_audit_own"
ON public.audit_logs FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "select_audit_admin" ON public.audit_logs;
CREATE POLICY "select_audit_admin"
ON public.audit_logs FOR SELECT
TO authenticated
USING (public.has_permission('View Audit Logs'));

DROP POLICY IF EXISTS "insert_audit" ON public.audit_logs;
CREATE POLICY "insert_audit"
ON public.audit_logs FOR INSERT
TO authenticated
WITH CHECK (true);

-- ============================================================
-- TRIGGER: auto-update updated_date on user_profiles
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_updated_date()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_date = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_user_profiles_updated ON public.user_profiles;
CREATE TRIGGER trigger_user_profiles_updated
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_date();

-- ============================================================
-- SEED ROLES
-- ============================================================
INSERT INTO public.roles (name, description, permissions, is_system) VALUES
('Super Admin', 'Full system access with all permissions', '["View Users","Create User","Edit User","Activate User","Deactivate User","Reset Password","Upload Users","Export Users","Manage Users","View Projects","Create Project","Edit Project","Delete Project","Assign Projects","View All Projects","View Evaluations","Create Evaluation","Edit Evaluation","Delete Evaluation","Export Evaluations","View Evaluation Audit","View Coaching","Create Coaching","Conduct Coaching","Edit Coaching","Complete Coaching","View Coaching SLA","Export Coaching","View Calibration","Create Calibration","Conduct Calibration","Re-Calibrate","Export Calibration","View RF","Create RF","Remove Agent from Queue","Conduct RF Coaching","Conduct RF Assessment","Conduct Training","Conduct Shadowing","Escalate RF","Manager Decision","Return Agent to Queue","Export RF","View Exams","Create Exam","Edit Exam","Delete Exam","Publish Exam","Assign Exam","View Exam Results","Grade Exam","Create Retest","Export Exams","Manage Exam Settings","View Sample Size","Create Sample Size","Edit Sample Size","Delete Sample Size","Confirm Sample Size","Upload Transactions","Run Randomization","Assign Transactions","View Program Randomization","View Reports","Create Reports","Edit Reports","Delete Reports","Export Reports","View AI Analytics","Run AI Analysis","Export AI Analysis","Manage Roles","Manage Permissions","Manage Targets","Manage Glossary","Manage RF Rules","Manage System Settings","Manage System Customization","Manage Data Clearance","View Audit Logs","Export Audit Logs","Apply System Changes","Rollback System Changes"]'::jsonb, true),
('Admin', 'System administrator with full access', '["View Users","Create User","Edit User","Activate User","Deactivate User","Reset Password","Upload Users","Export Users","Manage Users","View Projects","Create Project","Edit Project","Delete Project","Assign Projects","View All Projects","View Evaluations","Create Evaluation","Edit Evaluation","Delete Evaluation","Export Evaluations","View Evaluation Audit","View Coaching","Create Coaching","Conduct Coaching","Edit Coaching","Complete Coaching","View Coaching SLA","Export Coaching","View Calibration","Create Calibration","Conduct Calibration","Re-Calibrate","Export Calibration","View RF","Create RF","Remove Agent from Queue","Conduct RF Coaching","Conduct RF Assessment","Conduct Training","Conduct Shadowing","Escalate RF","Manager Decision","Return Agent to Queue","Export RF","View Exams","Create Exam","Edit Exam","Delete Exam","Publish Exam","Assign Exam","View Exam Results","Grade Exam","Create Retest","Export Exams","Manage Exam Settings","View Sample Size","Create Sample Size","Edit Sample Size","Delete Sample Size","Confirm Sample Size","Upload Transactions","Run Randomization","Assign Transactions","View Program Randomization","View Reports","Create Reports","Edit Reports","Delete Reports","Export Reports","View AI Analytics","Run AI Analysis","Export AI Analysis","Manage Roles","Manage Permissions","Manage Targets","Manage Glossary","Manage RF Rules","Manage System Settings","Manage System Customization","Manage Data Clearance","View Audit Logs","Export Audit Logs","Apply System Changes","Rollback System Changes"]'::jsonb, true),
('Manager', 'Manager with broad access to reports and management functions', '["View Users","Export Users","View Projects","View All Projects","View Evaluations","Create Evaluation","Edit Evaluation","Export Evaluations","View Evaluation Audit","View Coaching","Create Coaching","Conduct Coaching","Edit Coaching","Complete Coaching","View Coaching SLA","Export Coaching","View Calibration","Create Calibration","Conduct Calibration","Export Calibration","View RF","Remove Agent from Queue","Return Agent to Queue","Manager Decision","Export RF","View Exams","View Exam Results","Export Exams","View Sample Size","Create Sample Size","Confirm Sample Size","Upload Transactions","Run Randomization","Assign Transactions","View Program Randomization","View Reports","Create Reports","Export Reports","View AI Analytics","Run AI Analysis","Export AI Analysis","View Audit Logs"]'::jsonb, true),
('Operations', 'Operations team member with access to operational functions', '["View Evaluations","Export Evaluations","View Coaching","View Coaching SLA","View Calibration","View RF","View Exams","View Exam Results","View Program Randomization","View Reports","Export Reports"]'::jsonb, true),
('Quality', 'Quality team member with evaluation and coaching access', '["View Evaluations","Create Evaluation","Edit Evaluation","Export Evaluations","View Evaluation Audit","View Coaching","Create Coaching","Conduct Coaching","Edit Coaching","Complete Coaching","View Coaching SLA","Export Coaching","View Calibration","Create Calibration","Conduct Calibration","Re-Calibrate","Export Calibration","View RF","Conduct RF Coaching","Conduct RF Assessment","Conduct Training","Conduct Shadowing","View Exams","Create Exam","Edit Exam","Publish Exam","Assign Exam","View Exam Results","Grade Exam","Export Exams","View Sample Size","Create Sample Size","Confirm Sample Size","Upload Transactions","Run Randomization","Assign Transactions","View Program Randomization","View Reports","Create Reports","Export Reports","View AI Analytics","Run AI Analysis","Export AI Analysis"]'::jsonb, true),
('Team Leader', 'Team leader with coaching and monitoring access', '["View Evaluations","Export Evaluations","View Coaching","Conduct Coaching","View Coaching SLA","View Calibration","View RF","Conduct RF Coaching","View Exams","View Exam Results","View Program Randomization","View Reports","Export Reports"]'::jsonb, true),
('Agent', 'Frontline agent with limited access', '[]'::jsonb, true),
('Client/Read Only', 'Client or external user with read-only access', '["View Reports","Export Reports"]'::jsonb, true)
ON CONFLICT (name) DO NOTHING;
