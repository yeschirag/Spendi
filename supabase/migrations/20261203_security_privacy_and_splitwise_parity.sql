-- Migration: 20261203_security_privacy_and_splitwise_parity.sql
-- Hardens RLS, fixes privacy-preserving contact lookup + friend invites,
-- fixes multi-payer & bidirectional netting in user_balances,
-- fixes settlement RLS for "Mark as received", and adds group/notification integrity.

-- ============================================================
-- 1. Revoke unsafe anon table grants & harden profile columns
-- ============================================================
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

ALTER TABLE public.profiles ALTER COLUMN email DROP NOT NULL;

ALTER TABLE public.friendships
  ADD COLUMN IF NOT EXISTS blocked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.settlements
  ADD COLUMN IF NOT EXISTS recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Ensure delete cascades won't lock auth user deletion
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'expenses_created_by_fkey') THEN
    ALTER TABLE public.expenses DROP CONSTRAINT expenses_created_by_fkey;
    ALTER TABLE public.expenses ADD CONSTRAINT expenses_created_by_fkey
      FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'expense_participants_user_id_fkey') THEN
    ALTER TABLE public.expense_participants DROP CONSTRAINT expense_participants_user_id_fkey;
    ALTER TABLE public.expense_participants ADD CONSTRAINT expense_participants_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'settlements_payer_id_fkey') THEN
    ALTER TABLE public.settlements DROP CONSTRAINT settlements_payer_id_fkey;
    ALTER TABLE public.settlements ADD CONSTRAINT settlements_payer_id_fkey
      FOREIGN KEY (payer_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'settlements_payee_id_fkey') THEN
    ALTER TABLE public.settlements DROP CONSTRAINT settlements_payee_id_fkey;
    ALTER TABLE public.settlements ADD CONSTRAINT settlements_payee_id_fkey
      FOREIGN KEY (payee_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'group_invites_created_by_fkey') THEN
    ALTER TABLE public.group_invites DROP CONSTRAINT group_invites_created_by_fkey;
    ALTER TABLE public.group_invites ADD CONSTRAINT group_invites_created_by_fkey
      FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
END $$;

-- ============================================================
-- 2. Harden handle_new_user() & helper SECURITY DEFINER functions
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  base_handle TEXT;
  full_name_val TEXT;
BEGIN
  base_handle := NULLIF(
    regexp_replace(
      lower(COALESCE(split_part(NEW.email, '@', 1), 'user')),
      '[^a-z0-9_]',
      '',
      'g'
    ),
    ''
  );
  full_name_val := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), '');

  INSERT INTO public.profiles (id, email, full_name, display_name, avatar_url, username, phone)
  VALUES (
    NEW.id,
    NULLIF(trim(COALESCE(NEW.email, '')), ''),
    full_name_val,
    COALESCE(NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'display_name', '')), ''), full_name_val),
    NEW.raw_user_meta_data->>'avatar_url',
    COALESCE(base_handle, 'user') || '_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6),
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'phone', '')), '')
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_group_member(check_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = check_group_id AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_group_admin(check_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = check_group_id AND user_id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.can_share_expense_with(target_user_id UUID, target_group_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    target_user_id = auth.uid()
    OR (
      target_group_id IS NOT NULL
      AND public.is_group_member(target_group_id)
      AND EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_id = target_group_id AND user_id = target_user_id
      )
    )
    OR EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'accepted'
        AND (
          (f.requester_id = auth.uid() AND f.addressee_id = target_user_id)
          OR (f.addressee_id = auth.uid() AND f.requester_id = target_user_id)
        )
    );
$$;

-- ============================================================
-- 3. Privacy-first RLS on profiles, friendships, groups, invites, expenses, settlements
-- ============================================================
DROP POLICY IF EXISTS "Authenticated users can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can view related profiles" ON public.profiles;
CREATE POLICY "Users can view related profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    auth.uid() = id
    OR EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE (f.requester_id = auth.uid() AND f.addressee_id = profiles.id)
         OR (f.addressee_id = auth.uid() AND f.requester_id = profiles.id)
    )
    OR EXISTS (
      SELECT 1 FROM public.group_members gm1
      JOIN public.group_members gm2 ON gm1.group_id = gm2.group_id
      WHERE gm1.user_id = auth.uid() AND gm2.user_id = profiles.id
    )
    OR EXISTS (
      SELECT 1 FROM public.expense_participants ep1
      JOIN public.expense_participants ep2 ON ep1.expense_id = ep2.expense_id
      WHERE ep1.user_id = auth.uid() AND ep2.user_id = profiles.id
    )
  );

