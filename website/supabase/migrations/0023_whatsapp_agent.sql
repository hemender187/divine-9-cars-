-- Own WhatsApp AI agent: contacts and messages (applied live as "whatsapp_agent").
create table if not exists public.wa_contacts (
  wa_id text primary key check (wa_id ~ '^[0-9]{8,15}$'),
  name text,
  enquiry_id uuid references public.enquiries(id) on delete set null,
  opted_out boolean not null default false,
  human_takeover boolean not null default false,
  updated_at timestamptz not null default now()
);
create table if not exists public.wa_messages (
  id uuid primary key default gen_random_uuid(),
  wa_id text not null references public.wa_contacts(wa_id) on delete cascade,
  direction text not null check (direction in ('in','out')),
  body text not null check (char_length(body) <= 4096),
  meta_id text unique,
  created_at timestamptz not null default now()
);
create index if not exists wa_messages_contact_idx on public.wa_messages (wa_id, created_at desc);
alter table public.wa_contacts enable row level security;
alter table public.wa_messages enable row level security;
drop policy if exists "wa_contacts: staff" on public.wa_contacts;
create policy "wa_contacts: staff" on public.wa_contacts for all to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists "wa_messages: staff read" on public.wa_messages;
create policy "wa_messages: staff read" on public.wa_messages for select to authenticated using (public.is_staff());
grant select, update on public.wa_contacts to authenticated;
grant select on public.wa_messages to authenticated;
