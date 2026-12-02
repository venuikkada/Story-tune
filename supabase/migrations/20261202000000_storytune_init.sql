-- =====================================================================
-- StoryTune – database setup
-- Run this once on a new Supabase project (SQL editor, or `supabase db push`).
-- Created by Venu Brushwood
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Small helpers
-- ---------------------------------------------------------------------

-- URL-safe random token (18 bytes -> 24 characters). Used for share links.
create or replace function public.random_token(n_bytes int default 18)
returns text
language sql
volatile
set search_path = ''
as $$
  select translate(encode(extensions.gen_random_bytes(n_bytes), 'base64'), '+/=', '-_')
$$;

-- Date cast that never fails (bad input -> null).
create or replace function public.try_date(t text)
returns date
language plpgsql
immutable
set search_path = ''
as $$
begin
  if t is null or t = '' then
    return null;
  end if;
  return t::date;
exception when others then
  return null;
end
$$;

-- Referral code like ST7KQ2MX (no confusing letters such as O/0, I/1).
create or replace function public.new_referral_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := 'ST';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles p where p.referral_code = code);
  end loop;
  return code;
end
$$;

-- ---------------------------------------------------------------------
-- Profiles (one per signed-up user)
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  referral_code text not null unique default public.new_referral_code(),
  country text,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  );
$$;

-- Customers may only change their own name and country.
create or replace function public.profiles_protect()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    new.id := old.id;
    new.email := old.email;
    new.role := old.role;
    new.referral_code := old.referral_code;
    new.created_at := old.created_at;
  end if;
  return new;
end
$$;

create trigger profiles_protect
before update on public.profiles
for each row execute function public.profiles_protect();

-- Create a profile automatically when someone signs up (email or Google).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')
  )
  on conflict (id) do nothing;
  return new;
end
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Orders (one song = one order; starts life as a draft)
-- ---------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity (start with 1001) unique,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'draft' check (status in (
    'draft',              -- customer is still filling the form
    'new',                -- submitted, waiting for payment
    'paid',               -- paid, lyrics being written
    'lyrics_ready',       -- AI lyrics ready for admin review (or change requested)
    'awaiting_approval',  -- sent to customer for approval
    'making_song',        -- customer approved, admin is making the song
    'delivered',          -- final song delivered
    'cancelled'
  )),

  -- The full story from the form (all 9 steps) as JSON.
  story jsonb not null default '{}'::jsonb,

  -- Copied from story.basics by a trigger, used for admin filters.
  person_name text,
  relation text,
  occasion text,
  occasion_date date,
  song_language text,
  music_style text,

  -- Package chosen in step 9
  package text check (package in ('short', 'full', 'video')),
  express boolean not null default false,
  country text,
  currency text check (currency in ('INR', 'USD')),
  consent boolean not null default false,
  referral_code_used text,

  -- Price (always calculated on the server, in paise / cents)
  price_snapshot jsonb,         -- what was priced when payment started
  amount_subtotal integer,
  discount_amount integer not null default 0,
  credit_applied integer not null default 0,
  amount_total integer,

  -- Payment
  payment_provider text check (payment_provider in ('razorpay', 'stripe', 'credit')),
  payment_order_id text,
  payment_id text,
  paid_at timestamptz,

  -- Lyrics (AI draft, edited by admin)
  lyrics jsonb,
  lyrics_status text not null default 'idle' check (lyrics_status in ('idle', 'generating', 'ready', 'error')),
  lyrics_error text,
  lyrics_generated_at timestamptz,
  change_request text,
  change_used boolean not null default false,
  approved_at timestamptz,

  -- Delivery
  song_audio_path text,
  song_video_path text,
  delivered_at timestamptz,
  share_token text not null unique default public.random_token(),

  -- Privacy
  story_deleted_at timestamptz,

  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_paid_idx on public.orders (paid_at);
create index orders_payment_order_idx on public.orders (payment_order_id);

-- Keeps customers from changing anything except their own story fields,
-- and keeps the summary columns in sync with the story JSON.
create or replace function public.orders_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  is_customer boolean := current_user in ('authenticated', 'anon') and not public.is_admin();
  r public.orders%rowtype;
