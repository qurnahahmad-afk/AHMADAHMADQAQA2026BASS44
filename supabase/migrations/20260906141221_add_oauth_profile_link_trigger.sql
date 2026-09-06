-- Auto-link or create user_profiles when a new auth.users row appears (e.g. Google OAuth sign-in).
-- If a profile already exists with the same email, link it to the new auth user.
-- Otherwise, create a minimal profile (role defaults to 'Agent').

CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  existing_profile RECORD;
BEGIN
  -- Try to find an existing profile with the same email
  SELECT * INTO existing_profile
  FROM public.user_profiles
  WHERE email = NEW.email
  LIMIT 1;

  IF FOUND THEN
    -- Link the existing profile to this auth user
    UPDATE public.user_profiles
    SET user_id = NEW.id, updated_date = now()
    WHERE id = existing_profile.id;
  ELSE
    -- Create a new profile
    INSERT INTO public.user_profiles (user_id, email, first_name, last_name, full_name, role, status, force_password_change)
    VALUES (
      NEW.id,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'first_name', ''),
      COALESCE(NEW.raw_user_meta_data->>'last_name', ''),
      COALESCE(NEW.raw_user_meta_data->>'full_name',
        COALESCE(NEW.raw_user_meta_data->>'first_name', '') || ' ' || COALESCE(NEW.raw_user_meta_data->>'last_name', '')),
      'Agent',
      'active',
      false
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_link_user_profile ON auth.users;
CREATE TRIGGER trigger_link_user_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user_profile();
