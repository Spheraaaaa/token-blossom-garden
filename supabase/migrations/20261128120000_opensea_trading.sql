-- Trading items of OpenSea collections inside PureNFT (demo).
--
-- The Collections pages show real collections with OpenSea's market data. This lets a
-- signed-in visitor "buy" such an item with the balance they have on the site, make an
-- offer on one, and trade what they hold with other PureNFT users.
--
-- None of it touches the blockchain or OpenSea: PureNFT holds no such NFT and delivers
-- none. It is a simulation for a site that says on every page that it is a demo, so every
-- function below works only while public.is_demo_mode() is true (the same switch that
-- shows the notice). Do not lift that check: outside a demo this would be selling
-- things the site does not have.
--
-- A bought item is a row of public.nfts, so the profile, the sell pages, purchase_nft and
-- the bids on the owner's NFTs work with it unchanged. While PureNFT has an owner for an
-- item, the site shows PureNFT's state for it (not for sale, or listed at the owner's
-- price) instead of OpenSea's listing.
--
-- Known limit of the demo: the price of a first purchase is reported by the browser, which
-- read it from OpenSea. Before this handles anything of value the server must fetch that
-- price itself.

-- 1. Which OpenSea item an NFT row stands for -------------------------------------------------

ALTER TABLE public.nfts
  ADD COLUMN IF NOT EXISTS collection_slug text,
  ADD COLUMN IF NOT EXISTS contract_address text,
  ADD COLUMN IF NOT EXISTS token_id text;

-- One row per item: an item cannot be held twice
CREATE UNIQUE INDEX IF NOT EXISTS nfts_external_item_key
  ON public.nfts (lower(contract_address), token_id)
  WHERE contract_address IS NOT NULL;

CREATE INDEX IF NOT EXISTS nfts_collection_slug_idx
  ON public.nfts (collection_slug)
  WHERE collection_slug IS NOT NULL;

-- 2. Offers ------------------------------------------------------------------------------------
-- An offer reserves its amount: it leaves the bidder's balance when the offer is made and
-- comes back when the offer is cancelled, replaced, or the bidder gets the item another way.

CREATE TABLE IF NOT EXISTS public.item_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bidder_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  collection_slug text NOT NULL,
  contract_address text NOT NULL,
  token_id text NOT NULL,
  item_name text NOT NULL,
  item_image text,
  amount numeric NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled', 'accepted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS item_offers_one_active_per_bidder
  ON public.item_offers (bidder_id, lower(contract_address), token_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS item_offers_active_by_item
  ON public.item_offers (lower(contract_address), token_id)
  WHERE status = 'active';

ALTER TABLE public.item_offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Bidders can view their offers" ON public.item_offers;
CREATE POLICY "Bidders can view their offers" ON public.item_offers
  FOR SELECT USING (bidder_id = auth.uid());

-- Rows change only through the functions below
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.item_offers FROM anon, authenticated;

-- 3. What happened to an item on PureNFT -------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.item_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('purchase', 'sale', 'listing', 'unlisting', 'offer', 'offer_cancelled')),
  collection_slug text NOT NULL,
  contract_address text NOT NULL,
  token_id text NOT NULL,
  item_name text,
  item_image text,
  amount numeric,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS item_activity_by_item
  ON public.item_activity (lower(contract_address), token_id, created_at DESC);
CREATE INDEX IF NOT EXISTS item_activity_by_collection
  ON public.item_activity (collection_slug, created_at DESC);

-- No policies: the table is read through get_item_activity, which leaves out who did what
ALTER TABLE public.item_activity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.item_activity FROM anon, authenticated;

-- The log follows the nfts table itself, so every way an item changes hands or is listed
-- (first purchase, purchase_nft, accepting an offer or a bid, the sell pages) is recorded.
CREATE OR REPLACE FUNCTION public.log_external_item_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_kind text;
  v_refund record;
