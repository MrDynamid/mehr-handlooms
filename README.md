# Warm Bloom Boutique

complete all this tasks also input some good images instead of odd ai images and admin page is also workable:

Build is clean. The storefront is now live end to end: home, shop with filters/search/sort, product pages with reviews, cart drawer, auth, checkout, orders, wishlist and account — all on Lovable Cloud data, responsive, with scroll/hover animations.

Remaining for a next pass: Google sign-in (needs provider configuration) and the payment connector for online payments — currently online orders are recorded as awaiting payment and COD works fully.

remove those electronics and stuff, but make it best dynamically good looking, and properly everything connected all env variables etc then i can deploy site, admin page also with all features, like a mini databse which is co connected to both frontend and main databse, also backend response fast, everything with good seo, no errors etc and it should look like premium warm site to purchase

issues:

The 'user_roles' table only has a SELECT policy for own roles; there are no INSERT/UPDATE/DELETE policies, so role changes must occur via a trusted server context (e.g. service role). This is safe by default, but verify that no client-side path can insert into this table outside of trusted server functions.

The 'orders' table has no DELETE policy, meaning no one (including owners) can delete orders via the API. This is fail-closed and not a vulnerability, but confirm this is intentional business behavior.

The 'newsletter_subscribers' table allows anonymous INSERT with only a regex format check. This could be abused to insert arbitrary/spam email addresses at scale. Consider adding rate limiting or CAPTCHA at the application layer (informational, not an RLS misconfiguration).

Detects SECURITY DEFINER functions that are callable by signed-in users. Revoke EXECUTE, switch the function to SECURITY INVOKER, or move it out of your exposed API schema if signed-in users should not call it. Remediation: https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable

The main image or headline takes too long to appear on the published page.

The page jumps around as it loads, which is jarring and can cause mis-clicks.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/36f9a027-18ed-4a35-b190-f1e74e27a094).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
