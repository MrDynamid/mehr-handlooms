-- 1. Re-create the triggers (they were missing, so profiles/roles were never
--    created on signup and order timelines never recorded).
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

DROP TRIGGER IF EXISTS orders_touch_updated_at ON public.orders;
CREATE TRIGGER orders_touch_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS profiles_touch_updated_at ON public.profiles;
CREATE TRIGGER profiles_touch_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS orders_log_event ON public.orders;
CREATE TRIGGER orders_log_event
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.log_order_event();

DROP TRIGGER IF EXISTS orders_log_created ON public.orders;
CREATE TRIGGER orders_log_created
  AFTER INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.log_order_created();

DROP TRIGGER IF EXISTS reviews_refresh_rating ON public.reviews;
CREATE TRIGGER reviews_refresh_rating
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.refresh_product_rating();

DROP TRIGGER IF EXISTS review_votes_refresh_helpful ON public.review_votes;
CREATE TRIGGER review_votes_refresh_helpful
  AFTER INSERT OR DELETE ON public.review_votes
  FOR EACH ROW EXECUTE FUNCTION public.refresh_review_helpful();

-- 2. Backfill profiles/roles for users that signed up while the trigger was missing.
INSERT INTO public.profiles (id, full_name)
SELECT u.id, COALESCE(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1))
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'customer'::app_role FROM auth.users u
ON CONFLICT (user_id, role) DO NOTHING;

-- 3. Admin write access. The admin dashboard writes through the signed-in
--    user's client, so admins need explicit policies (has_role is SECURITY
--    DEFINER, so this is not recursive).
GRANT INSERT, UPDATE, DELETE ON public.products, public.categories, public.banners, public.coupons TO authenticated;
GRANT UPDATE, DELETE ON public.orders, public.reviews TO authenticated;
GRANT SELECT ON public.newsletter_subscribers TO authenticated;

CREATE POLICY "admins manage products" ON public.products FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins manage categories" ON public.categories FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins manage banners" ON public.banners FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins manage coupons" ON public.coupons FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "admins read orders" ON public.orders FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins update orders" ON public.orders FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins delete orders" ON public.orders FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "admins read all reviews" ON public.reviews FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins moderate reviews" ON public.reviews FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admins delete reviews" ON public.reviews FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "admins read subscribers" ON public.newsletter_subscribers FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "admins read order events" ON public.order_events FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "admins read payments" ON public.payment_transactions FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- 4. Customers may cancel their own order while it is still cancellable.
CREATE POLICY "own orders cancel" ON public.orders FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND status IN ('placed', 'confirmed'))
  WITH CHECK (auth.uid() = user_id AND status = 'cancelled');

-- 5. Coupon types used by the app are 'percentage' / 'fixed'; the seed used
--    'percent' / 'flat', so no discount ever applied.
UPDATE public.coupons SET type = 'percentage' WHERE type = 'percent';
UPDATE public.coupons SET type = 'fixed' WHERE type = 'flat';
ALTER TABLE public.coupons ADD CONSTRAINT coupons_type_check CHECK (type IN ('percentage', 'fixed'));
CREATE UNIQUE INDEX IF NOT EXISTS coupons_code_key ON public.coupons (code);

-- FIRST10 is advertised in the site announcement bar but never existed.
INSERT INTO public.coupons (code, label, type, value, min_order, active)
VALUES ('FIRST10', '10% off your first order', 'percentage', 10, 0, true)
ON CONFLICT (code) DO NOTHING;

-- 6. Helpful indexes for the storefront and admin queries.
CREATE INDEX IF NOT EXISTS products_category_idx ON public.products (category_slug);
CREATE INDEX IF NOT EXISTS products_featured_idx ON public.products (featured) WHERE featured;
CREATE INDEX IF NOT EXISTS reviews_product_idx ON public.reviews (product_slug) WHERE approved;
CREATE INDEX IF NOT EXISTS orders_user_created_idx ON public.orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS order_events_order_idx ON public.order_events (order_id, created_at);
CREATE INDEX IF NOT EXISTS wishlist_user_idx ON public.wishlist (user_id);