begin
  if is_customer then
    if tg_op = 'INSERT' then
      new.status := 'draft';
      new.price_snapshot := null;
      new.amount_subtotal := null;
      new.discount_amount := 0;
      new.credit_applied := 0;
      new.amount_total := null;
      new.payment_provider := null;
      new.payment_order_id := null;
      new.payment_id := null;
      new.paid_at := null;
      new.lyrics := null;
      new.lyrics_status := 'idle';
      new.lyrics_error := null;
      new.lyrics_generated_at := null;
      new.change_request := null;
      new.change_used := false;
      new.approved_at := null;
      new.song_audio_path := null;
      new.song_video_path := null;
      new.delivered_at := null;
      new.share_token := public.random_token();
      new.story_deleted_at := null;
      new.admin_notes := null;
      new.created_at := now();
    else
      -- Start from the old row and copy only the fields a customer may edit.
      r := old;
      r.story := new.story;
      r.package := new.package;
      r.express := new.express;
      r.country := new.country;
      r.consent := new.consent;
      r.referral_code_used := new.referral_code_used;
      new := r;
    end if;
  end if;

  -- Summary columns from story.basics
  if new.story ? 'basics' then
    new.person_name := nullif(trim(new.story -> 'basics' ->> 'name'), '');
    new.relation := nullif(trim(new.story -> 'basics' ->> 'relation'), '');
    new.occasion := nullif(trim(new.story -> 'basics' ->> 'occasion'), '');
    new.occasion_date := public.try_date(new.story -> 'basics' ->> 'occasionDate');
    new.song_language := nullif(trim(coalesce(
      nullif(new.story -> 'basics' ->> 'languageOther', ''),
      new.story -> 'basics' ->> 'language'
    )), '');
    new.music_style := nullif(trim(new.story -> 'basics' ->> 'style'), '');
  end if;

  new.currency := case when new.country = 'IN' then 'INR' else 'USD' end;
  new.referral_code_used := nullif(upper(trim(new.referral_code_used)), '');
  new.updated_at := now();
  return new;
end
$$;

create trigger orders_before_write
before insert or update on public.orders
for each row execute function public.orders_before_write();

-- ---------------------------------------------------------------------
-- Order history (status changes) – shown on the order tracking page
-- ---------------------------------------------------------------------
create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  status text not null,
  note text,
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at);

create or replace function public.orders_log_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    insert into public.order_events (order_id, status) values (new.id, new.status);
  end if;
  return new;
end
$$;

create trigger orders_log_status
after update on public.orders
for each row execute function public.orders_log_status();

-- ---------------------------------------------------------------------
-- Media: photos, video clips and voice notes for an order
-- Files live in the private "story-media" bucket at
--   <user_id>/<order_id>/<file>
-- section examples: 'moment:<id>', 'person:<id>', 'struggle:<id>',
--   'memory:places', 'gallery', 'voice:life.childhood'
-- ---------------------------------------------------------------------
create table public.media (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('photo', 'video', 'voice')),
  section text not null,
  path text not null,
  thumb_path text,
  caption text,
  mime text,
  size_bytes integer,
  duration_sec numeric(7, 1),
  width integer,
  height integer,
  transcript text,
  created_at timestamptz not null default now()
);
create index media_order_idx on public.media (order_id, created_at);

create or replace function public.media_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  n int;
begin
  if tg_op = 'UPDATE' then
    -- customers may only edit the caption
    if current_user in ('authenticated', 'anon') and not public.is_admin() then
      new.id := old.id;
      new.order_id := old.order_id;
      new.user_id := old.user_id;
      new.kind := old.kind;
      new.section := old.section;
      new.path := old.path;
      new.thumb_path := old.thumb_path;
      new.transcript := old.transcript;
      new.created_at := old.created_at;
    end if;
    return new;
  end if;

  -- INSERT: enforce limits
  if new.kind = 'photo' then
    select count(*) into n from public.media m where m.order_id = new.order_id and m.kind = 'photo';
    if n >= 60 then
      raise exception 'PHOTO_LIMIT: You can add up to 60 photos in total.';
    end if;
    if new.section <> 'gallery' then
      select count(*) into n from public.media m
      where m.order_id = new.order_id and m.kind = 'photo' and m.section = new.section;
      if n >= 5 then
        raise exception 'SECTION_PHOTO_LIMIT: You can add up to 5 photos here.';
      end if;
    end if;
  elsif new.kind = 'video' then
    select count(*) into n from public.media m where m.order_id = new.order_id and m.kind = 'video';
    if n >= 5 then
      raise exception 'VIDEO_LIMIT: You can add up to 5 video clips.';
    end if;
    if coalesce(new.duration_sec, 0) > 31 then
      raise exception 'VIDEO_TOO_LONG: Video clips can be up to 30 seconds.';
    end if;
  elsif new.kind = 'voice' then
    select count(*) into n from public.media m where m.order_id = new.order_id and m.kind = 'voice';
    if n >= 40 then
      raise exception 'VOICE_LIMIT: You have reached the voice note limit for this song.';
    end if;
  end if;
  return new;
