-- Release of held funds: when the hold period of a sale ends, its amount moves
-- from the seller's hold balance to the available balance. Exactly once.
--
-- Before this migration there were two release paths that disagreed:
--   * process_frozen_balances moved the money itself and then cleared frozen_until,
--     which fired the unfreeze_balances trigger and credited the balance a second time;
--   * process_expired_frozen_transactions relied on the trigger alone, which credited
--     the balance but never reduced the hold balance.
--
-- Now the trigger is the only place where the money moves, and every entry point
-- (background job, the wallet opening, the old function names) only marks the
-- matured transactions as released.

-- 1. Balances are numbers, never NULL --------------------------------------------------------
-- NULL + amount is NULL, so a credit to a NULL balance was silently lost.

UPDATE public.profiles
SET balance = COALESCE(balance, 0),
    usdt_balance = COALESCE(usdt_balance, 0),
    frozen_balance = COALESCE(frozen_balance, 0),
    frozen_usdt_balance = COALESCE(frozen_usdt_balance, 0)
WHERE balance IS NULL
   OR usdt_balance IS NULL
   OR frozen_balance IS NULL
   OR frozen_usdt_balance IS NULL;

ALTER TABLE public.profiles
  ALTER COLUMN balance SET DEFAULT 0,
  ALTER COLUMN usdt_balance SET DEFAULT 0,
  ALTER COLUMN frozen_balance SET DEFAULT 0,
  ALTER COLUMN frozen_usdt_balance SET DEFAULT 0;

-- 2. The release itself ------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.unfreeze_balances()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_currency text := COALESCE(OLD.currency_type, 'eth');
  v_held numeric;
  v_released numeric;
BEGIN
  -- Only a matured hold being cleared is a release
  IF OLD.frozen_until IS NULL
     OR OLD.frozen_until > NOW()
     OR NEW.frozen_until IS NOT NULL THEN
    RETURN NEW;
  END IF;

  IF v_currency = 'usdt' THEN
    SELECT COALESCE(frozen_usdt_balance, 0) INTO v_held
    FROM public.profiles
    WHERE user_id = OLD.user_id
    FOR UPDATE;
  ELSE
    SELECT COALESCE(frozen_balance, 0) INTO v_held
    FROM public.profiles
    WHERE user_id = OLD.user_id
    FOR UPDATE;
  END IF;

  -- The money moves from hold to available: never more than is actually held,
  -- so a release cannot create funds.
  v_released := GREATEST(LEAST(OLD.amount, COALESCE(v_held, 0)), 0);

  IF v_currency = 'usdt' THEN
    UPDATE public.profiles
    SET usdt_balance = COALESCE(usdt_balance, 0) + v_released,
        frozen_usdt_balance = COALESCE(frozen_usdt_balance, 0) - v_released
    WHERE user_id = OLD.user_id;
  ELSE
    UPDATE public.profiles
    SET balance = COALESCE(balance, 0) + v_released,
        frozen_balance = COALESCE(frozen_balance, 0) - v_released
    WHERE user_id = OLD.user_id;
  END IF;

  INSERT INTO public.transaction_logs (transaction_id, action, details, created_at, user_id)
  VALUES (
    OLD.id,
    'unfreeze',
    json_build_object('amount', OLD.amount, 'released', v_released, 'currency', v_currency),
    NOW(),
    OLD.user_id
  );

  -- The transaction is no longer on hold
  NEW.is_frozen := false;
  RETURN NEW;
END;
$function$;

-- Exactly one trigger may run the release, whatever it was called before
DO $$
DECLARE
  v_trigger record;
BEGIN
  FOR v_trigger IN
    SELECT tgname
    FROM pg_trigger
    WHERE tgrelid = 'public.transactions'::regclass
      AND NOT tgisinternal
      AND tgfoid = 'public.unfreeze_balances()'::regprocedure
  LOOP
    EXECUTE format('DROP TRIGGER %I ON public.transactions', v_trigger.tgname);
  END LOOP;
END;
$$;

CREATE TRIGGER unfrozen_balance_update
BEFORE UPDATE OF frozen_until ON public.transactions
FOR EACH ROW
EXECUTE FUNCTION public.unfreeze_balances();

-- 3. Entry points ------------------------------------------------------------------------------

-- Everything whose hold period has ended (background job)
CREATE OR REPLACE FUNCTION public.process_expired_frozen_transactions()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  affected_rows integer := 0;
BEGIN
  UPDATE public.transactions
  SET frozen_until = NULL
  WHERE frozen_until IS NOT NULL
    AND frozen_until <= NOW()
    AND status = 'completed';

  GET DIAGNOSTICS affected_rows = ROW_COUNT;

  RETURN affected_rows;
END;
$function$;

-- Kept under its old name for anything still scheduled to call it.
-- It used to move the money itself, which paid every release twice.
CREATE OR REPLACE FUNCTION public.process_frozen_balances()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
BEGIN
  PERFORM public.process_expired_frozen_transactions();
END;
$function$;

-- The signed-in user's own matured holds. The wallet calls this when it opens,
-- so the balance is right even if no background job is running.
CREATE OR REPLACE FUNCTION public.release_matured_holds()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_released integer := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Authentication required');
  END IF;

  UPDATE public.transactions
  SET frozen_until = NULL
  WHERE user_id = v_user_id
    AND frozen_until IS NOT NULL
    AND frozen_until <= NOW()
    AND status = 'completed';

  GET DIAGNOSTICS v_released = ROW_COUNT;

  RETURN json_build_object('success', true, 'released', v_released);
END;
$function$;

REVOKE ALL ON FUNCTION public.unfreeze_balances() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.process_expired_frozen_transactions() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.process_frozen_balances() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_matured_holds() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.release_matured_holds() TO authenticated;

-- 4. Background job ----------------------------------------------------------------------------
-- Runs only where pg_cron is enabled. Without it the release still happens when the wallet opens.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron is not enabled: held funds are released when the user opens the wallet. Enable pg_cron and run this block again for a background release.';
    RETURN;
  END IF;

  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'release-matured-holds';
  PERFORM cron.schedule(
    'release-matured-holds',
    '*/10 * * * *',
    'SELECT public.process_expired_frozen_transactions()'
  );
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Could not schedule the hold release job: %', SQLERRM;
END;
$$;

NOTIFY pgrst, 'reload schema';