-- Friendships RLS: requester cannot self-accept, blocked users cannot delete blocks
DROP POLICY IF EXISTS "Users can send friend requests" ON public.friendships;
CREATE POLICY "Users can send friend requests"
  ON public.friendships FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = requester_id AND status = 'pending');

DROP POLICY IF EXISTS "Users can update friendships" ON public.friendships;
CREATE POLICY "Users can update friendships"
  ON public.friendships FOR UPDATE
  TO authenticated
  USING (
    (auth.uid() = requester_id OR auth.uid() = addressee_id)
    AND (status != 'blocked' OR blocked_by = auth.uid())
  )
  WITH CHECK (
    (status != 'blocked' OR blocked_by = auth.uid())
    AND (
      (auth.uid() = addressee_id AND status IN ('accepted', 'rejected', 'blocked'))
      OR (auth.uid() = requester_id AND status IN ('pending', 'blocked'))
    )
  );

DROP POLICY IF EXISTS "Users can remove friendships" ON public.friendships;
CREATE POLICY "Users can remove friendships"
  ON public.friendships FOR DELETE
  TO authenticated
  USING (
    (auth.uid() = requester_id OR auth.uid() = addressee_id)
    AND (status != 'blocked' OR blocked_by = auth.uid())
  );

-- Expenses & Expense Participants RLS
DROP POLICY IF EXISTS "Users can view relevant expenses" ON public.expenses;
CREATE POLICY "Users can view relevant expenses"
  ON public.expenses FOR SELECT
  TO authenticated
  USING (
    created_by = auth.uid()
    OR public.is_expense_participant(id)
    OR (group_id IS NOT NULL AND public.is_group_member(group_id))
  );

DROP POLICY IF EXISTS "Users can create expenses" ON public.expenses;
CREATE POLICY "Users can create expenses"
  ON public.expenses FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND (group_id IS NULL OR public.is_group_member(group_id))
  );

DROP POLICY IF EXISTS "Users can view relevant participants" ON public.expense_participants;
CREATE POLICY "Users can view relevant participants"
  ON public.expense_participants FOR SELECT
  TO authenticated
  USING (
    public.is_expense_creator(expense_id)
    OR public.is_expense_participant(expense_id)
    OR EXISTS (
      SELECT 1 FROM public.expenses e
      WHERE e.id = expense_id
        AND e.group_id IS NOT NULL
        AND public.is_group_member(e.group_id)
    )
  );

DROP POLICY IF EXISTS "Expense creators manage participants" ON public.expense_participants;
CREATE POLICY "Expense creators manage participants"
  ON public.expense_participants FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_expense_creator(expense_id)
    AND EXISTS (
      SELECT 1 FROM public.expenses e
      WHERE e.id = expense_id
        AND public.can_share_expense_with(expense_participants.user_id, e.group_id)
    )
  );

-- Settlements RLS: either payer or payee can record ("Mark paid" or "Mark as received")
DROP POLICY IF EXISTS "Users can view own settlements" ON public.settlements;
CREATE POLICY "Users can view own settlements"
  ON public.settlements FOR SELECT
  TO authenticated
  USING (
    payer_id = auth.uid()
    OR payee_id = auth.uid()
    OR (group_id IS NOT NULL AND public.is_group_member(group_id))
  );

DROP POLICY IF EXISTS "Users can create settlements" ON public.settlements;
CREATE POLICY "Users can create settlements"
  ON public.settlements FOR INSERT
  TO authenticated
  WITH CHECK (
    (payer_id = auth.uid() OR payee_id = auth.uid())
    AND (group_id IS NULL OR public.is_group_member(group_id))
  );

DROP POLICY IF EXISTS "Users can delete own settlements" ON public.settlements;
CREATE POLICY "Users can delete own settlements"
  ON public.settlements FOR DELETE
  TO authenticated
  USING (
    recorded_by = auth.uid()
    OR payer_id = auth.uid()
    OR payee_id = auth.uid()
  );

-- Group Members & Invites RLS
DROP POLICY IF EXISTS "Users can view members of their groups" ON public.group_members;
CREATE POLICY "Users can view members of their groups"
  ON public.group_members FOR SELECT
  TO authenticated
  USING (public.is_group_member(group_id) OR user_id = auth.uid());

DROP POLICY IF EXISTS "Users can add themselves to a group (via join)" ON public.group_members;
CREATE POLICY "Users can add themselves only when creator or admin"
  ON public.group_members FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_group_admin(group_id)
    OR (
      user_id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.groups g
        WHERE g.id = group_id AND g.created_by = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Admins can update group members" ON public.group_members;
CREATE POLICY "Admins can update group members"
  ON public.group_members FOR UPDATE
  TO authenticated
  USING (public.is_group_admin(group_id))
  WITH CHECK (public.is_group_admin(group_id));

DROP POLICY IF EXISTS "Users can leave groups" ON public.group_members;
CREATE POLICY "Users can leave groups"
  ON public.group_members FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_group_admin(group_id));

