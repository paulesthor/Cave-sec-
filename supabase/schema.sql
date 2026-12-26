-- Cave à vin : à coller dans Supabase > SQL Editor > Run.
-- Ne crée que des objets préfixés « vin_ » : rien d'existant n'est modifié.
-- Peut être relancé sans danger.

create table if not exists public.vin_caves (
  id uuid primary key default gen_random_uuid(),
  nom text not null default 'Ma cave' check (char_length(nom) between 1 and 80),
  proprietaire uuid not null unique references auth.users (id) on delete cascade,
  cree_le timestamptz not null default now()
);

create table if not exists public.vin_membres (
  cave_id uuid not null references public.vin_caves (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  primary key (cave_id, user_id)
);
create index if not exists vin_membres_user on public.vin_membres (user_id);

create table if not exists public.vin_bouteilles (
  id uuid primary key,
  cave_id uuid not null references public.vin_caves (id) on delete cascade,
  nom text not null check (char_length(nom) between 1 and 200),
  couleur text not null check (couleur in ('rouge', 'blanc', 'rose', 'effervescent', 'liquoreux')),
  appellation text,
  millesime int check (millesime between 1800 and 2200),
  quantite int not null check (quantite between 0 and 9999),
  entree date not null default current_date,
  emplacement text,
  boire_de int check (boire_de between 1800 and 2300),
  boire_jusqua int check (boire_jusqua between 1800 and 2300),
  notes text,
  photo uuid,
  cree_le timestamptz not null default now(),
  check (boire_jusqua >= boire_de)
);
alter table public.vin_bouteilles add column if not exists magnum boolean not null default false;
create index if not exists vin_bouteilles_cave on public.vin_bouteilles (cave_id);

-- Photos réduites (JPEG en base64), à part pour ne pas les retélécharger à chaque synchro.
create table if not exists public.vin_photos (
  id uuid primary key,
  cave_id uuid not null references public.vin_caves (id) on delete cascade,
  image text not null check (image like 'data:image/jpeg;base64,%' and char_length(image) < 200000)
);
create index if not exists vin_photos_cave on public.vin_photos (cave_id);

create table if not exists public.vin_sorties (
  id uuid primary key,
  cave_id uuid not null references public.vin_caves (id) on delete cascade,
  bouteille_id uuid references public.vin_bouteilles (id) on delete set null,
  nom text not null,
  millesime int,
  bue_le date not null default current_date,
  note int check (note between 1 and 5),
  commentaire text,
  cree_le timestamptz not null default now()
);
create index if not exists vin_sorties_cave on public.vin_sorties (cave_id);
create index if not exists vin_sorties_bouteille on public.vin_sorties (bouteille_id);

-- Une bouteille bue baisse le stock ; annuler la sortie la remet en cave.
create or replace function public.vin_maj_stock() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.vin_bouteilles set quantite = greatest(quantite - 1, 0)
      where id = new.bouteille_id and cave_id = new.cave_id;
  else
    update public.vin_bouteilles set quantite = quantite + 1
      where id = old.bouteille_id and cave_id = old.cave_id;
  end if;
  return null;
end $$;
drop trigger if exists vin_stock on public.vin_sorties;
create trigger vin_stock after insert or delete on public.vin_sorties
  for each row execute function public.vin_maj_stock();

-- Droits : chacun ne voit que les caves dont il est membre.
create or replace function public.vin_est_membre(cave uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vin_membres where cave_id = cave and user_id = (select auth.uid()));
$$;

-- Donne la cave de la personne connectée, en la créant à la première connexion.
create or replace function public.vin_ma_cave() returns uuid
language plpgsql security definer set search_path = '' as $$
declare cave uuid;
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  insert into public.vin_caves (proprietaire) values (auth.uid()) on conflict (proprietaire) do nothing;
  select id into cave from public.vin_caves where proprietaire = auth.uid();
  insert into public.vin_membres (cave_id, user_id, email)
    select cave, id, coalesce(email, '') from auth.users where id = auth.uid()
    on conflict do nothing;
  return cave;
end $$;

-- Partage sa propre cave avec un compte existant.
create or replace function public.vin_partager(adresse text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare cave uuid; invite uuid;
begin
  select id into cave from public.vin_caves where proprietaire = auth.uid();
  if cave is null then raise exception 'aucune cave'; end if;
  select id into invite from auth.users where lower(email) = lower(trim(adresse)) limit 1;
  if invite is null then return false; end if;
  insert into public.vin_membres (cave_id, user_id, email)
    values (cave, invite, lower(trim(adresse))) on conflict do nothing;
  return true;
end $$;

alter table public.vin_caves enable row level security;
alter table public.vin_membres enable row level security;
alter table public.vin_bouteilles enable row level security;
alter table public.vin_sorties enable row level security;
alter table public.vin_photos enable row level security;

drop policy if exists vin_caves_lire on public.vin_caves;
create policy vin_caves_lire on public.vin_caves for select to authenticated
  using (public.vin_est_membre(id));
drop policy if exists vin_membres_lire on public.vin_membres;
create policy vin_membres_lire on public.vin_membres for select to authenticated
  using (public.vin_est_membre(cave_id));
-- Le propriétaire peut retirer quelqu'un, et un invité peut partir.
drop policy if exists vin_membres_retirer on public.vin_membres;
create policy vin_membres_retirer on public.vin_membres for delete to authenticated
  using ((user_id = (select auth.uid())) <> exists (
    select 1 from public.vin_caves c where c.id = cave_id and c.proprietaire = (select auth.uid())));
drop policy if exists vin_bouteilles_membres on public.vin_bouteilles;
create policy vin_bouteilles_membres on public.vin_bouteilles for all to authenticated
  using (public.vin_est_membre(cave_id)) with check (public.vin_est_membre(cave_id));
drop policy if exists vin_sorties_membres on public.vin_sorties;
create policy vin_sorties_membres on public.vin_sorties for all to authenticated
  using (public.vin_est_membre(cave_id)) with check (public.vin_est_membre(cave_id));
drop policy if exists vin_photos_membres on public.vin_photos;
create policy vin_photos_membres on public.vin_photos for all to authenticated
  using (public.vin_est_membre(cave_id)) with check (public.vin_est_membre(cave_id));

revoke all on public.vin_caves, public.vin_membres, public.vin_bouteilles, public.vin_sorties, public.vin_photos from anon, authenticated;
grant select on public.vin_caves to authenticated;
grant select, delete on public.vin_membres to authenticated;
grant select, insert, update, delete on public.vin_bouteilles, public.vin_sorties, public.vin_photos to authenticated;

revoke execute on function public.vin_est_membre(uuid), public.vin_ma_cave(), public.vin_partager(text), public.vin_maj_stock() from public, anon;
grant execute on function public.vin_est_membre(uuid), public.vin_ma_cave(), public.vin_partager(text) to authenticated;
