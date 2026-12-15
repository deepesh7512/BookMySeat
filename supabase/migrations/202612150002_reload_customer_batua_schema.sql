-- Refresh PostgREST metadata after applying the Batua RPC migration.
notify pgrst, 'reload schema';