BEGIN
  IF NEW.contract_address IS NULL OR NEW.token_id IS NULL OR NEW.collection_slug IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_kind := CASE WHEN NEW.owner_id IS NOT NULL THEN 'purchase' END;
  ELSIF OLD.owner_id IS DISTINCT FROM NEW.owner_id THEN
    -- From nobody: bought at the OpenSea price. From a PureNFT owner: a sale between users.
    v_kind := CASE WHEN OLD.owner_id IS NULL THEN 'purchase' ELSE 'sale' END;
  ELSIF NEW.for_sale IS TRUE AND OLD.for_sale IS NOT TRUE THEN
    v_kind := 'listing';
  ELSIF OLD.for_sale IS TRUE AND NEW.for_sale IS NOT TRUE THEN
    v_kind := 'unlisting';
  END IF;

  IF v_kind IS NOT NULL THEN
    INSERT INTO public.item_activity (kind, collection_slug, contract_address, token_id, item_name, item_image, amount, actor_id)
    VALUES (v_kind, NEW.collection_slug, NEW.contract_address, NEW.token_id, NEW.name, NEW.image,
            CASE WHEN v_kind = 'unlisting' THEN NULL ELSE NEW.price END, NEW.owner_id);
  END IF;

  -- Whoever now holds the item no longer needs their own offer on it: the reserve goes back
  IF NEW.owner_id IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.owner_id IS DISTINCT FROM NEW.owner_id) THEN
    FOR v_refund IN
      UPDATE public.item_offers
      SET status = 'cancelled', closed_at = now()
      WHERE bidder_id = NEW.owner_id
        AND status = 'active'
        AND lower(contract_address) = lower(NEW.contract_address)
        AND token_id = NEW.token_id
      RETURNING amount
    LOOP
      UPDATE public.profiles
      SET balance = COALESCE(balance, 0) + v_refund.amount
      WHERE user_id = NEW.owner_id;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS log_external_item_change ON public.nfts;
CREATE TRIGGER log_external_item_change
AFTER INSERT OR UPDATE OF owner_id, for_sale ON public.nfts
FOR EACH ROW
EXECUTE FUNCTION public.log_external_item_change();

-- 4. Buying an item at its OpenSea price -------------------------------------------------------

CREATE OR REPLACE FUNCTION public.buy_opensea_item(
  p_collection_slug text,
  p_collection_name text,
  p_contract_address text,
  p_token_id text,
  p_name text,
  p_image text,
  p_price numeric
)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_balance numeric;
  v_nft_id uuid;
  v_owner_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Sign in to buy');
  END IF;

  -- Nothing is delivered for the payment, so it may only happen on a site marked as a demo
  IF NOT public.is_demo_mode() THEN
    RETURN json_build_object('success', false, 'message', 'Buying collection items works only while the site runs as a demo');
  END IF;

  IF p_collection_slug !~ '^[A-Za-z0-9_-]{1,120}$'
     OR p_contract_address !~ '^0x[0-9a-fA-F]{40}$'
     OR p_token_id !~ '^[0-9]{1,80}$'
     OR COALESCE(btrim(p_name), '') = ''
     OR COALESCE(p_image, '') !~ '^https://'
     OR p_price IS NULL OR p_price <= 0 OR p_price > 1000000 THEN
    RETURN json_build_object('success', false, 'message', 'This item cannot be bought: its details are incomplete');
  END IF;

  -- The item's row is locked first, the buyer's balance second: the same order everywhere
  SELECT id, owner_id INTO v_nft_id, v_owner_id
  FROM public.nfts
  WHERE lower(contract_address) = lower(p_contract_address) AND token_id = p_token_id
  FOR UPDATE;

  IF v_owner_id IS NOT NULL THEN
    RETURN json_build_object('success', false, 'message', 'This item already has an owner on PureNFT');
  END IF;

  SELECT balance INTO v_balance
  FROM public.profiles
  WHERE user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'Your profile was not found');
  END IF;

  IF COALESCE(v_balance, 0) < p_price THEN
    RETURN json_build_object('success', false, 'message', 'Insufficient balance');
  END IF;

  UPDATE public.profiles
  SET balance = balance - p_price
  WHERE user_id = v_user_id;

  IF v_nft_id IS NULL THEN
    INSERT INTO public.nfts (name, creator, image, price, owner_id, for_sale, collection_slug, contract_address, token_id)
    VALUES (left(btrim(p_name), 200), left(COALESCE(NULLIF(btrim(p_collection_name), ''), p_collection_slug), 200),
            p_image, p_price, v_user_id, false, p_collection_slug, lower(p_contract_address), p_token_id)
    RETURNING id INTO v_nft_id;
  ELSE
    -- A row left without an owner (a sample bid was accepted on it) is taken over
    UPDATE public.nfts
    SET owner_id = v_user_id, for_sale = false, price = p_price, image = p_image
    WHERE id = v_nft_id;
  END IF;

  INSERT INTO public.transactions (user_id, type, amount, status, item, currency_type)
  VALUES (v_user_id, 'purchase', p_price, 'completed', v_nft_id::text, 'eth');

  RETURN json_build_object('success', true, 'message', 'Item bought', 'nft_id', v_nft_id);
