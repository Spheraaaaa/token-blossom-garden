-- Real bids: every bid is placed by a user and backed by funds reserved from that user's balance.
--
--   place_bid    the bid amount is debited from the bidder's balance (the reserve)
--   cancel_bid   the bidder withdraws the bid, the reserve returns to their balance
--   decline_bid  the NFT owner rejects the bid, the reserve returns to the bidder
--   accept_bid   the reserve becomes the payment: the seller is credited (held for 15 days)
--                and the NFT moves to the bidder
--
-- Whenever an NFT changes owner, is unlisted or is deleted, the bids left on it are refunded.
-- Bids can only be written through these functions, never directly from the client.

-- 1. Schema ------------------------------------------------------------------------------------

ALTER TABLE public.nft_bids
  ADD COLUMN IF NOT EXISTS bidder_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

-- Bids created before this migration have no bidder and no funds behind them:
-- there is nobody to charge or refund, so they cannot be carried over.
DELETE FROM public.nft_bids WHERE bidder_id IS NULL;

ALTER TABLE public.nft_bids ALTER COLUMN bidder_id SET NOT NULL;

ALTER TABLE public.nft_bids DROP CONSTRAINT IF EXISTS nft_bids_amount_positive;
ALTER TABLE public.nft_bids ADD CONSTRAINT nft_bids_amount_positive CHECK (bid_amount > 0);

ALTER TABLE public.nft_bids DROP CONSTRAINT IF EXISTS nft_bids_one_per_bidder;
ALTER TABLE public.nft_bids ADD CONSTRAINT nft_bids_one_per_bidder UNIQUE (nft_id, bidder_id);

CREATE INDEX IF NOT EXISTS nft_bids_bidder_id_idx ON public.nft_bids (bidder_id);

-- 2. Access ------------------------------------------------------------------------------------

ALTER TABLE public.nft_bids ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view relevant bids" ON public.nft_bids;
DROP POLICY IF EXISTS "Authenticated users can create bids" ON public.nft_bids;
DROP POLICY IF EXISTS "NFT owners can delete bids" ON public.nft_bids;
DROP POLICY IF EXISTS "Owners and bidders can view bids" ON public.nft_bids;

CREATE POLICY "Owners and bidders can view bids" ON public.nft_bids
  FOR SELECT USING (
    bidder_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.nfts
      WHERE nfts.id = nft_bids.nft_id
        AND nfts.owner_id = auth.uid()
    )
  );

-- A row written directly would be a bid with no reserve (insert) or a reserve lost (delete).
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.nft_bids FROM anon, authenticated;

-- 3. place_bid ---------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.place_bid(p_nft_id uuid, p_amount numeric)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_amount numeric := round(p_amount, 8);
  v_owner_id uuid;
  v_for_sale boolean;
  v_balance numeric;
  v_login text;
  v_verified boolean;
  v_blocked boolean;
  v_bid_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Authentication required');
  END IF;

  IF p_nft_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Invalid NFT ID');
  END IF;

  IF v_amount IS NULL OR v_amount <= 0 OR v_amount > 1000000 THEN
    RETURN json_build_object('success', false, 'message', 'Invalid bid amount');
  END IF;

  -- The lock keeps the NFT from changing owner while the bid is being placed
  SELECT owner_id, COALESCE(for_sale, false)
  INTO v_owner_id, v_for_sale
  FROM public.nfts
  WHERE id = p_nft_id
  FOR SHARE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'NFT not found');
  END IF;

  IF v_owner_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'This NFT has no seller to accept a bid. It can only be purchased directly');
  END IF;

  IF v_owner_id = v_user_id THEN
    RETURN json_build_object('success', false, 'message', 'You cannot bid on your own NFT');
  END IF;

  IF NOT v_for_sale THEN
    RETURN json_build_object('success', false, 'message', 'This NFT is not listed for sale');
  END IF;

  -- The lock makes the balance check and the debit one step
  SELECT COALESCE(balance, 0), login, COALESCE(verified, false), COALESCE(is_blocked, false)
  INTO v_balance, v_login, v_verified, v_blocked
  FROM public.profiles
  WHERE user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'Profile not found');
  END IF;

  IF v_blocked THEN
    RETURN json_build_object('success', false, 'message', 'Your account is blocked');
  END IF;

  IF EXISTS (SELECT 1 FROM public.nft_bids WHERE nft_id = p_nft_id AND bidder_id = v_user_id) THEN
    RETURN json_build_object('success', false, 'message', 'You already have a bid on this NFT. Cancel it to place a new one');
  END IF;

  IF v_balance < v_amount THEN
    RETURN json_build_object('success', false, 'message', 'Insufficient balance');
  END IF;

  UPDATE public.profiles
  SET balance = COALESCE(balance, 0) - v_amount
  WHERE user_id = v_user_id;

  INSERT INTO public.nft_bids (nft_id, bidder_id, bidder_address, bid_amount, verified)
  VALUES (p_nft_id, v_user_id, COALESCE(NULLIF(v_login, ''), 'user'), v_amount, v_verified)
  RETURNING id INTO v_bid_id;

  RETURN json_build_object(
    'success', true,
    'message', 'Bid placed. The amount is reserved from your balance',
    'bid_id', v_bid_id,
    'amount', v_amount
  );
