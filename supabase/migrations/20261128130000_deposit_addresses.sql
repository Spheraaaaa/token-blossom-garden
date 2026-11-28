-- Deposit addresses are handed out by the database instead of being fixed in the site's code.
--
-- A row with user_id NULL is the default for its network: every account receives it
-- unless the account has a row of its own. For now only the two defaults exist, the
-- same addresses the site used before, so nothing changes for users. To give one
-- account its own address later, add a row with that user_id in the dashboard.
--
-- Safe to run more than once.

-- 1. Table -------------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.deposit_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  network text NOT NULL,
  user_id uuid REFERENCES auth.users (id) ON DELETE CASCADE,
  address text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT deposit_addresses_network_known CHECK (network IN ('eth', 'trc20')),
  -- A mistyped address loses the transfer, so the shape is checked here
  CONSTRAINT deposit_addresses_address_format CHECK (
    (network = 'eth' AND address ~ '^0x[0-9a-fA-F]{40}$')
    OR (network = 'trc20' AND address ~ '^T[1-9A-HJ-NP-Za-km-z]{33}$')
  )
);

-- One default per network, one personal address per network and account
CREATE UNIQUE INDEX IF NOT EXISTS deposit_addresses_default_per_network
  ON public.deposit_addresses (network)
  WHERE user_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS deposit_addresses_one_per_user
  ON public.deposit_addresses (network, user_id)
  WHERE user_id IS NOT NULL;

-- 2. The defaults ------------------------------------------------------------------------------

INSERT INTO public.deposit_addresses (network, user_id, address)
VALUES
  ('eth', NULL, '0x90c415f420Bb6E8deDd66DFF7aBd31728773373E'),
  ('trc20', NULL, 'TEKFP6xskYUdzz5cKDSSMXE9YWYPXcikXF')
ON CONFLICT (network) WHERE user_id IS NULL DO NOTHING;

-- 3. Access ------------------------------------------------------------------------------------
-- The site never reads the table itself, only the function below. Rows are managed
-- in the Supabase dashboard.

ALTER TABLE public.deposit_addresses ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.deposit_addresses FROM anon, authenticated;

-- 4. get_deposit_addresses ---------------------------------------------------------------------
-- One row per network for the caller: their own address if they have one, else the default.

CREATE OR REPLACE FUNCTION public.get_deposit_addresses()
 RETURNS TABLE (network text, address text)
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path = public
AS $function$
  SELECT DISTINCT ON (d.network) d.network, d.address
  FROM public.deposit_addresses d
  WHERE d.user_id IS NULL OR d.user_id = auth.uid()
  ORDER BY d.network, (d.user_id IS NULL);
$function$;

REVOKE ALL ON FUNCTION public.get_deposit_addresses() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_deposit_addresses() TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
