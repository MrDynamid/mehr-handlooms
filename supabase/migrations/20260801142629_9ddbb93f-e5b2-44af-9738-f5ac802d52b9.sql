-- ENUM + ROLES
CREATE TYPE public.app_role AS ENUM ('admin','customer');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own roles read" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- PROFILES
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  avatar_url text,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile read" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "own profile insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email,'@',1)))
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'customer')
  ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- CATALOG
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  tagline text,
  image text,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.categories TO anon, authenticated;
GRANT ALL ON public.categories TO service_role;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "categories public read" ON public.categories FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  details text,
  care text,
  fabric text,
  category_slug text NOT NULL REFERENCES public.categories(slug) ON UPDATE CASCADE,
  price numeric NOT NULL,
  compare_at_price numeric,
  images text[] NOT NULL DEFAULT '{}',
  colors text[] NOT NULL DEFAULT '{}',
  sizes text[] NOT NULL DEFAULT '{}',
  badge text,
  featured boolean NOT NULL DEFAULT false,
  stock integer NOT NULL DEFAULT 10,
  rating numeric NOT NULL DEFAULT 0,
  review_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_category_idx ON public.products (category_slug);
GRANT SELECT ON public.products TO anon, authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "products public read" ON public.products FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subtitle text,
  eyebrow text,
  image text,
  cta_label text,
  cta_href text,
  position integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.banners TO anon, authenticated;
GRANT ALL ON public.banners TO service_role;
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
CREATE POLICY "banners public read" ON public.banners FOR SELECT TO anon, authenticated USING (active);

CREATE TABLE public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  label text NOT NULL DEFAULT '',
  type text NOT NULL DEFAULT 'percent',
  value numeric NOT NULL DEFAULT 0,
  min_order numeric NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.coupons TO anon, authenticated;
GRANT ALL ON public.coupons TO service_role;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "coupons public read" ON public.coupons FOR SELECT TO anon, authenticated USING (active);

-- REVIEWS
CREATE TABLE public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_slug text NOT NULL REFERENCES public.products(slug) ON UPDATE CASCADE ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  author_name text NOT NULL DEFAULT 'Verified buyer',
  title text,
  body text NOT NULL DEFAULT '',
  rating numeric NOT NULL DEFAULT 5,
  verified boolean NOT NULL DEFAULT false,
  approved boolean NOT NULL DEFAULT true,
  image_url text,
  helpful_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reviews_product_idx ON public.reviews (product_slug);
GRANT SELECT, INSERT ON public.reviews TO authenticated;
GRANT SELECT ON public.reviews TO anon;
GRANT ALL ON public.reviews TO service_role;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "approved reviews read" ON public.reviews FOR SELECT TO anon, authenticated USING (approved);
CREATE POLICY "own reviews read" ON public.reviews FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own reviews insert" ON public.reviews FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.refresh_product_rating()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target text;
BEGIN
  target := COALESCE(NEW.product_slug, OLD.product_slug);
  UPDATE public.products p SET
    rating = COALESCE((SELECT round(avg(r.rating)::numeric, 1) FROM public.reviews r WHERE r.product_slug = target AND r.approved), 0),
    review_count = (SELECT count(*) FROM public.reviews r WHERE r.product_slug = target AND r.approved)
  WHERE p.slug = target;
  RETURN NULL;
END; $$;
REVOKE ALL ON FUNCTION public.refresh_product_rating() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER reviews_refresh_rating AFTER INSERT OR UPDATE OR DELETE ON public.reviews
FOR EACH ROW EXECUTE FUNCTION public.refresh_product_rating();

CREATE TABLE public.review_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id uuid NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (review_id, user_id)
);
GRANT SELECT, INSERT, DELETE ON public.review_votes TO authenticated;
GRANT ALL ON public.review_votes TO service_role;
ALTER TABLE public.review_votes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own review votes read" ON public.review_votes FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own review votes insert" ON public.review_votes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own review votes delete" ON public.review_votes FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.refresh_review_helpful()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target uuid;
BEGIN
  target := COALESCE(NEW.review_id, OLD.review_id);
  UPDATE public.reviews r SET helpful_count = (SELECT count(*) FROM public.review_votes v WHERE v.review_id = target) WHERE r.id = target;
  RETURN NULL;
END; $$;
REVOKE ALL ON FUNCTION public.refresh_review_helpful() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER review_votes_refresh AFTER INSERT OR DELETE ON public.review_votes
FOR EACH ROW EXECUTE FUNCTION public.refresh_review_helpful();