END;
$function$;

-- 4. cancel_bid --------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.cancel_bid(p_bid_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_amount numeric;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Authentication required');
  END IF;

  IF p_bid_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Invalid bid ID');
  END IF;

  DELETE FROM public.nft_bids
  WHERE id = p_bid_id AND bidder_id = v_user_id
  RETURNING bid_amount INTO v_amount;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'Bid not found');
  END IF;

  UPDATE public.profiles
  SET balance = COALESCE(balance, 0) + v_amount
  WHERE user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile of bidder % not found, bid % left untouched', v_user_id, p_bid_id;
  END IF;

  RETURN json_build_object(
    'success', true,
    'message', 'Bid cancelled. The reserved amount is back on your balance',
    'amount', v_amount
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
  v_bidder_id uuid;
  v_amount numeric;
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
  WHERE b.id = decline_bid.bid_id AND b.nft_id = v_nft_id
  RETURNING b.bidder_id, b.bid_amount INTO v_bidder_id, v_amount;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'Bid not found');
  END IF;

  UPDATE public.profiles
  SET balance = COALESCE(balance, 0) + v_amount
  WHERE user_id = v_bidder_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile of bidder % not found, bid % left untouched', v_bidder_id, decline_bid.bid_id;
  END IF;

  RETURN json_build_object(
    'success', true,
    'message', 'Bid declined. The reserved amount was returned to the bidder'
  );
END;
$function$;

-- 6. accept_bid --------------------------------------------------------------------------------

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
  v_bidder_id uuid;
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

  -- Taking the bid row out is what turns its reserve into the payment.
  -- If the bidder cancelled a moment ago, the row is gone and nothing is sold.
  DELETE FROM public.nft_bids b
  WHERE b.id = accept_bid.bid_id AND b.nft_id = v_nft_id
  RETURNING b.bidder_id, b.bid_amount INTO v_bidder_id, v_bid_amount;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'This bid is no longer available');
  END IF;

  IF v_bidder_id = v_user_id THEN
    RAISE EXCEPTION 'Bid % belongs to the owner of the NFT', accept_bid.bid_id;
  END IF;

  v_seller_receives := v_bid_amount * (1 - v_platform_fee_percent / 100);

  UPDATE public.profiles
  SET frozen_balance = COALESCE(frozen_balance, 0) + v_seller_receives
  WHERE user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile of seller % not found', v_user_id;
  END IF;

  -- The ownership change also refunds every other bid on this NFT (see the trigger below)
  UPDATE public.nfts
  SET owner_id = v_bidder_id, for_sale = false
  WHERE id = v_nft_id;

  INSERT INTO public.transactions (user_id, type, amount, status, item, frozen_until, is_frozen, currency_type)
  VALUES (v_user_id, 'sale', v_seller_receives, 'completed', v_nft_id::text, v_frozen_until, true, v_currency_type);

  INSERT INTO public.transactions (user_id, type, amount, status, item, currency_type)
  VALUES (v_bidder_id, 'purchase', v_bid_amount, 'completed', v_nft_id::text, v_currency_type);

  RETURN json_build_object(
    'success', true,
    'message', 'Bid accepted successfully',
    'amount', v_bid_amount,
    'seller_receives', v_seller_receives
  );
END;
$function$;

-- 7. Refund of the bids left on an NFT ---------------------------------------------------------

CREATE OR REPLACE FUNCTION public.refund_bids_on_nft_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_bid record;
BEGIN
  FOR v_bid IN
    DELETE FROM public.nft_bids
    WHERE nft_id = OLD.id
    RETURNING bidder_id, bid_amount
  LOOP
    UPDATE public.profiles
    SET balance = COALESCE(balance, 0) + v_bid.bid_amount
    WHERE user_id = v_bid.bidder_id;
  END LOOP;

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

-- 8. Who may call what -------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.place_bid(uuid, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_bid(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.accept_bid(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.decline_bid(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.refund_bids_on_nft_change() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.place_bid(uuid, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_bid(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_bid(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decline_bid(uuid) TO authenticated;

-- Make the API pick up the new functions right away
NOTIFY pgrst, 'reload schema';
