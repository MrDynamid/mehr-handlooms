-- Trigger-only functions: never called directly via the API
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_order_created() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_order_event() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.refresh_product_rating() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.refresh_review_helpful() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;

-- Privileged/bootstrap functions: server-side (service role) only
REVOKE ALL ON FUNCTION public.claim_first_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_exists() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_first_admin() TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_exists() TO service_role;

-- has_role stays callable by signed-in users: it only reveals the caller's own
-- roles as used by the app, and RLS policies depend on it.
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

-- Non-definer helper, safe but keep it tight
REVOKE ALL ON FUNCTION public.order_status_title(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.order_status_title(text) TO authenticated, service_role;