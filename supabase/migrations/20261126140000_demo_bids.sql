-- Demo bids: bids are sample rows added by the site's operator, not offers placed by users.
--
-- The site runs as a demonstration (every page says so). A bid has no bidder and no
-- money behind it: accepting one credits the seller's hold balance with demo funds
-- and returns the NFT to the catalogue. For that reason accepting works only while
-- public.is_demo_mode() is true, and the same function decides whether the site
-- shows its demo notice: the two cannot be switched apart.
--
-- This replaces the user-placed bids of 20261126120000_real_bids.sql.

-- 1. The demo switch ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_demo_mode()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path = public
AS $function$
  SELECT true;
$function$;

REVOKE ALL ON FUNCTION public.is_demo_mode() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_demo_mode() TO anon, authenticated;

-- 2. Schema ------------------------------------------------------------------------------------

-- Nobody places a bid any more, so there is nothing to place or cancel
DROP FUNCTION IF EXISTS public.place_bid(uuid, numeric);
DROP FUNCTION IF EXISTS public.cancel_bid(uuid);

-- CASCADE also removes what was built on the column: the access policy,
-- the one-bid-per-bidder constraint and the index.
ALTER TABLE public.nft_bids DROP COLUMN IF EXISTS bidder_id CASCADE;

ALTER TABLE public.nft_bids DROP CONSTRAINT IF EXISTS nft_bids_amount_positive;
ALTER TABLE public.nft_bids ADD CONSTRAINT nft_bids_amount_positive CHECK (bid_amount > 0);

-- 3. Access ------------------------------------------------------------------------------------

ALTER TABLE public.nft_bids ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners and bidders can view bids" ON public.nft_bids;
DROP POLICY IF EXISTS "Owners can view bids on their NFTs" ON public.nft_bids;

CREATE POLICY "Owners can view bids on their NFTs" ON public.nft_bids
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.nfts
      WHERE nfts.id = nft_bids.nft_id
        AND nfts.owner_id = auth.uid()
    )
  );

-- Rows are added in the Supabase dashboard; the site itself only reads them
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.nft_bids FROM anon, authenticated;

-- 4. accept_bid --------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.accept_bid(bid_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_nft_id uuid;
  v_owner_id uuid;
  v_bid_amount numeric;
  v_seller_receives numeric;
  v_platform_fee_percent numeric := 2.5;
  v_frozen_until timestamp := NOW() + INTERVAL '15 days';
  v_currency_type text := 'eth';
BEGIN
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Authentication required');
  END IF;

  IF accept_bid.bid_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Invalid bid ID');
  END IF;

  -- Nobody pays for a sample bid, so it may only turn into a balance on a site marked as a demo
  IF NOT public.is_demo_mode() THEN
    RETURN json_build_object('success', false, 'message', 'Sample bids can only be accepted while the site runs as a demo');
  END IF;

  SELECT b.nft_id INTO v_nft_id
  FROM public.nft_bids b
  WHERE b.id = accept_bid.bid_id;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'Bid not found');
  END IF;

  -- Lock the NFT first: one sale at a time, whether by bid or by direct purchase
  SELECT owner_id INTO v_owner_id
  FROM public.nfts
  WHERE id = v_nft_id
  FOR UPDATE;

  IF v_owner_id IS DISTINCT FROM v_user_id THEN
    RETURN json_build_object('success', false, 'message', 'You are not the owner of this NFT');
  END IF;

  DELETE FROM public.nft_bids b
  WHERE b.id = accept_bid.bid_id AND b.nft_id = v_nft_id
  RETURNING b.bid_amount INTO v_bid_amount;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'This bid is no longer available');
  END IF;

  v_seller_receives := v_bid_amount * (1 - v_platform_fee_percent / 100);

  UPDATE public.profiles
  SET frozen_balance = COALESCE(frozen_balance, 0) + v_seller_receives
  WHERE user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile of seller % not found', v_user_id;
  END IF;

  -- With no buyer account the NFT goes back to the catalogue.
  -- The ownership change also clears the other bids on it (see the trigger below).
  UPDATE public.nfts
  SET owner_id = NULL, for_sale = false
  WHERE id = v_nft_id;

  INSERT INTO public.transactions (user_id, type, amount, status, item, frozen_until, is_frozen, currency_type)
  VALUES (v_user_id, 'sale', v_seller_receives, 'completed', v_nft_id::text, v_frozen_until, true, v_currency_type);

  RETURN json_build_object(
    'success', true,
    'message', 'Bid accepted successfully',
    'amount', v_bid_amount,
    'seller_receives', v_seller_receives
  );
END;
$function$;

-- 5. decline_bid -------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.decline_bid(bid_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_nft_id uuid;
  v_owner_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Authentication required');
  END IF;

  IF decline_bid.bid_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Invalid bid ID');
  END IF;

  SELECT b.nft_id INTO v_nft_id
  FROM public.nft_bids b
  WHERE b.id = decline_bid.bid_id;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'Bid not found');
  END IF;

  SELECT owner_id INTO v_owner_id
  FROM public.nfts
  WHERE id = v_nft_id
  FOR SHARE;

  IF v_owner_id IS DISTINCT FROM v_user_id THEN
    RETURN json_build_object('success', false, 'message', 'You are not the owner of this NFT');
  END IF;

  DELETE FROM public.nft_bids b
  WHERE b.id = decline_bid.bid_id AND b.nft_id = v_nft_id;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'Bid not found');
  END IF;

  RETURN json_build_object('success', true, 'message', 'Bid declined');
END;
$function$;

-- 6. Bids do not outlive the listing they were made on -----------------------------------------
-- Same triggers as before; with no reserves there is nothing to return, the rows are removed.

CREATE OR REPLACE FUNCTION public.refund_bids_on_nft_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
BEGIN
  DELETE FROM public.nft_bids WHERE nft_id = OLD.id;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS refund_bids_on_nft_update ON public.nfts;
CREATE TRIGGER refund_bids_on_nft_update
AFTER UPDATE OF owner_id, for_sale ON public.nfts
FOR EACH ROW
WHEN (
  OLD.owner_id IS DISTINCT FROM NEW.owner_id
  OR (OLD.for_sale IS TRUE AND NEW.for_sale IS NOT TRUE)
)
EXECUTE FUNCTION public.refund_bids_on_nft_change();

DROP TRIGGER IF EXISTS refund_bids_on_nft_delete ON public.nfts;
CREATE TRIGGER refund_bids_on_nft_delete
BEFORE DELETE ON public.nfts
FOR EACH ROW
EXECUTE FUNCTION public.refund_bids_on_nft_change();

-- 7. Who may call what -------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.accept_bid(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.decline_bid(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.refund_bids_on_nft_change() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.accept_bid(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decline_bid(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
