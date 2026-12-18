-- CRM: lead pipeline on top of enquiries + typed activity timeline.
alter table public.enquiries drop constraint if exists enquiries_kind_check;
alter table public.enquiries add constraint enquiries_kind_check check (kind in ('car','parts','contact','manual'));
alter table public.enquiries drop constraint if exists enquiries_check;
alter table public.enquiries add constraint enquiries_check check (kind in ('car','contact','manual') or items is not null);

alter table public.enquiries
  add column if not exists stage text not null default 'new',
  add column if not exists temperature text not null default 'warm',
  add column if not exists source text not null default 'website',
  add column if not exists next_follow_up timestamptz,
  add column if not exists assigned_to uuid references public.profiles(id) on delete set null,
  add column if not exists budget bigint,
  add column if not exists deal_value bigint,
  add column if not exists interested_in text,
  add column if not exists city text,
  add column if not exists lost_reason text,
  add column if not exists closed_at timestamptz;

alter table public.enquiries drop constraint if exists enquiries_stage_check;
alter table public.enquiries add constraint enquiries_stage_check check (stage in ('new','contacted','interested','test_drive','negotiation','won','lost'));
alter table public.enquiries drop constraint if exists enquiries_temperature_check;
alter table public.enquiries add constraint enquiries_temperature_check check (temperature in ('hot','warm','cold'));
alter table public.enquiries drop constraint if exists enquiries_source_check;
alter table public.enquiries add constraint enquiries_source_check check (source in ('website','walk_in','phone','whatsapp','referral','social','other'));
alter table public.enquiries drop constraint if exists enquiries_crm_text_check;
alter table public.enquiries add constraint enquiries_crm_text_check check (
  coalesce(char_length(interested_in),0) <= 200 and coalesce(char_length(city),0) <= 80 and coalesce(char_length(lost_reason),0) <= 300
  and (budget is null or budget between 0 and 1000000000) and (deal_value is null or deal_value between 0 and 1000000000));

update public.enquiries set stage = case status when 'contacted' then 'contacted' when 'in_progress' then 'interested' when 'closed' then 'won' else 'new' end
where stage = 'new' and status <> 'new';

create index if not exists enquiries_stage_idx on public.enquiries (stage, created_at desc);
create index if not exists enquiries_follow_idx on public.enquiries (next_follow_up) where next_follow_up is not null;

-- Insert guard: only staff may create manual leads or set CRM fields.
create or replace function public.guard_enquiry()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.kind = 'car' and new.car_id is null then
    raise exception 'A car enquiry needs a car' using errcode = '23514';
  end if;
  if public.is_api_request() and tg_op = 'INSERT' then
    if public.is_staff() and new.kind = 'manual' then
      new.buyer_id := null; new.status := 'new';
      if new.assigned_to is null then new.assigned_to := auth.uid(); end if;
    else
      if new.kind = 'manual' then raise exception 'Not allowed' using errcode = '42501'; end if;
      new.buyer_id := auth.uid(); new.status := 'new';
      new.stage := 'new'; new.temperature := 'warm'; new.source := 'website';
      new.next_follow_up := null; new.assigned_to := null; new.budget := null; new.deal_value := null;
      new.interested_in := null; new.lost_reason := null; new.closed_at := null;
    end if;
  end if;
  return new;
end $$;

-- Keep the simple status and the CRM stage in step (runs after the guards).
create or replace function public.sync_enquiry_stage()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    new.status := case new.stage when 'new' then 'new' when 'contacted' then 'contacted' when 'won' then 'closed' when 'lost' then 'closed' else 'in_progress' end;
  elsif new.status is distinct from old.status then
    new.stage := case new.status when 'new' then 'new' when 'contacted' then 'contacted' when 'closed' then 'won' else 'interested' end;
  end if;
  if new.stage in ('won','lost') then new.closed_at := coalesce(new.closed_at, now()); new.next_follow_up := null;
  else new.closed_at := null; end if;
  return new;
end $$;
drop trigger if exists enquiries_zz_stage on public.enquiries;
create trigger enquiries_zz_stage before insert or update on public.enquiries for each row execute function public.sync_enquiry_stage();

-- Manual leads typed in by staff don't need an email alert.
drop trigger if exists enquiries_notify_email on public.enquiries;
create trigger enquiries_notify_email after insert on public.enquiries for each row when (new.kind <> 'manual') execute function private.notify_new_enquiry();

-- Timeline: notes get a type, and stage moves are logged automatically.
alter table public.enquiry_notes add column if not exists kind text not null default 'note';
alter table public.enquiry_notes drop constraint if exists enquiry_notes_kind_check;
alter table public.enquiry_notes add constraint enquiry_notes_kind_check check (kind in ('note','call','whatsapp','email','meeting','test_drive','stage'));

create or replace function public.log_enquiry_stage()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.stage is distinct from old.stage then
    insert into enquiry_notes (enquiry_id, author_id, body, kind)
    values (new.id, auth.uid(), 'Stage: ' || old.stage || ' → ' || new.stage || coalesce(' (' || nullif(new.lost_reason,'') || ')', ''), 'stage');
  end if;
  return new;
end $$;
drop trigger if exists enquiries_stage_log on public.enquiries;
create trigger enquiries_stage_log after update on public.enquiries for each row execute function public.log_enquiry_stage();
revoke execute on function public.log_enquiry_stage() from public, anon, authenticated;
