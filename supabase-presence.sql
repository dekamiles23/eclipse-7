-- Eclipse-7: expõe a presença dos perfis para o modal de amigos.
-- Cria uma RPC nova e preserva a RPC original e todas as linhas de usuários.
-- Execute no SQL Editor do projeto Supabase da aplicação.

begin;

create or replace function public.get_eclipse7_social_profiles_v2(
  p_code text,
  p_ids text[]
)
returns table (
  id text,
  nickname text,
  avatar_url text,
  friend_code text,
  presence_status text,
  last_seen text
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
    p.friend_code::text,
    p.presence_status::text,
    p.last_seen::text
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

revoke all on function public.get_eclipse7_social_profiles_v2(text, text[]) from public;
grant execute on function public.get_eclipse7_social_profiles_v2(text, text[]) to authenticated;

notify pgrst, 'reload schema';

commit;
