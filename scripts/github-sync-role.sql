-- One-time setup as database owner, after migration 0010.
-- Set the login password separately; never check a connection string into git.
BEGIN;
CREATE ROLE studentstack_github_sync LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO studentstack_github_sync;
GRANT SELECT (id, slug, name, url, approved) ON public.resources TO studentstack_github_sync;
CREATE POLICY github_sync_approved ON public.resources FOR SELECT TO studentstack_github_sync USING (approved);

GRANT SELECT, INSERT, UPDATE ON public.github_list_snapshots, public.ingestion_sources,
  public.ingestion_candidates TO studentstack_github_sync;
GRANT USAGE ON SEQUENCE public.ingestion_candidates_id_seq TO studentstack_github_sync;
CREATE POLICY github_sync_snapshots ON public.github_list_snapshots TO studentstack_github_sync
  USING (name LIKE 'github:%' OR name LIKE 'tracker:%')
  WITH CHECK (name LIKE 'github:%' OR name LIKE 'tracker:%');
CREATE POLICY github_sync_health ON public.ingestion_sources TO studentstack_github_sync
  USING (name LIKE 'github:%' OR name LIKE 'tracker:%')
  WITH CHECK (name LIKE 'github:%' OR name LIKE 'tracker:%');
CREATE POLICY github_sync_read_candidates ON public.ingestion_candidates FOR SELECT TO studentstack_github_sync
  USING (source_name LIKE 'github:%' OR status = 'pending');
CREATE POLICY github_sync_new_candidates ON public.ingestion_candidates FOR INSERT TO studentstack_github_sync
  WITH CHECK (source_name LIKE 'github:%' AND status = 'pending');
CREATE POLICY github_sync_pending_candidates ON public.ingestion_candidates FOR UPDATE TO studentstack_github_sync
  USING (source_name LIKE 'github:%' AND status = 'pending')
  WITH CHECK (source_name LIKE 'github:%' AND status IN ('pending', 'rejected'));
COMMIT;
