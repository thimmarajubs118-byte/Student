"""Supabase clients. Each request acts as the signed-in user, so RLS always applies."""
import os
from supabase import ClientOptions, create_client

def client():
    return create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_PUBLISHABLE_KEY"],
                         options=ClientOptions(auto_refresh_token=False, persist_session=False))

def restore(access, refresh):
    c = client()
    s = c.auth.set_session(access, refresh).session
    c.postgrest.auth(s.access_token)
    return c, s
