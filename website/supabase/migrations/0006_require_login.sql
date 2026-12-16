-- Ask visitors to sign up or log in before browsing (switch in Admin › Website › Homepage text).
alter table public.site_settings add column if not exists require_login boolean not null default true;
update public.site_settings set require_login = true where id = 1;
