import { createClient } from "@supabase/supabase-js";

function readSupabaseSettings() {
  const url = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new Error("Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in backend/.env.");
  }
  return { url, publishableKey };
}

export async function requireUser(request, response, next) {
  try {
    const authorization = request.get("authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) return response.status(401).json({ error: "Sign in to use this request." });

    const { url, publishableKey } = readSupabaseSettings();
    const authClient = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await authClient.auth.getUser(token);
    if (error || !data.user) return response.status(401).json({ error: "Your sign-in has expired." });

    request.user = data.user;
    request.database = createClient(url, publishableKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return next();
  } catch (error) {
    return next(error);
  }
}