EXCEPTION
  -- Two people buying the same item at once: the second insert meets the unique index
  WHEN unique_violation THEN
    RETURN json_build_object('success', false, 'message', 'Someone else has just bought this item');
END;
$function$;

-- 5. Offers: make, cancel, accept --------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.place_item_offer(
  p_collection_slug text,
  p_contract_address text,
  p_token_id text,
  p_name text,
  p_image text,
  p_amount numeric
)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_balance numeric;
  v_previous numeric;
  v_offer_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Sign in to make an offer');
  END IF;

  IF NOT public.is_demo_mode() THEN
    RETURN json_build_object('success', false, 'message', 'Offers on collection items work only while the site runs as a demo');
  END IF;

  IF p_collection_slug !~ '^[A-Za-z0-9_-]{1,120}$'
     OR p_contract_address !~ '^0x[0-9a-fA-F]{40}$'
     OR p_token_id !~ '^[0-9]{1,80}$'
     OR COALESCE(btrim(p_name), '') = ''
     OR p_amount IS NULL OR p_amount <= 0 OR p_amount > 1000000 THEN
    RETURN json_build_object('success', false, 'message', 'Enter an offer above 0');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.nfts
    WHERE lower(contract_address) = lower(p_contract_address) AND token_id = p_token_id AND owner_id = v_user_id
  ) THEN
    RETURN json_build_object('success', false, 'message', 'You already own this item');
  END IF;

  SELECT balance INTO v_balance
  FROM public.profiles
  WHERE user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'Your profile was not found');
  END IF;

  -- A new offer replaces the bidder's previous one on the item: its reserve comes back first
  UPDATE public.item_offers
  SET status = 'cancelled', closed_at = now()
  WHERE bidder_id = v_user_id AND status = 'active'
    AND lower(contract_address) = lower(p_contract_address) AND token_id = p_token_id
  RETURNING amount INTO v_previous;

  v_balance := COALESCE(v_balance, 0) + COALESCE(v_previous, 0);

  IF v_balance < p_amount THEN
    -- Raising the exception undoes the cancellation above
    RAISE EXCEPTION 'insufficient_balance';
  END IF;

  UPDATE public.profiles
  SET balance = v_balance - p_amount
  WHERE user_id = v_user_id;

  INSERT INTO public.item_offers (bidder_id, collection_slug, contract_address, token_id, item_name, item_image, amount)
  VALUES (v_user_id, p_collection_slug, lower(p_contract_address), p_token_id, left(btrim(p_name), 200),
          CASE WHEN p_image ~ '^https://' THEN p_image END, p_amount)
  RETURNING id INTO v_offer_id;

  INSERT INTO public.item_activity (kind, collection_slug, contract_address, token_id, item_name, item_image, amount, actor_id)
  VALUES ('offer', p_collection_slug, lower(p_contract_address), p_token_id, left(btrim(p_name), 200),
          CASE WHEN p_image ~ '^https://' THEN p_image END, p_amount, v_user_id);

  RETURN json_build_object('success', true, 'message', 'Offer made', 'offer_id', v_offer_id);
EXCEPTION
  WHEN raise_exception THEN
    IF SQLERRM = 'insufficient_balance' THEN
      RETURN json_build_object('success', false, 'message', 'Insufficient balance');
    END IF;
    RAISE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.cancel_item_offer(p_offer_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_offer public.item_offers%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Sign in to cancel the offer');
  END IF;

  UPDATE public.item_offers
  SET status = 'cancelled', closed_at = now()
  WHERE id = p_offer_id AND bidder_id = v_user_id AND status = 'active'
  RETURNING * INTO v_offer;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'This offer is no longer active');
  END IF;

  UPDATE public.profiles
  SET balance = COALESCE(balance, 0) + v_offer.amount
  WHERE user_id = v_user_id;

  INSERT INTO public.item_activity (kind, collection_slug, contract_address, token_id, item_name, item_image, amount, actor_id)
  VALUES ('offer_cancelled', v_offer.collection_slug, v_offer.contract_address, v_offer.token_id,
          v_offer.item_name, v_offer.item_image, v_offer.amount, v_user_id);

  RETURN json_build_object('success', true, 'message', 'Offer cancelled', 'amount', v_offer.amount);
END;
$function$;