end
$$;

create trigger media_before_write
before insert or update on public.media
for each row execute function public.media_before_write();

-- ---------------------------------------------------------------------
-- Credits (referral rewards). Amounts in paise / cents.
-- Positive = earned, negative = spent.
-- ---------------------------------------------------------------------
create table public.credits (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount integer not null,
  currency text not null check (currency in ('INR', 'USD')),
  reason text not null,
  order_id uuid references public.orders (id) on delete set null,
  created_at timestamptz not null default now()
);
create index credits_user_idx on public.credits (user_id);

-- ---------------------------------------------------------------------
-- Reviews
-- ---------------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text,
  display_name text,
  show_on_home boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.reviews_protect()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.show_on_home := false;
    else
      new.show_on_home := old.show_on_home;
      new.order_id := old.order_id;
      new.user_id := old.user_id;
    end if;
  end if;
  return new;
end
$$;

create trigger reviews_protect
before insert or update on public.reviews
for each row execute function public.reviews_protect();

-- ---------------------------------------------------------------------
-- Row Level Security: customers see only their own data, admin sees all
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.orders enable row level security;
alter table public.order_events enable row level security;
alter table public.media enable row level security;
alter table public.credits enable row level security;
alter table public.reviews enable row level security;

create policy "profiles: read own or admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "profiles: update own or admin" on public.profiles
  for update to authenticated using (id = auth.uid() or public.is_admin());

create policy "orders: read own or admin" on public.orders
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "orders: create own draft" on public.orders
  for insert to authenticated with check (user_id = auth.uid());
create policy "orders: edit own draft or admin" on public.orders
  for update to authenticated
  using ((user_id = auth.uid() and status in ('draft', 'new')) or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
create policy "orders: delete own draft or admin" on public.orders
  for delete to authenticated
  using ((user_id = auth.uid() and status = 'draft') or public.is_admin());

create policy "order_events: read own or admin" on public.order_events
  for select to authenticated using (
    public.is_admin() or exists (
      select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()
    )
  );

create policy "media: read own or admin" on public.media
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "media: add to own open order" on public.media
  for insert to authenticated with check (
    user_id = auth.uid() and exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = auth.uid() and o.status in ('draft', 'new')
    )
  );
create policy "media: edit own open order or admin" on public.media
  for update to authenticated using (
    public.is_admin() or (user_id = auth.uid() and exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = auth.uid() and o.status in ('draft', 'new')
    ))
  );
create policy "media: delete own open order or admin" on public.media
  for delete to authenticated using (
    public.is_admin() or (user_id = auth.uid() and exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = auth.uid() and o.status in ('draft', 'new')
    ))
  );

create policy "credits: read own or admin" on public.credits
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

create policy "reviews: public homepage reviews" on public.reviews
  for select to anon, authenticated using (show_on_home or user_id = auth.uid() or public.is_admin());
create policy "reviews: add for own delivered song" on public.reviews
  for insert to authenticated with check (
    user_id = auth.uid() and exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = auth.uid() and o.status = 'delivered'
    )
  );
create policy "reviews: edit own or admin" on public.reviews
  for update to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "reviews: delete admin" on public.reviews
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- Functions the app calls (RPC)
-- ---------------------------------------------------------------------

-- Is this a valid friend's referral code? (never your own code)
create or replace function public.check_referral_code(code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.referral_code = upper(trim(code))
      and p.id is distinct from auth.uid()
  );
$$;

