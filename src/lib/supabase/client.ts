import { createBrowserClient } from "@supabase/ssr";
import { secureAuthCookies } from "./cookie-options";

export function createBrowserSupabaseClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { cookieOptions: { secure: secureAuthCookies } },
  );
}