CREATE OR REPLACE FUNCTION public.accept_item_offer(p_offer_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_offer public.item_offers%ROWTYPE;
  v_nft_id uuid;
  v_seller_receives numeric;
  v_platform_fee_percent numeric := 2.5;
  v_frozen_until timestamp := NOW() + INTERVAL '15 days';
BEGIN
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Sign in to accept the offer');
  END IF;

  IF NOT public.is_demo_mode() THEN
    RETURN json_build_object('success', false, 'message', 'Offers on collection items work only while the site runs as a demo');
  END IF;

  SELECT * INTO v_offer FROM public.item_offers WHERE id = p_offer_id;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'Offer not found');
  END IF;

  -- The item first: one sale at a time, whether by offer or by direct purchase
  SELECT id INTO v_nft_id
  FROM public.nfts
  WHERE lower(contract_address) = lower(v_offer.contract_address)
    AND token_id = v_offer.token_id
    AND owner_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'You do not own this item on PureNFT');
  END IF;

  UPDATE public.item_offers
  SET status = 'accepted', closed_at = now()
  WHERE id = p_offer_id AND status = 'active'
  RETURNING * INTO v_offer;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'This offer is no longer active');
  END IF;

  -- The buyer paid when the offer was made; the seller is paid now, into the hold balance
  v_seller_receives := v_offer.amount * (1 - v_platform_fee_percent / 100);

  UPDATE public.profiles
  SET frozen_balance = COALESCE(frozen_balance, 0) + v_seller_receives
  WHERE user_id = v_user_id;

  -- The price is set to what was paid, so the activity log records the real amount
  UPDATE public.nfts
  SET owner_id = v_offer.bidder_id, for_sale = false, price = v_offer.amount
  WHERE id = v_nft_id;

  INSERT INTO public.transactions (user_id, type, amount, status, item, frozen_until, is_frozen, currency_type)
  VALUES (v_user_id, 'sale', v_seller_receives, 'completed', v_nft_id::text, v_frozen_until, true, 'eth');

  INSERT INTO public.transactions (user_id, type, amount, status, item, currency_type)
  VALUES (v_offer.bidder_id, 'purchase', v_offer.amount, 'completed', v_nft_id::text, 'eth');

  RETURN json_build_object('success', true, 'message', 'Offer accepted', 'amount', v_offer.amount, 'seller_receives', v_seller_receives);
END;
$function$;

-- 6. What the pages read -----------------------------------------------------------------------
-- Through functions, so visitors see states and amounts but never who the users are.

-- Items of a collection that have an owner on PureNFT
CREATE OR REPLACE FUNCTION public.get_collection_holdings(p_collection_slug text)
 RETURNS TABLE (nft_id uuid, token_id text, for_sale boolean, price numeric, is_mine boolean)
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path = public
AS $function$
  SELECT n.id, n.token_id, COALESCE(n.for_sale, false), n.price, n.owner_id = auth.uid()
  FROM public.nfts n
  WHERE n.collection_slug = p_collection_slug
    AND n.token_id IS NOT NULL
    AND n.owner_id IS NOT NULL;
$function$;

-- Active offers on one item, highest first
CREATE OR REPLACE FUNCTION public.get_item_offers(p_contract_address text, p_token_id text)
 RETURNS TABLE (id uuid, amount numeric, created_at timestamptz, is_mine boolean)
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path = public
AS $function$
  SELECT o.id, o.amount, o.created_at, o.bidder_id = auth.uid()
  FROM public.item_offers o
  WHERE o.status = 'active'
    AND lower(o.contract_address) = lower(p_contract_address)
    AND o.token_id = p_token_id
  ORDER BY o.amount DESC, o.created_at;
$function$;

-- PureNFT's own history of a collection, or of one item of it when a token is given
CREATE OR REPLACE FUNCTION public.get_item_activity(p_collection_slug text, p_token_id text DEFAULT NULL, p_limit integer DEFAULT 50)
 RETURNS TABLE (id uuid, kind text, token_id text, item_name text, item_image text, amount numeric, created_at timestamptz)
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path = public
AS $function$
  SELECT a.id, a.kind, a.token_id, a.item_name, a.item_image, a.amount, a.created_at
  FROM public.item_activity a
  WHERE a.collection_slug = p_collection_slug
    AND (p_token_id IS NULL OR a.token_id = p_token_id)
  ORDER BY a.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
$function$;

-- 7. Who may call what -------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.log_external_item_change() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.buy_opensea_item(text, text, text, text, text, text, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.place_item_offer(text, text, text, text, text, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_item_offer(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.accept_item_offer(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.buy_opensea_item(text, text, text, text, text, text, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.place_item_offer(text, text, text, text, text, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_item_offer(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_item_offer(uuid) TO authenticated;

GRANT EXECUTE ON FUNCTION public.get_collection_holdings(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_item_offers(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_item_activity(text, text, integer) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