DROP POLICY IF EXISTS "Group members can view invites" ON public.group_invites;
DROP POLICY IF EXISTS "Admins can view invites" ON public.group_invites;
CREATE POLICY "Admins can view invites"
  ON public.group_invites FOR SELECT
  TO authenticated
  USING (public.is_group_admin(group_id));

DROP POLICY IF EXISTS "Admins can update invites" ON public.group_invites;
CREATE POLICY "Admins can update invites"
  ON public.group_invites FOR UPDATE
  TO authenticated
  USING (public.is_group_admin(group_id))
  WITH CHECK (public.is_group_admin(group_id));

DROP POLICY IF EXISTS "Admins can revoke invites" ON public.group_invites;
CREATE POLICY "Admins can revoke invites"
  ON public.group_invites FOR DELETE
  TO authenticated
  USING (public.is_group_admin(group_id));

-- ============================================================
-- 4. Friend Invites Table + Privacy-Safe Exact Contact Lookup & Invite RPCs
-- ============================================================
CREATE TABLE IF NOT EXISTS public.friend_invites (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inviter_id      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token           TEXT NOT NULL UNIQUE,
  recipient_name  TEXT,
  recipient_email TEXT,
  recipient_phone TEXT,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
  accepted_by     UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  expires_at      TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '14 days'),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.friend_invites ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.friend_invites TO authenticated;

DROP POLICY IF EXISTS "Users manage own friend invites" ON public.friend_invites;
CREATE POLICY "Users manage own friend invites"
  ON public.friend_invites FOR ALL
  TO authenticated
  USING (inviter_id = auth.uid())
  WITH CHECK (inviter_id = auth.uid());

-- Exact-match contact lookup by email, phone digits, or @username (never browseable by first name!)
CREATE OR REPLACE FUNCTION public.lookup_user_for_friend(contact_input TEXT)
RETURNS TABLE (
  id UUID,
  username TEXT,
  full_name TEXT,
  display_name TEXT,
  avatar_url TEXT,
  matched_by TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_text TEXT;
  clean_handle TEXT;
  clean_digits TEXT;
BEGIN
  clean_text := lower(trim(COALESCE(contact_input, '')));
  IF clean_text = '' THEN
    RETURN;
  END IF;

  clean_handle := ltrim(clean_text, '@');
  clean_digits := regexp_replace(clean_text, '[^0-9]', '', 'g');

  RETURN QUERY
  SELECT
    p.id,
    p.username,
    p.full_name,
    p.display_name,
    p.avatar_url,
    CASE
      WHEN p.email IS NOT NULL AND lower(p.email) = clean_text THEN 'email'
      WHEN length(clean_digits) >= 7 AND p.phone IS NOT NULL AND (
        regexp_replace(p.phone, '[^0-9]', '', 'g') = clean_digits
        OR (length(clean_digits) = 10 AND right(regexp_replace(p.phone, '[^0-9]', '', 'g'), 10) = clean_digits)
        OR (length(regexp_replace(p.phone, '[^0-9]', '', 'g')) = 10 AND right(clean_digits, 10) = regexp_replace(p.phone, '[^0-9]', '', 'g'))
      ) THEN 'phone'
      ELSE 'username'
    END AS matched_by
  FROM public.profiles p
  WHERE p.id != auth.uid()
    AND p.is_active = true
    AND NOT EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'blocked'
        AND (
          (f.requester_id = auth.uid() AND f.addressee_id = p.id)
          OR (f.addressee_id = auth.uid() AND f.requester_id = p.id)
        )
    )
    AND (
      (p.email IS NOT NULL AND position('@' IN clean_text) > 1 AND lower(p.email) = clean_text)
      OR (
        length(clean_digits) >= 7
        AND p.phone IS NOT NULL
        AND regexp_replace(p.phone, '[^0-9]', '', 'g') != ''
        AND (
          regexp_replace(p.phone, '[^0-9]', '', 'g') = clean_digits
          OR (length(clean_digits) = 10 AND right(regexp_replace(p.phone, '[^0-9]', '', 'g'), 10) = clean_digits)
          OR (length(regexp_replace(p.phone, '[^0-9]', '', 'g')) = 10 AND right(clean_digits, 10) = regexp_replace(p.phone, '[^0-9]', '', 'g'))
        )
      )
      OR (p.username IS NOT NULL AND position(' ' IN clean_handle) = 0 AND length(clean_handle) >= 3 AND lower(p.username) = clean_handle)
    )
  LIMIT 5;
