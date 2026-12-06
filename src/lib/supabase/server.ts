import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { secureAuthCookies } from "./cookie-options";

export async function createServerSupabaseClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, { ...options, secure: options.secure ?? secureAuthCookies });
            }
          } catch {
            // Called from a Server Component render — proxy.ts refreshes
            // the session on the next request instead.
          }
        },
      },
    },
  );
}
