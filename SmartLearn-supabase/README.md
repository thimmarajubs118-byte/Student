# SmartLearn (Flask + Supabase)
## 1. Supabase dashboard (you must do these)
1. SQL Editor: run `supabase/migrations/001_init.sql` once, on a project without tables named profiles, topics, questions or attempts.
2. Authentication: keep the Email provider on. Under URL Configuration set Site URL to `http://127.0.0.1:5000`.
   The built-in email sender is heavily limited; set up SMTP for real users.
3. Register in the app, confirm your email, then make yourself admin in the SQL Editor:
   `update public.profiles set role='admin', approved=true where email='you@example.com';`

## 2. Run on Windows
    python -m venv venv
    venv\Scripts\activate
    pip install -r requirements.txt
    copy .env.example .env        (set SECRET_KEY and ANTHROPIC_API_KEY)
    python check_connection.py
    flask --app app run

## 3. Tests
`python -m pytest` checks pages and route guards with a fake Supabase.
On a local, empty PostgreSQL only: run tests/supabase_stub.sql, the migration, then tests/rls.sql with psql.

## Notes
- AI marking is now a faculty button, so reference answers never reach student accounts.
- Old SQLite accounts and data are not migrated. `flask create-admin` is replaced by step 1.3.
- No password reset (the app had none). Never add a secret or service_role key.
