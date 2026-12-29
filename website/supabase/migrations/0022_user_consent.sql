-- Consent each user gives once (listing/selling their car and being contacted). Applied live as "user_consent".
alter table public.profiles
  add column if not exists consent_at timestamptz,
  add column if not exists consent_version text;
create or replace function public.record_consent(p_version text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare v_at timestamptz := now();
begin
  if auth.uid() is null then raise exception 'Please sign in' using errcode = '42501'; end if;
  if p_version is null or char_length(p_version) > 20 then raise exception 'Bad version' using errcode = '22023'; end if;
  update public.profiles set consent_at = v_at, consent_version = p_version where id = auth.uid();
  return v_at;
end $$;
revoke execute on function public.record_consent(text) from public, anon;
grant execute on function public.record_consent(text) to authenticated;