-- WISHLIST + ADDRESSES
CREATE TABLE public.wishlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_slug text NOT NULL REFERENCES public.products(slug) ON UPDATE CASCADE ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_slug)
);
GRANT SELECT, INSERT, DELETE ON public.wishlist TO authenticated;
GRANT ALL ON public.wishlist TO service_role;
ALTER TABLE public.wishlist ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own wishlist read" ON public.wishlist FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own wishlist insert" ON public.wishlist FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own wishlist delete" ON public.wishlist FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TABLE public.addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  phone text,
  line1 text NOT NULL,
  line2 text,
  city text NOT NULL,
  state text NOT NULL,
  pincode text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.addresses TO authenticated;
GRANT ALL ON public.addresses TO service_role;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own addresses all" ON public.addresses FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ORDERS
CREATE SEQUENCE IF NOT EXISTS public.order_number_seq START 1001;
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_number text NOT NULL UNIQUE DEFAULT ('MEHR-' || nextval('public.order_number_seq')),
  full_name text NOT NULL,
  email text NOT NULL,
  phone text,
  line1 text NOT NULL,
  line2 text,
  city text NOT NULL,
  state text NOT NULL,
  pincode text NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric NOT NULL,
  discount numeric NOT NULL DEFAULT 0,
  shipping numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  coupon_code text,
  payment_method text NOT NULL DEFAULT 'cod',
  payment_status text NOT NULL DEFAULT 'pending',
  payment_reference text,
  status text NOT NULL DEFAULT 'placed',
  status_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  tracking_number text,
  courier text,
  estimated_delivery date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_user_idx ON public.orders (user_id, created_at DESC);
GRANT SELECT, INSERT ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own orders read" ON public.orders FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own orders insert" ON public.orders FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER orders_touch BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status text NOT NULL,
  title text NOT NULL,
  note text,
  location text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_events_order_idx ON public.order_events (order_id, created_at);
GRANT SELECT ON public.order_events TO authenticated;
GRANT ALL ON public.order_events TO service_role;
ALTER TABLE public.order_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own order events read" ON public.order_events FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.user_id = auth.uid()));

