-- Community post write permissions.
-- Keep the existing public SELECT policy created in the Supabase dashboard.

create policy "community_posts_insert_own"
on public.community_posts
for insert
to authenticated
with check (author_id = (select auth.uid()::text));

create policy "community_posts_delete_own"
on public.community_posts
for delete
to authenticated
using (author_id = (select auth.uid()::text));