-- Credit balance per currency for the signed-in user.
create or replace function public.my_credit_balance()
returns table (currency text, balance bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select c.currency, sum(c.amount)::bigint as balance
  from public.credits c
  where c.user_id = auth.uid()
  group by c.currency
  having sum(c.amount) > 0;
$$;

-- Admin dashboard numbers. "Today" and "this month" use Indian time by default.
create or replace function public.admin_stats(tz text default 'Asia/Kolkata')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  day_start timestamptz := date_trunc('day', now() at time zone tz) at time zone tz;
  month_start timestamptz := date_trunc('month', now() at time zone tz) at time zone tz;
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only admin can see stats';
  end if;

  select jsonb_build_object(
    'orders_today', (
      select count(*) from public.orders o
      where o.paid_at >= day_start and o.status <> 'cancelled'
    ),
    'orders_month', (
      select count(*) from public.orders o
      where o.paid_at >= month_start and o.status <> 'cancelled'
    ),
    'revenue_month', (
      select coalesce(jsonb_object_agg(s.currency, s.total), '{}'::jsonb)
      from (
        select o.currency, sum(o.amount_total) as total
        from public.orders o
        where o.paid_at >= month_start and o.status <> 'cancelled'
        group by o.currency
      ) s
    ),
    'pending', (
      select count(*) from public.orders o
      where o.status in ('paid', 'lyrics_ready', 'awaiting_approval', 'making_song')
    ),
    'express_pending', (
      select count(*) from public.orders o
      where o.express and o.status in ('paid', 'lyrics_ready', 'awaiting_approval', 'making_song')
    ),
    'awaiting_payment', (
      select count(*) from public.orders o where o.status = 'new'
    ),
    'by_status', (
      select coalesce(jsonb_object_agg(s.status, s.c), '{}'::jsonb)
      from (
        select o.status, count(*) as c from public.orders o
        where o.status <> 'draft' group by o.status
      ) s
    ),
    'top_languages', (
      select coalesce(jsonb_agg(jsonb_build_object('language', s.song_language, 'count', s.c) order by s.c desc), '[]'::jsonb)
      from (
        select o.song_language, count(*) as c from public.orders o
        where o.paid_at is not null and o.song_language is not null and o.status <> 'cancelled'
        group by o.song_language
        order by c desc
        limit 5
      ) s
    )
  ) into result;

  return result;
end
$$;

-- Values for the admin filter dropdowns.
create or replace function public.admin_filter_options()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admin';
  end if;
  return jsonb_build_object(
    'languages', (
      select coalesce(jsonb_agg(distinct o.song_language), '[]'::jsonb)
      from public.orders o where o.song_language is not null and o.status <> 'draft'
    ),
    'countries', (
      select coalesce(jsonb_agg(distinct o.country), '[]'::jsonb)
      from public.orders o where o.country is not null and o.status <> 'draft'
    )
  );
end
$$;

-- ---------------------------------------------------------------------
-- Storage buckets and rules
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('story-media', 'story-media', false, 52428800, array['image/*', 'video/*', 'audio/*'])
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, allowed_mime_types)
values ('songs', 'songs', false, array['audio/*', 'video/*', 'image/*', 'application/pdf'])
on conflict (id) do nothing;

-- story-media: <user_id>/<order_id>/<file>
create policy "story-media: read own or admin" on storage.objects
  for select to authenticated using (
    bucket_id = 'story-media'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

create policy "story-media: upload to own open order" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'story-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1 from public.orders o
      where o.id::text = (storage.foldername(name))[2]
        and o.user_id = auth.uid()
        and o.status in ('draft', 'new')
    )
  );

create policy "story-media: delete own or admin" on storage.objects
  for delete to authenticated using (
    bucket_id = 'story-media'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

-- songs: <order_id>/<file> – admin uploads, customer can read once delivered
create policy "songs: admin full access" on storage.objects
  for all to authenticated
  using (bucket_id = 'songs' and public.is_admin())
  with check (bucket_id = 'songs' and public.is_admin());

create policy "songs: owner reads delivered song" on storage.objects
  for select to authenticated using (
    bucket_id = 'songs'
    and exists (
      select 1 from public.orders o
      where o.id::text = (storage.foldername(name))[1]
        and o.user_id = auth.uid()
        and o.status = 'delivered'
    )
  );
