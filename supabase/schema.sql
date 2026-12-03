-- DROP EXISTING NEW TABLES (If re-running)
DROP TABLE IF EXISTS public.notifications CASCADE;
DROP TABLE IF EXISTS public.settlements CASCADE;
DROP TABLE IF EXISTS public.expense_participants CASCADE;
DROP TABLE IF EXISTS public.expenses CASCADE;
DROP TABLE IF EXISTS public.friendships CASCADE;
DROP TABLE IF EXISTS public.categories CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

-- DROP EXISTING OLD TABLES (Legacy)
DROP TABLE IF EXISTS public.expense_splits CASCADE;
DROP TABLE IF EXISTS public.friends CASCADE;

-- ============================================================
-- Migration 001: Extensions & Utility Functions
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- Migration 002: Profiles Table + Auth Trigger
-- ============================================================

CREATE TABLE public.profiles (
    id            UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email         TEXT UNIQUE,
    username      TEXT UNIQUE,
    full_name     TEXT,
    display_name  TEXT,
    avatar_url    TEXT,
    phone         TEXT,
    currency      TEXT NOT NULL DEFAULT 'INR',
    timezone      TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    is_active     BOOLEAN NOT NULL DEFAULT true,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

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
        regexp_replace(lower(COALESCE(split_part(NEW.email, '@', 1), 'user')), '[^a-z0-9_]', '', 'g'),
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

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE INDEX idx_profiles_email ON public.profiles USING btree (email);
CREATE INDEX idx_profiles_email_trgm ON public.profiles USING gin (email gin_trgm_ops);
CREATE INDEX idx_profiles_display_name_trgm ON public.profiles USING gin (display_name gin_trgm_ops);

-- ============================================================
-- Migration 003: Categories Table + Seed Data
-- ============================================================

CREATE TABLE public.categories (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        TEXT NOT NULL,
    slug        TEXT NOT NULL,
    icon        TEXT,
    color       TEXT,
    is_system   BOOLEAN NOT NULL DEFAULT false,
    created_by  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT categories_system_or_user CHECK (
        (is_system = true AND created_by IS NULL) OR
        (is_system = false AND created_by IS NOT NULL)
    )
);

CREATE UNIQUE INDEX idx_categories_system_slug ON public.categories (slug) WHERE is_system = true;
CREATE UNIQUE INDEX idx_categories_user_slug ON public.categories (created_by, slug) WHERE is_system = false;

INSERT INTO public.categories (name, slug, icon, color, is_system) VALUES
    ('Food & Drinks',     'food',          'UtensilsCrossed', '#FF6B6B', true),
    ('Transport',         'transport',     'Car',             '#4ECDC4', true),
    ('Shopping',          'shopping',      'ShoppingBag',     '#45B7D1', true),
    ('Entertainment',     'entertainment', 'Film',            '#96CEB4', true),
    ('Bills & Utilities', 'bills',         'Zap',             '#FFEAA7', true),
    ('Rent',              'rent',          'Home',            '#DDA0DD', true),
    ('Health',            'health',        'Heart',           '#FF6348', true),
    ('Education',         'education',     'GraduationCap',   '#7B68EE', true),
    ('Travel',            'travel',        'Plane',           '#00CEC9', true),
    ('Subscriptions',     'subscriptions', 'CreditCard',      '#FD79A8', true),
    ('Other',             'other',         'MoreHorizontal',  '#636E72', true);

-- ============================================================
-- Migration 004: Friendships Table
-- ============================================================

CREATE TYPE public.friendship_status AS ENUM ('pending', 'accepted', 'rejected', 'blocked');

CREATE TABLE public.friendships (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    addressee_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status        public.friendship_status NOT NULL DEFAULT 'pending',
    blocked_by    UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT friendships_no_self CHECK (requester_id != addressee_id)
);

CREATE TABLE public.friend_invites (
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

-- Note: Cannot use UNIQUE() directly with expressions in CREATE TABLE. Use UNIQUE INDEX instead:
CREATE UNIQUE INDEX friendships_unique_pair_idx ON public.friendships (
    LEAST(requester_id, addressee_id),
    GREATEST(requester_id, addressee_id)
);

CREATE TRIGGER friendships_updated_at
    BEFORE UPDATE ON public.friendships
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_friendships_requester ON public.friendships (requester_id, status);
CREATE INDEX idx_friendships_addressee ON public.friendships (addressee_id, status);
CREATE INDEX idx_friendships_status ON public.friendships (status);

-- ============================================================
-- Migration 005: Expenses Table
-- ============================================================

CREATE TYPE public.split_type AS ENUM ('equal', 'percentage', 'custom');

CREATE TABLE public.expenses (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by   UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    group_id     UUID,  
    category_id  UUID NOT NULL REFERENCES public.categories(id),
    title        TEXT NOT NULL,
    description  TEXT,
    amount       NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    currency     TEXT NOT NULL DEFAULT 'INR',
    date         DATE NOT NULL,
    split_type   public.split_type NOT NULL DEFAULT 'equal',
    is_recurring BOOLEAN NOT NULL DEFAULT false,
    recurring_id UUID,  
    is_deleted   BOOLEAN NOT NULL DEFAULT false,
    deleted_at   TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER expenses_updated_at
    BEFORE UPDATE ON public.expenses
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_expenses_created_by ON public.expenses (created_by) WHERE is_deleted = false;
CREATE INDEX idx_expenses_category ON public.expenses (category_id);
CREATE INDEX idx_expenses_date ON public.expenses (date DESC);
CREATE INDEX idx_expenses_date_user ON public.expenses (created_by, date DESC) WHERE is_deleted = false;

-- ============================================================
-- Migration 006: Expense Participants Table
-- ============================================================

CREATE TABLE public.expense_participants (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    expense_id    UUID NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
    user_id       UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    amount_paid   NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
    amount_owed   NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (amount_owed >= 0),
    percentage    NUMERIC(5,2),  
    is_settled    BOOLEAN NOT NULL DEFAULT false,
    settled_at    TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(expense_id, user_id)
);

CREATE TRIGGER expense_participants_updated_at
    BEFORE UPDATE ON public.expense_participants
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_expense_participants_user ON public.expense_participants (user_id);
CREATE INDEX idx_expense_participants_expense ON public.expense_participants (expense_id);
CREATE INDEX idx_expense_participants_unsettled ON public.expense_participants (user_id) WHERE is_settled = false;

-- ============================================================
-- Migration 007: Settlements Table
-- ============================================================

CREATE TYPE public.settlement_status AS ENUM ('pending', 'confirmed', 'rejected');

CREATE TABLE public.settlements (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payer_id      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    payee_id      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    recorded_by   UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    group_id      UUID,  
    amount        NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    currency      TEXT NOT NULL DEFAULT 'INR',
    status        public.settlement_status NOT NULL DEFAULT 'pending',
    note          TEXT,
    settled_at    DATE NOT NULL DEFAULT CURRENT_DATE,
    confirmed_at  TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT settlements_no_self CHECK (payer_id != payee_id)
);

CREATE TRIGGER settlements_updated_at
    BEFORE UPDATE ON public.settlements
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_settlements_payer ON public.settlements (payer_id);
CREATE INDEX idx_settlements_payee ON public.settlements (payee_id);
CREATE INDEX idx_settlements_status ON public.settlements (status);

-- ============================================================
-- Migration 008: Notifications Table
-- ============================================================

CREATE TYPE public.notification_type AS ENUM (
    'friend_request_received',
    'friend_request_accepted',
    'expense_added',
    'expense_updated',
    'settlement_requested',
    'settlement_confirmed',
    'group_invitation',
    'group_expense_added',
    'payment_reminder',
    'monthly_report',
    'recurring_expense_generated',
    'system'
);

CREATE TABLE public.notifications (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    type            public.notification_type NOT NULL,
    title           TEXT NOT NULL,
    body            TEXT,
    data            JSONB NOT NULL DEFAULT '{}',
    is_read         BOOLEAN NOT NULL DEFAULT false,
    read_at         TIMESTAMPTZ,
    action_url      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_unread ON public.notifications (user_id, created_at DESC)
    WHERE is_read = false;
CREATE INDEX idx_notifications_user_all ON public.notifications (user_id, created_at DESC);

-- ============================================================
-- Migration 009: Row Level Security Policies (Phase 1)
-- ============================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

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

CREATE POLICY "Users can insert own profile"
    ON public.profiles FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update own profile"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view system categories"
    ON public.categories FOR SELECT
    TO authenticated
    USING (is_system = true OR created_by = auth.uid());

CREATE POLICY "Users can create custom categories"
    ON public.categories FOR INSERT
    TO authenticated
    WITH CHECK (created_by = auth.uid() AND is_system = false);

CREATE POLICY "Users can update own categories"
    ON public.categories FOR UPDATE
    TO authenticated
    USING (created_by = auth.uid() AND is_system = false);

CREATE POLICY "Users can delete own categories"
    ON public.categories FOR DELETE
    TO authenticated
    USING (created_by = auth.uid() AND is_system = false);

ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own friendships"
    ON public.friendships FOR SELECT
    TO authenticated
    USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

CREATE POLICY "Users can send friend requests"
    ON public.friendships FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = requester_id AND status = 'pending');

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

CREATE POLICY "Users can remove friendships"
    ON public.friendships FOR DELETE
    TO authenticated
    USING (
        (auth.uid() = requester_id OR auth.uid() = addressee_id)
        AND (status != 'blocked' OR blocked_by = auth.uid())
    );

ALTER TABLE public.friend_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own friend invites"
    ON public.friend_invites FOR ALL
    TO authenticated
    USING (inviter_id = auth.uid())
    WITH CHECK (inviter_id = auth.uid());

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- Security definer functions to break RLS dependency graph loops
CREATE OR REPLACE FUNCTION public.is_expense_participant(check_expense_id UUID)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.expense_participants 
        WHERE expense_id = check_expense_id AND user_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.is_expense_creator(check_expense_id UUID)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.expenses 
        WHERE id = check_expense_id AND created_by = auth.uid()
    );
$$;

CREATE POLICY "Users can view relevant expenses"
    ON public.expenses FOR SELECT
    TO authenticated
    USING (
        created_by = auth.uid()
        OR public.is_expense_participant(id)
        OR (group_id IS NOT NULL AND public.is_group_member(group_id))
    );

CREATE POLICY "Users can create expenses"
    ON public.expenses FOR INSERT
    TO authenticated
    WITH CHECK (
        created_by = auth.uid()
        AND (group_id IS NULL OR public.is_group_member(group_id))
    );

CREATE POLICY "Creators can update expenses"
    ON public.expenses FOR UPDATE
    TO authenticated
    USING (created_by = auth.uid());

CREATE POLICY "Creators can delete expenses"
    ON public.expenses FOR DELETE
    TO authenticated
    USING (created_by = auth.uid());

ALTER TABLE public.expense_participants ENABLE ROW LEVEL SECURITY;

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

CREATE POLICY "Expense creators update participants"
    ON public.expense_participants FOR UPDATE
    TO authenticated
    USING (public.is_expense_creator(expense_id));

CREATE POLICY "Expense creators delete participants"
    ON public.expense_participants FOR DELETE
    TO authenticated
    USING (public.is_expense_creator(expense_id));

ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own settlements"
    ON public.settlements FOR SELECT
    TO authenticated
    USING (
        payer_id = auth.uid()
        OR payee_id = auth.uid()
        OR (group_id IS NOT NULL AND public.is_group_member(group_id))
    );

CREATE POLICY "Users can create settlements"
    ON public.settlements FOR INSERT
    TO authenticated
    WITH CHECK (
        (payer_id = auth.uid() OR payee_id = auth.uid())
        AND (group_id IS NULL OR public.is_group_member(group_id))
    );

CREATE POLICY "Users can update own settlements"
    ON public.settlements FOR UPDATE
    TO authenticated
    USING (payee_id = auth.uid() OR payer_id = auth.uid());

CREATE POLICY "Users can delete own settlements"
    ON public.settlements FOR DELETE
    TO authenticated
    USING (recorded_by = auth.uid() OR payer_id = auth.uid() OR payee_id = auth.uid());

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own notifications"
    ON public.notifications FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

CREATE POLICY "Users can update own notifications"
    ON public.notifications FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid());

-- ============================================================
-- Migration 010: Database Views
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
    SELECT payer_id, payee_id, amount
    FROM public.settlements
    WHERE status = 'confirmed'
),
pair_ledger AS (
    SELECT
        LEAST(debtor_id, creditor_id) AS u1,
        GREATEST(debtor_id, creditor_id) AS u2,
        SUM(CASE WHEN debtor_id < creditor_id THEN amount ELSE -amount END) AS signed_u1_owes_u2
    FROM (
        SELECT debtor_id, creditor_id, amount FROM directed_expense_debts
        UNION ALL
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

-- ============================================================
-- Migration 011: Database Triggers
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

CREATE TRIGGER on_friend_request
    AFTER INSERT OR UPDATE ON public.friendships
    FOR EACH ROW
    EXECUTE FUNCTION public.notify_friend_request();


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
            COALESCE((SELECT COALESCE(display_name, full_name, username, 'Your friend') FROM public.profiles WHERE id = NEW.addressee_id), 'Your friend') || ' accepted your request',
            jsonb_build_object('friendship_id', NEW.id, 'addressee_id', NEW.addressee_id),
            '/friends'
        );
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_friend_accepted
    AFTER UPDATE ON public.friendships
    FOR EACH ROW
    EXECUTE FUNCTION public.notify_friend_accepted();


CREATE OR REPLACE FUNCTION public.notify_settlement()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    target_user UUID;
BEGIN
    target_user := CASE WHEN NEW.payee_id = auth.uid() THEN NEW.payer_id ELSE NEW.payee_id END;
    INSERT INTO public.notifications (user_id, type, title, body, data, action_url)
    VALUES (
        target_user,
        'settlement_confirmed',
        'Settlement Recorded',
        COALESCE((SELECT COALESCE(display_name, full_name, username, 'Someone') FROM public.profiles WHERE id = COALESCE(auth.uid(), NEW.payer_id)), 'Someone')
            || ' recorded a ' || COALESCE(NEW.currency, 'INR') || ' ' || NEW.amount::TEXT || ' settlement',
        jsonb_build_object('settlement_id', NEW.id, 'payer_id', NEW.payer_id, 'amount', NEW.amount),
        '/history?tab=settlements'
    );
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_settlement_created
    AFTER INSERT ON public.settlements
    FOR EACH ROW
    EXECUTE FUNCTION public.notify_settlement();

-- ============================================================
-- Migration 012: Privacy-Preserving Exact Contact Lookup & Invites
-- ============================================================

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
            WHEN length(clean_digits) >= 7 AND p.phone IS NOT NULL THEN 'phone'
            ELSE 'username'
        END AS matched_by
    FROM public.profiles p
    WHERE p.id != auth.uid()
      AND p.is_active = true
      AND NOT EXISTS (
          SELECT 1 FROM public.friendships f
          WHERE f.status = 'blocked'
            AND ((f.requester_id = auth.uid() AND f.addressee_id = p.id) OR (f.addressee_id = auth.uid() AND f.requester_id = p.id))
      )
      AND (
          (p.email IS NOT NULL AND position('@' IN clean_text) > 1 AND lower(p.email) = clean_text)
          OR (
              length(clean_digits) >= 7 AND p.phone IS NOT NULL AND regexp_replace(p.phone, '[^0-9]', '', 'g') != ''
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
    SELECT l.id, NULL::TEXT AS email, l.username, l.full_name, l.display_name, l.avatar_url
    FROM public.lookup_user_for_friend(search_term) l;
$$;


GRANT SELECT ON public.user_balances TO authenticated;

-- ============================================================
-- Migration 013: Groups and Invites (Trips)
-- ============================================================

CREATE TABLE public.groups (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name          TEXT NOT NULL,
    description   TEXT,
    cover_image   TEXT,
    created_by    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER groups_updated_at
    BEFORE UPDATE ON public.groups
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.group_members (
    group_id      UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    user_id       UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role          TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
    joined_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (group_id, user_id)
);

ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.group_invites (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id      UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    token         TEXT NOT NULL UNIQUE,
    created_by    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    expires_at    TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.group_invites ENABLE ROW LEVEL SECURITY;

-- Grant explicit permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.groups TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.group_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.group_invites TO authenticated;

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
      AND EXISTS (SELECT 1 FROM public.group_members WHERE group_id = target_group_id AND user_id = target_user_id)
    )
    OR EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'accepted'
        AND ((f.requester_id = auth.uid() AND f.addressee_id = target_user_id)
          OR (f.addressee_id = auth.uid() AND f.requester_id = target_user_id))
    );
$$;

-- Add RLS for groups
DROP POLICY IF EXISTS "Users can view groups they are members of" ON public.groups;
CREATE POLICY "Users can view groups they are members of"
    ON public.groups FOR SELECT
    TO authenticated
    USING (
      created_by = auth.uid() OR 
      EXISTS (
        SELECT 1 FROM public.group_members 
        WHERE group_id = id AND user_id = auth.uid()
      )
    );

DROP POLICY IF EXISTS "Users can create groups" ON public.groups;
CREATE POLICY "Users can create groups"
    ON public.groups FOR INSERT
    TO authenticated
    WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "Admins can update groups" ON public.groups;
CREATE POLICY "Admins can update groups"
    ON public.groups FOR UPDATE
    TO authenticated
    USING (public.is_group_admin(id));

DROP POLICY IF EXISTS "Admins can delete groups" ON public.groups;
CREATE POLICY "Admins can delete groups"
    ON public.groups FOR DELETE
    TO authenticated
    USING (public.is_group_admin(id));

-- Add RLS for group_members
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
            AND EXISTS (SELECT 1 FROM public.groups g WHERE g.id = group_id AND g.created_by = auth.uid())
        )
    );

DROP POLICY IF EXISTS "Admins can add/remove members" ON public.group_members;
CREATE POLICY "Admins can update group members"
    ON public.group_members FOR UPDATE
    TO authenticated
    USING (public.is_group_admin(group_id))
    WITH CHECK (public.is_group_admin(group_id));

CREATE POLICY "Users can leave or admins manage members"
    ON public.group_members FOR DELETE
    TO authenticated
    USING (user_id = auth.uid() OR public.is_group_admin(group_id));

-- Add RLS for group_invites
DROP POLICY IF EXISTS "Group members can view invites" ON public.group_invites;
CREATE POLICY "Admins can view invites"
    ON public.group_invites FOR SELECT
    TO authenticated
    USING (public.is_group_admin(group_id));

DROP POLICY IF EXISTS "Admins can create invites" ON public.group_invites;
CREATE POLICY "Admins can create invites"
    ON public.group_invites FOR INSERT
    TO authenticated
    WITH CHECK (created_by = auth.uid() AND public.is_group_admin(group_id));

CREATE POLICY "Admins can update invites"
    ON public.group_invites FOR UPDATE
    TO authenticated
    USING (public.is_group_admin(group_id))
    WITH CHECK (public.is_group_admin(group_id));

CREATE POLICY "Admins can revoke invites"
    ON public.group_invites FOR DELETE
    TO authenticated
    USING (public.is_group_admin(group_id));

CREATE OR REPLACE FUNCTION public.join_group_by_token(invite_token TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    target_group_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
    SELECT gi.group_id INTO target_group_id
    FROM public.group_invites gi
    WHERE gi.token = trim(COALESCE(invite_token, '')) AND gi.expires_at > now()
    LIMIT 1;
    IF target_group_id IS NULL THEN RAISE EXCEPTION 'Invalid or expired invite link.'; END IF;
    INSERT INTO public.group_members (group_id, user_id, role)
    VALUES (target_group_id, auth.uid(), 'member')
    ON CONFLICT (group_id, user_id) DO NOTHING;
    RETURN target_group_id;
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
    IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
    SELECT * INTO inv_row FROM public.friend_invites
    WHERE token = trim(COALESCE(invite_token, '')) AND status = 'pending' AND expires_at > now() LIMIT 1;
    IF inv_row.id IS NULL THEN RAISE EXCEPTION 'Invalid or expired friend invite link.'; END IF;
    IF inv_row.inviter_id = auth.uid() THEN RETURN inv_row.inviter_id; END IF;
    SELECT * INTO existing_row FROM public.friendships
    WHERE (requester_id = inv_row.inviter_id AND addressee_id = auth.uid())
       OR (requester_id = auth.uid() AND addressee_id = inv_row.inviter_id) LIMIT 1;
    IF existing_row.id IS NOT NULL THEN
        IF existing_row.status = 'blocked' THEN RAISE EXCEPTION 'Cannot accept invite due to block status.'; END IF;
        UPDATE public.friendships SET status = 'accepted' WHERE id = existing_row.id;
    ELSE
        INSERT INTO public.friendships (requester_id, addressee_id, status) VALUES (inv_row.inviter_id, auth.uid(), 'accepted');
    END IF;
    UPDATE public.friend_invites SET status = 'accepted', accepted_by = auth.uid() WHERE id = inv_row.id;
    RETURN inv_row.inviter_id;
END;
$$;

-- Also foreign keys for group_id were already present in expenses and settlements, but just loosely typed.
-- Let's add the explicit foreign key constraints.
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'expenses_group_id_fkey') THEN
        ALTER TABLE public.expenses ADD CONSTRAINT expenses_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE SET NULL;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'settlements_group_id_fkey') THEN
        ALTER TABLE public.settlements ADD CONSTRAINT settlements_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE SET NULL;
    END IF;
END $$;