CREATE TABLE public.payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  method text NOT NULL,
  channel text,
  amount numeric NOT NULL,
  reference text NOT NULL DEFAULT ('PAY-' || upper(substr(md5(random()::text), 1, 10))),
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.payment_transactions TO authenticated;
GRANT ALL ON public.payment_transactions TO service_role;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own payments read" ON public.payment_transactions FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own payments insert" ON public.payment_transactions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- ORDER STATUS HELPERS
CREATE OR REPLACE FUNCTION public.order_status_title(_status text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE _status
    WHEN 'placed' THEN 'Order placed'
    WHEN 'confirmed' THEN 'Order confirmed'
    WHEN 'packed' THEN 'Packed at our atelier'
    WHEN 'shipped' THEN 'Shipped'
    WHEN 'out_for_delivery' THEN 'Out for delivery'
    WHEN 'delivered' THEN 'Delivered'
    WHEN 'cancelled' THEN 'Order cancelled'
    ELSE initcap(replace(_status, '_', ' '))
  END
$$;
GRANT EXECUTE ON FUNCTION public.order_status_title(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.log_order_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.estimated_delivery IS NULL THEN
      NEW.estimated_delivery := (now() + interval '5 days')::date;
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.order_events (order_id, status, title, note, location)
    VALUES (NEW.id, NEW.status, public.order_status_title(NEW.status),
      CASE
        WHEN NEW.status = 'shipped' AND NEW.tracking_number IS NOT NULL
          THEN 'Tracking ' || NEW.tracking_number || COALESCE(' - ' || NEW.courier, '')
        WHEN NEW.status = 'delivered' THEN 'Delivered to ' || NEW.city
        WHEN NEW.status = 'cancelled' THEN 'This order was cancelled.'
        ELSE NULL
      END,
      NEW.city || ', ' || NEW.state);
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.log_order_event() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER orders_estimate_delivery BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.log_order_event();
CREATE TRIGGER orders_log_status_event AFTER UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.log_order_event();

CREATE OR REPLACE FUNCTION public.log_order_created()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.order_events (order_id, status, title, note, location)
  VALUES (NEW.id, 'placed', 'Order placed', 'We have received your order ' || NEW.order_number || '.', NEW.city || ', ' || NEW.state);
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.log_order_created() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER orders_log_created_event AFTER INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.log_order_created();

-- NEWSLETTER + THROTTLES (server-only)
CREATE TABLE public.newsletter_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.newsletter_subscribers TO service_role;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.newsletter_throttle (
  client_key text PRIMARY KEY,
  hits integer NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.newsletter_throttle TO service_role;
ALTER TABLE public.newsletter_throttle ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.auth_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_key text NOT NULL,
  kind text NOT NULL DEFAULT 'signin',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_attempts_key_time_idx ON public.auth_attempts (attempt_key, created_at DESC);
GRANT ALL ON public.auth_attempts TO service_role;
ALTER TABLE public.auth_attempts ENABLE ROW LEVEL SECURITY;

-- OWNER BOOTSTRAP
CREATE OR REPLACE FUNCTION public.admin_exists()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin')
$$;
CREATE OR REPLACE FUNCTION public.claim_first_admin()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Sign in required.'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    RAISE EXCEPTION 'An owner already exists for this store.';
  END IF;
  INSERT INTO public.user_roles (user_id, role) VALUES (_uid, 'admin') ON CONFLICT (user_id, role) DO NOTHING;
  RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.admin_exists() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_first_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_exists() TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_first_admin() TO service_role;

-- REVIEW PHOTO BUCKET POLICIES
CREATE POLICY "review photos own insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'review-photos' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "review photos own read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'review-photos' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "review photos own delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'review-photos' AND (storage.foldername(name))[1] = auth.uid()::text);

-- SEED: CATEGORIES
INSERT INTO public.categories (slug, name, tagline, image, position) VALUES
 ('sarees','Sarees','Handwoven silks and airy drapes','/images/products/banarasi-silk-saree.jpg',1),
 ('lehengas','Lehengas','Bridal and festive couture','/images/products/bridal-lehenga.jpg',2),
 ('kurta-sets','Kurta Sets','Everyday elegance in cotton and chanderi','/images/products/chikankari-kurta-set.jpg',3),
 ('suits','Suits & Anarkalis','Flowing silhouettes for celebrations','/images/products/bandhani-anarkali.jpg',4),
 ('gowns','Indo-Western','Modern drapes with Indian soul','/images/products/indo-western-gown.jpg',5),
 ('dupattas','Dupattas','Finishing touches, hand-embroidered','/images/products/zari-dupatta.jpg',6);

-- SEED: PRODUCTS
INSERT INTO public.products (slug,name,description,details,care,fabric,category_slug,price,compare_at_price,images,colors,sizes,badge,featured,stock) VALUES
 ('banarasi-silk-saree','Banarasi Katan Silk Saree','A pure katan silk Banarasi woven in Varanasi with real zari butis and a broad kadhwa border.','Includes unstitched blouse piece of 0.8m.','Dry clean only. Store wrapped in muslin.','Pure Katan Silk','sarees',18900,24500,ARRAY['/images/products/banarasi-silk-saree.jpg'],ARRAY['Deep Red','Ivory'],ARRAY['Free Size'],'Bestseller',true,8),
 ('kanjivaram-saree','Kanjivaram Temple Border Saree','Korvai Kanjivaram with contrast temple border and a rich pallu woven over three weeks.','Contrast blouse piece included.','Dry clean only.','Mulberry Silk','sarees',26500,31000,ARRAY['/images/products/kanjivaram-saree.jpg'],ARRAY['Emerald','Gold'],ARRAY['Free Size'],'Limited',true,5),
 ('organza-saree','Hand-Painted Organza Saree','Feather-light organza hand-painted with monsoon florals, finished with a satin piping.','Comes with a matching satin petticoat fabric.','Dry clean only.','Silk Organza','sarees',8900,11500,ARRAY['/images/products/organza-saree.jpg'],ARRAY['Blush','Sky'],ARRAY['Free Size'],NULL,true,14),
 ('bridal-lehenga','Zardozi Bridal Lehenga','Hand-embroidered zardozi lehenga on raw silk with a 6m flare and a scalloped dupatta.','Set of three: lehenga, blouse, dupatta.','Dry clean only.','Raw Silk','lehengas',89000,105000,ARRAY['/images/products/bridal-lehenga.jpg'],ARRAY['Rani Pink','Maroon'],ARRAY['XS','S','M','L','XL'],'Bridal',true,3),
 ('pastel-sharara-set','Pastel Mirror Sharara Set','Mirror-worked kurta with a flowing sharara and organza dupatta for mehendi mornings.','Set of three pieces.','Gentle dry clean.','Georgette','suits',14500,17900,ARRAY['/images/products/pastel-sharara-set.jpg'],ARRAY['Mint','Lilac'],ARRAY['XS','S','M','L','XL'],NULL,true,10),
 ('chikankari-kurta-set','Lucknowi Chikankari Kurta Set','Shadow-work chikankari hand-embroidered in Lucknow on breathable mul cotton.','Kurta with palazzo and dupatta.','Hand wash cold, dry in shade.','Mul Cotton','kurta-sets',6400,7900,ARRAY['/images/products/chikankari-kurta-set.jpg'],ARRAY['White','Powder Blue'],ARRAY['XS','S','M','L','XL','XXL'],'Bestseller',true,22),
 ('chanderi-kurta-set','Chanderi Gold Stripe Kurta Set','Woven chanderi with fine gold stripes, cut into an easy straight kurta and pants.','Two-piece set.','Dry clean recommended.','Chanderi Silk Cotton','kurta-sets',7200,NULL,ARRAY['/images/products/chanderi-kurta-set.jpg'],ARRAY['Beige','Olive'],ARRAY['S','M','L','XL'],NULL,false,18),
 ('block-print-kurta','Bagru Block Print Kurta','Hand block printed in Bagru with natural dyes; softens beautifully with every wash.','Single kurta.','Machine wash cold, separately for first three washes.','Cotton','kurta-sets',2400,3200,ARRAY['/images/products/block-print-kurta.jpg'],ARRAY['Indigo','Rust'],ARRAY['XS','S','M','L','XL','XXL'],'Under 3k',false,40),
 ('patola-palazzo-set','Patola Print Palazzo Set','Patola-inspired print on soft rayon, paired with wide palazzos for long workdays.','Two-piece set.','Machine wash gentle.','Rayon','kurta-sets',3100,4200,ARRAY['/images/products/patola-palazzo-set.jpg'],ARRAY['Maroon','Teal'],ARRAY['S','M','L','XL','XXL'],NULL,false,30),
 ('bandhani-anarkali','Bandhani Floor-Length Anarkali','Kutchi bandhani tied by hand, stitched into a floor-length Anarkali with a gathered yoke.','Anarkali with inner and dupatta.','Dry clean only.','Georgette','suits',12900,15900,ARRAY['/images/products/bandhani-anarkali.jpg'],ARRAY['Yellow','Red'],ARRAY['XS','S','M','L','XL'],NULL,true,9),
 ('velvet-salwar-suit','Winter Velvet Salwar Suit','Warm silk-velvet suit with dori embroidery on the neckline for winter weddings.','Three-piece set.','Dry clean only.','Silk Velvet','suits',16800,19800,ARRAY['/images/products/velvet-salwar-suit.jpg'],ARRAY['Wine','Bottle Green'],ARRAY['S','M','L','XL'],'New',false,7),
 ('indo-western-gown','Draped Indo-Western Gown','A pre-draped gown with a saree fall, engineered so you can move all night.','Single piece with attached drape.','Dry clean only.','Crepe','gowns',11900,14500,ARRAY['/images/products/indo-western-gown.jpg'],ARRAY['Black','Champagne'],ARRAY['XS','S','M','L','XL'],'New',true,11),
 ('zari-dupatta','Real Zari Handwoven Dupatta','A 2.5m handwoven dupatta with real zari border, the fastest way to lift a plain kurta.','Single dupatta.','Dry clean only.','Silk','dupattas',3900,4900,ARRAY['/images/products/zari-dupatta.jpg'],ARRAY['Gold','Silver'],ARRAY['Free Size'],NULL,false,25);

-- SEED: BANNERS
INSERT INTO public.banners (title,subtitle,eyebrow,image,cta_label,cta_href,position,active) VALUES
 ('Woven by hand, worn for years','Banarasi, Kanjivaram and Chanderi from the looms of India.','New Season','/images/hero.jpg','Shop the collection','/shop',1,true),
 ('The Bridal Edit','Zardozi lehengas and heirloom silks for your closest ceremonies.','Weddings','/images/products/bridal-lehenga.jpg','Explore bridal','/shop?category=lehengas',2,true),
 ('Everyday chikankari','Mul cotton kurta sets that breathe through Indian summers.','Under 7,000','/images/products/chikankari-kurta-set.jpg','Shop kurta sets','/shop?category=kurta-sets',3,true);

-- SEED: COUPONS
INSERT INTO public.coupons (code,label,type,value,min_order,active) VALUES
 ('MEHR10','10% off your first order','percent',10,2999,true),
 ('FESTIVE1500','1500 off orders above 15,000','flat',1500,15000,true),
 ('FREESHIP','Free shipping on any order','flat',149,0,true);

-- SEED: REVIEWS
INSERT INTO public.reviews (product_slug,author_name,title,body,rating,verified,approved,helpful_count) VALUES
 ('banarasi-silk-saree','Ananya R.','Wedding-worthy','The zari is real and the weight is perfect. Wore it to a sangeet and got asked about it all night.',5,true,true,24),
 ('banarasi-silk-saree','Meera S.','Beautiful, slightly deeper red','Colour is a touch deeper than the photos but honestly more flattering.',4,true,true,9),
 ('chikankari-kurta-set','Priya K.','Perfect for Delhi summers','So light. The chikankari is dense and clearly hand done.',5,true,true,31),
 ('bridal-lehenga','Ishita M.','Worth every rupee','Fittings were smooth and the flare is unreal in photos.',5,true,true,18),
 ('organza-saree','Tara D.','Dreamy','Hand-painted florals are gorgeous. Needs careful ironing.',4,true,true,7),
 ('indo-western-gown','Sana P.','Comfort and drama','Pre-draped so I could actually dance.',5,true,true,12);