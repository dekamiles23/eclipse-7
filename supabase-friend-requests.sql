-- Eclipse-7: envio e recebimento de solicitações de amizade.
-- Execute no SQL Editor do projeto Supabase da aplicação.
-- Este script não altera linhas de profiles/friend_requests nem códigos de amizade.
-- A função expõe somente id, nickname, avatar_url e friend_code para usuários autenticados.

begin;

create or replace function public.get_eclipse7_social_profiles(
  p_code text,
  p_ids text[]
)
returns table (
  id text,
  nickname text,
  avatar_url text,
  friend_code text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select
    p.id::text,
    p.nickname::text,
    p.avatar_url::text,
    p.friend_code::text
  from public.profiles as p
  where auth.uid() is not null
    and (
      (
        p_code is not null
        and p_ids is null
        and p.friend_code::text = upper(btrim(p_code))
      )
      or
      (
        p_ids is not null
        and p_code is null
        and p.id::text = any(p_ids)
      )
    );
$function$;

revoke all on function public.get_eclipse7_social_profiles(text, text[]) from public;
grant execute on function public.get_eclipse7_social_profiles(text, text[]) to authenticated;

-- As policies são adicionadas somente se seus nomes não existirem.
-- Policies permissivas existentes não são removidas nem alteradas.
do $do$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'profiles'
      and policyname = 'eclipse7_profiles_select_own'
  ) then
    execute $policy$
      create policy "eclipse7_profiles_select_own"
      on public.profiles
      for select
      to authenticated
      using (id::text = (select auth.uid())::text)
    $policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'profiles'
      and policyname = 'eclipse7_profiles_insert_own'
  ) then
    execute $policy$
      create policy "eclipse7_profiles_insert_own"
      on public.profiles
      for insert
      to authenticated
      with check (id::text = (select auth.uid())::text)
    $policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'profiles'
      and policyname = 'eclipse7_profiles_update_own'
  ) then
    execute $policy$
      create policy "eclipse7_profiles_update_own"
      on public.profiles
      for update
      to authenticated
      using (id::text = (select auth.uid())::text)
      with check (id::text = (select auth.uid())::text)
    $policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'friend_requests'
      and policyname = 'eclipse7_friend_requests_select_participants'
  ) then
    execute $policy$
      create policy "eclipse7_friend_requests_select_participants"
      on public.friend_requests
      for select
      to authenticated
      using (
        sender_id::text = (select auth.uid())::text
        or receiver_id::text = (select auth.uid())::text
      )
    $policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'friend_requests'
      and policyname = 'eclipse7_friend_requests_insert_sender'
  ) then
    execute $policy$
      create policy "eclipse7_friend_requests_insert_sender"
      on public.friend_requests
      for insert
      to authenticated
      with check (
        sender_id::text = (select auth.uid())::text
        and receiver_id::text <> (select auth.uid())::text
        and status = 'pending'
      )
    $policy$;
  end if;
end;
$do$;

-- Recarrega o cache do PostgREST para a RPC ficar disponível.
notify pgrst, 'reload schema';

commit;