END;
$$;

-- Compatibility wrapper: search_users no longer leaks stranger emails or allows wildcard enumeration
CREATE OR REPLACE FUNCTION public.search_users(search_term TEXT)
RETURNS TABLE (
  id UUID,
  email TEXT,
  username TEXT,
  full_name TEXT,
  display_name TEXT,
  avatar_url TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    l.id,
    NULL::TEXT AS email,
    l.username,
    l.full_name,
    l.display_name,
    l.avatar_url
  FROM public.lookup_user_for_friend(search_term) l;
$$;

-- Secure Group Invite Token Preview & Join RPCs
CREATE OR REPLACE FUNCTION public.get_group_invite_preview(invite_token TEXT)
RETURNS TABLE (
  group_id UUID,
  group_name TEXT,
  group_description TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT g.id, g.name, g.description
  FROM public.group_invites gi
  JOIN public.groups g ON g.id = gi.group_id
  WHERE gi.token = trim(COALESCE(invite_token, ''))
    AND gi.expires_at > now()
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_group_by_token(invite_token TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_group_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT gi.group_id INTO target_group_id
  FROM public.group_invites gi
  WHERE gi.token = trim(COALESCE(invite_token, ''))
    AND gi.expires_at > now()
  LIMIT 1;

  IF target_group_id IS NULL THEN
    RAISE EXCEPTION 'Invalid or expired invite link.';
  END IF;

  INSERT INTO public.group_members (group_id, user_id, role)
  VALUES (target_group_id, auth.uid(), 'member')
  ON CONFLICT (group_id, user_id) DO NOTHING;

  RETURN target_group_id;
END;
$$;

-- Secure Friend Invite Preview & Accept RPCs
CREATE OR REPLACE FUNCTION public.get_friend_invite_preview(invite_token TEXT)
RETURNS TABLE (
  inviter_id UUID,
  inviter_name TEXT,
  recipient_name TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    fi.inviter_id,
    COALESCE(p.display_name, p.full_name, p.username, 'A Spendi user') AS inviter_name,
    fi.recipient_name
  FROM public.friend_invites fi
  JOIN public.profiles p ON p.id = fi.inviter_id
  WHERE fi.token = trim(COALESCE(invite_token, ''))
    AND fi.status = 'pending'
    AND fi.expires_at > now()
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_friend_invite(invite_token TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inv_row public.friend_invites%ROWTYPE;
  existing_row public.friendships%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO inv_row
  FROM public.friend_invites
  WHERE token = trim(COALESCE(invite_token, ''))
    AND status = 'pending'
    AND expires_at > now()
  LIMIT 1;

  IF inv_row.id IS NULL THEN
    RAISE EXCEPTION 'Invalid or expired friend invite link.';
  END IF;

  IF inv_row.inviter_id = auth.uid() THEN
    RETURN inv_row.inviter_id;
  END IF;

  SELECT * INTO existing_row
  FROM public.friendships
  WHERE (requester_id = inv_row.inviter_id AND addressee_id = auth.uid())
     OR (requester_id = auth.uid() AND addressee_id = inv_row.inviter_id)
  LIMIT 1;

  IF existing_row.id IS NOT NULL THEN
    IF existing_row.status = 'blocked' THEN
      RAISE EXCEPTION 'Cannot accept invite due to block status.';
    END IF;
    UPDATE public.friendships
    SET status = 'accepted'
    WHERE id = existing_row.id;
  ELSE
    INSERT INTO public.friendships (requester_id, addressee_id, status)
    VALUES (inv_row.inviter_id, auth.uid(), 'accepted');
  END IF;

  UPDATE public.friend_invites
  SET status = 'accepted', accepted_by = auth.uid()
  WHERE id = inv_row.id;

  RETURN inv_row.inviter_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.lookup_user_for_friend(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.search_users(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_group_invite_preview(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_group_by_token(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_friend_invite_preview(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_friend_invite(TEXT) TO authenticated;

-- ============================================================
-- 5. Fix user_balances View (multi-payer proration + bidirectional pair netting)
-- ============================================================
CREATE OR REPLACE VIEW public.user_balances WITH (security_invoker = on) AS
WITH participant_nets AS (
  SELECT
    ep.expense_id,
    ep.user_id,
    (ep.amount_paid - ep.amount_owed) AS net_amount
  FROM public.expense_participants ep
  JOIN public.expenses e ON e.id = ep.expense_id
  WHERE e.is_deleted = false
),
expense_surplus_totals AS (
  SELECT
    expense_id,
    SUM(GREATEST(net_amount, 0)) AS total_surplus
  FROM participant_nets
  GROUP BY expense_id
),
directed_expense_debts AS (
  SELECT
    d.user_id AS debtor_id,
    c.user_id AS creditor_id,
    ROUND(ABS(d.net_amount) * (c.net_amount / NULLIF(st.total_surplus, 0)), 2) AS amount
  FROM participant_nets d
  JOIN participant_nets c ON c.expense_id = d.expense_id
  JOIN expense_surplus_totals st ON st.expense_id = d.expense_id
  WHERE d.net_amount < -0.005
    AND c.net_amount > 0.005
    AND d.user_id != c.user_id
    AND st.total_surplus > 0
),
directed_settlements AS (
  SELECT
    s.payer_id,
    s.payee_id,
    s.amount
  FROM public.settlements s
  WHERE s.status = 'confirmed'
),
pair_ledger AS (
  SELECT
    LEAST(debtor_id, creditor_id) AS u1,
    GREATEST(debtor_id, creditor_id) AS u2,
    SUM(CASE WHEN debtor_id < creditor_id THEN amount ELSE -amount END) AS signed_u1_owes_u2
  FROM (
    SELECT debtor_id, creditor_id, amount FROM directed_expense_debts
    UNION ALL
    -- A confirmed settlement where payer paid payee reduces (payer owes payee), i.e., opposite direction debt
    SELECT payee_id AS debtor_id, payer_id AS creditor_id, amount FROM directed_settlements
  ) flows
  GROUP BY LEAST(debtor_id, creditor_id), GREATEST(debtor_id, creditor_id)
)
SELECT
  CASE WHEN signed_u1_owes_u2 > 0 THEN u1 ELSE u2 END AS debtor_id,
  CASE WHEN signed_u1_owes_u2 > 0 THEN u2 ELSE u1 END AS creditor_id,
  ABS(ROUND(signed_u1_owes_u2, 2)) AS net_balance
FROM pair_ledger
WHERE ABS(signed_u1_owes_u2) > 0.01;

GRANT SELECT ON public.user_balances TO authenticated;

-- ============================================================
-- 6. Harden Notification Triggers + Fix Reopened Requests & Action URLs
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_friend_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'pending' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'pending') THEN
    INSERT INTO public.notifications (user_id, type, title, body, data, action_url)
    VALUES (
      NEW.addressee_id,
      'friend_request_received',
      'New Friend Request',
      COALESCE((SELECT COALESCE(display_name, full_name, username, 'Someone') FROM public.profiles WHERE id = NEW.requester_id), 'Someone') || ' wants to connect',
      jsonb_build_object('friendship_id', NEW.id, 'requester_id', NEW.requester_id),
      '/friends'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_friend_request ON public.friendships;
CREATE TRIGGER on_friend_request
  AFTER INSERT OR UPDATE ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.notify_friend_request();

CREATE OR REPLACE FUNCTION public.notify_friend_accepted()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'accepted' AND OLD.status = 'pending' THEN
    INSERT INTO public.notifications (user_id, type, title, body, data, action_url)
    VALUES (
      NEW.requester_id,
      'friend_request_accepted',
      'Friend Request Accepted',
      COALESCE((SELECT COALESCE(display_name, full_name, username, 'Your friend') FROM public.profiles WHERE id = NEW.addressee_id), 'Your friend') || ' accepted your friend request',
      jsonb_build_object('friendship_id', NEW.id, 'friend_id', NEW.addressee_id),
      '/friends'
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_settlement()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_name TEXT;
  target_user UUID;
BEGIN
  target_user := CASE WHEN NEW.payee_id = auth.uid() THEN NEW.payer_id ELSE NEW.payee_id END;
  actor_name := COALESCE(
    (SELECT COALESCE(display_name, full_name, username, 'Someone') FROM public.profiles WHERE id = COALESCE(auth.uid(), NEW.payer_id)),
    'Someone'
  );

  INSERT INTO public.notifications (user_id, type, title, body, data, action_url)
  VALUES (
    target_user,
    'settlement_confirmed',
    'Settlement Recorded',
    actor_name || ' recorded a ' || COALESCE(NEW.currency, 'INR') || ' ' || NEW.amount::TEXT || ' settlement',
    jsonb_build_object('settlement_id', NEW.id, 'amount', NEW.amount, 'currency', COALESCE(NEW.currency, 'INR')),
    '/history?tab=settlements'
  );
  RETURN NEW;
END;
$$;
