// @supabase/ssr's default cookie options set path, SameSite, httpOnly, and
// maxAge, but not `secure`. The auth cookie should never travel over plain
// HTTP, so mark it Secure wherever the deployment is HTTPS. Local development
// runs on http://localhost, where a Secure cookie is rejected, so gate it on
// NODE_ENV rather than hardcoding true.
export const secureAuthCookies = process.env.NODE_ENV === "production";
