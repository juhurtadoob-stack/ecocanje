-- Etapa 2: catálogo de gestores y entregas de residuos.
-- Las entradas de stock se derivan de recycling_details + recyclings;
-- no se crea una segunda captura de recepciones.

-- Fail early when the source schema differs from the columns used by the
-- current recycling registration/history modules.
do $preflight$
declare
  v_table text;
  v_column text;
  v_relation oid;
  v_actual_type oid;
  v_expected_type oid;
  v_type_category "char";
begin
  for v_table, v_column in
    select * from (values
      ('public.profiles', 'id'), ('public.profiles', 'rol'),
      ('auth.users', 'id'),
      ('public.collection_points', 'id'), ('public.collection_points', 'nombre'), ('public.collection_points', 'estado'),
      ('public.materials', 'id'), ('public.materials', 'nombre'), ('public.materials', 'unidad'), ('public.materials', 'estado'),
      ('public.attendant_collection_points', 'encargado_id'), ('public.attendant_collection_points', 'punto_acopio_id'), ('public.attendant_collection_points', 'estado'),
      ('public.recyclings', 'id'), ('public.recyclings', 'usuario_id'), ('public.recyclings', 'punto_acopio_id'), ('public.recyclings', 'estado'),
      ('public.recycling_details', 'reciclaje_id'), ('public.recycling_details', 'material_id'), ('public.recycling_details', 'cantidad')
    ) as required_columns(table_name, column_name)
  loop
    v_relation := to_regclass(v_table);
    if v_relation is null or not exists (
      select 1 from pg_attribute a
       where a.attrelid = v_relation and a.attname = v_column
         and a.attnum > 0 and not a.attisdropped
    ) then
      raise exception 'Falta la columna requerida %.%', v_table, v_column;
    end if;
  end loop;

  select a.atttypid into v_expected_type from pg_attribute a
   where a.attrelid = 'public.collection_points'::regclass and a.attname = 'id' and not a.attisdropped;
  select t.typcategory into v_type_category from pg_type t where t.oid = v_expected_type;
  if v_type_category <> 'N' then
    raise exception 'collection_points.id debe ser numérico; la aplicación lo envía como número';
  end if;
  if format_type(v_expected_type, null) not in ('smallint', 'integer', 'bigint') then
    raise exception 'collection_points.id debe usar un tipo entero compatible con las claves relacionadas';
  end if;
  for v_table, v_column in
    select * from (values
      ('public.attendant_collection_points', 'punto_acopio_id'),
      ('public.recyclings', 'punto_acopio_id')
    ) as point_columns(table_name, column_name)
  loop
    select a.atttypid into v_actual_type from pg_attribute a
     where a.attrelid = to_regclass(v_table) and a.attname = v_column and not a.attisdropped;
    if v_actual_type is distinct from v_expected_type then
      raise exception 'El tipo de %.% no coincide con collection_points.id', v_table, v_column;
    end if;
  end loop;

  select a.atttypid into v_expected_type from pg_attribute a
   where a.attrelid = 'public.materials'::regclass and a.attname = 'id' and not a.attisdropped;
  select t.typcategory into v_type_category from pg_type t where t.oid = v_expected_type;
  if v_type_category <> 'N' then
    raise exception 'materials.id debe ser numérico; la aplicación lo envía como número';
  end if;
  if format_type(v_expected_type, null) not in ('smallint', 'integer', 'bigint') then
    raise exception 'materials.id debe usar un tipo entero compatible con las claves relacionadas';
  end if;
  select a.atttypid into v_actual_type from pg_attribute a
   where a.attrelid = 'public.recycling_details'::regclass and a.attname = 'material_id' and not a.attisdropped;
  if v_actual_type is distinct from v_expected_type then
    raise exception 'recycling_details.material_id no coincide con materials.id';
  end if;

  select a.atttypid into v_expected_type from pg_attribute a
   where a.attrelid = 'auth.users'::regclass and a.attname = 'id' and not a.attisdropped;
  for v_table, v_column in
    select * from (values
      ('public.profiles', 'id'), ('public.attendant_collection_points', 'encargado_id')
    ) as user_columns(table_name, column_name)
  loop
    select a.atttypid into v_actual_type from pg_attribute a
     where a.attrelid = to_regclass(v_table) and a.attname = v_column and not a.attisdropped;
    if v_actual_type is distinct from v_expected_type then
      raise exception 'El tipo de %.% no coincide con auth.users.id', v_table, v_column;
    end if;
  end loop;

  select a.atttypid into v_expected_type from pg_attribute a
   where a.attrelid = 'public.recyclings'::regclass and a.attname = 'id' and not a.attisdropped;
  select a.atttypid into v_actual_type from pg_attribute a
   where a.attrelid = 'public.recycling_details'::regclass and a.attname = 'reciclaje_id' and not a.attisdropped;
  if v_actual_type is distinct from v_expected_type then
    raise exception 'recycling_details.reciclaje_id no coincide con recyclings.id';
  end if;

  select a.atttypid into v_expected_type from pg_attribute a
   where a.attrelid = 'public.recyclings'::regclass and a.attname = 'id' and not a.attisdropped;
  if format_type(v_expected_type, null) not in ('smallint', 'integer', 'bigint') then
    raise exception 'recyclings.id debe usar un tipo entero compatible con las claves relacionadas';
  end if;

  select a.atttypid into v_expected_type from pg_attribute a
   where a.attrelid = 'auth.users'::regclass and a.attname = 'id' and not a.attisdropped;
  select a.atttypid into v_actual_type from pg_attribute a
   where a.attrelid = 'public.recyclings'::regclass and a.attname = 'usuario_id' and not a.attisdropped;
  if v_actual_type is distinct from v_expected_type then
    raise exception 'recyclings.usuario_id no coincide con auth.users.id';
  end if;
end;
$preflight$;

create table if not exists public.waste_recyclers (
  id bigint generated by default as identity primary key,
  name text not null check (length(btrim(name)) > 0),
  tax_id text,
  phone text,
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint waste_recyclers_tax_id_unique unique (tax_id)
);

do $migration$
declare
  point_id_type text;
  material_id_type text;
begin
  select format_type(a.atttypid, a.atttypmod)
    into point_id_type
    from pg_attribute a
   where a.attrelid = 'public.collection_points'::regclass
     and a.attname = 'id'
     and not a.attisdropped;

  select format_type(a.atttypid, a.atttypmod)
    into material_id_type
    from pg_attribute a
   where a.attrelid = 'public.materials'::regclass
     and a.attname = 'id'
     and not a.attisdropped;

  if point_id_type is null or material_id_type is null then
    raise exception 'No se encontraron los IDs de collection_points o materials';
  end if;

  execute format($ddl$
    create table if not exists public.waste_deliveries (
      id bigint generated by default as identity primary key,
      collection_point_id %s not null references public.collection_points(id),
      material_id %s not null references public.materials(id),
      recycler_id bigint not null references public.waste_recyclers(id),
      created_by uuid not null references auth.users(id),
      delivery_date date not null default current_date,
      quantity_sent numeric(12,3) not null check (quantity_sent > 0),
      quantity_received numeric(12,3) check (quantity_received >= 0),
      price_per_kg numeric(12,2) check (price_per_kg >= 0),
      amount_received numeric(14,2) not null default 0 check (amount_received >= 0),
      observations text,
      status text not null default 'pendiente'
        check (status in ('pendiente', 'completada', 'rechazada')),
      reviewed_by uuid references auth.users(id),
      reviewed_at timestamptz,
      created_at timestamptz not null default now(),
      constraint waste_deliveries_review_fields_check check (
        (status = 'pendiente' and reviewed_by is null and reviewed_at is null)
        or (status <> 'pendiente' and reviewed_by is not null and reviewed_at is not null)
      )
    )
  $ddl$, point_id_type, material_id_type);

  if not exists (
    select 1 from pg_attribute target
    join pg_attribute source on source.attrelid = 'public.collection_points'::regclass and source.attname = 'id'
   where target.attrelid = 'public.waste_deliveries'::regclass
     and target.attname = 'collection_point_id'
     and target.atttypid = source.atttypid
     and not target.attisdropped and not source.attisdropped
  ) then
    raise exception 'waste_deliveries.collection_point_id tiene un tipo incompatible';
  end if;
  if not exists (
    select 1 from pg_attribute target
    join pg_attribute source on source.attrelid = 'public.materials'::regclass and source.attname = 'id'
   where target.attrelid = 'public.waste_deliveries'::regclass
     and target.attname = 'material_id'
     and target.atttypid = source.atttypid
     and not target.attisdropped and not source.attisdropped
  ) then
    raise exception 'waste_deliveries.material_id tiene un tipo incompatible';
  end if;
 end;
$migration$;

create index if not exists waste_deliveries_point_material_status_idx
  on public.waste_deliveries (collection_point_id, material_id, status);
create index if not exists waste_deliveries_created_at_idx
  on public.waste_deliveries (created_at desc);

alter table public.waste_recyclers enable row level security;
alter table public.waste_deliveries enable row level security;
revoke all on public.waste_recyclers, public.waste_deliveries from anon, authenticated;
do $sequence_permissions$
declare
  v_sequence text;
begin
  for v_sequence in
    select pg_get_serial_sequence('public.waste_recyclers', 'id')
    union all
    select pg_get_serial_sequence('public.waste_deliveries', 'id')
  loop
    if v_sequence is not null then
      execute format('revoke all on sequence %s from anon, authenticated', v_sequence::regclass);
    end if;
  end loop;
end;
$sequence_permissions$;

create or replace function public.waste_require_role(p_expected_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p
     where p.id = auth.uid() and p.rol::text = p_expected_role
  ) then
    raise exception 'No tienes permiso para realizar esta operación' using errcode = '42501';
  end if;
end;
$function$;

create or replace function public.waste_current_point()
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_count integer;
  v_point_id bigint;
begin
  if auth.uid() is null then
    raise exception 'Se requiere una sesión autenticada' using errcode = '42501';
  end if;

  select count(*), min(a.punto_acopio_id::bigint)
    into v_count, v_point_id
    from public.attendant_collection_points a
    join public.collection_points cp on cp.id = a.punto_acopio_id
   where a.encargado_id = auth.uid()
     and a.estado::text = 'activo'
     and cp.estado::text = 'activo';

  if v_count <> 1 then
    raise exception 'El encargado debe tener exactamente un punto de acopio activo';
  end if;
  return v_point_id;
end;
$function$;

-- Todo reciclaje registrado representa material recibido físicamente.
-- Solo los registros cancelados se excluyen del inventario.
create or replace function public.waste_recycling_counts_as_stock(p_status text)
returns boolean
language sql
immutable
set search_path = ''
as $function$
  select p_status is not null and p_status <> 'cancelado'
$function$;

create or replace function public.waste_stock_for(p_point_id bigint, p_material_id bigint)
returns numeric
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce((
    select sum(rd.cantidad)::numeric
      from public.recyclings r
      join public.recycling_details rd on rd.reciclaje_id = r.id
     where r.punto_acopio_id::bigint = p_point_id
       and rd.material_id::bigint = p_material_id
       and public.waste_recycling_counts_as_stock(r.estado::text)
  ), 0) - coalesce((
    select sum(wd.quantity_sent)
      from public.waste_deliveries wd
     where wd.collection_point_id::bigint = p_point_id
       and wd.material_id::bigint = p_material_id
       and wd.status = 'completada'
  ), 0)
$function$;

create or replace function public.get_waste_inventory(p_collection_point_id bigint default null)
returns table (
  point_id bigint,
  point_name text,
  material_id bigint,
  material_name text,
  unit text,
  quantity_received numeric,
  quantity_delivered numeric,
  quantity_available numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_role text;
  v_point_id bigint;
begin
  select p.rol::text into v_role from public.profiles p where p.id = auth.uid();
  if v_role = 'encargado' then
    v_point_id := public.waste_current_point();
  elsif v_role <> 'administrador' or v_role is null then
    raise exception 'No tienes permiso para consultar el inventario' using errcode = '42501';
  else
    v_point_id := p_collection_point_id;
  end if;

  return query
  with selected_points as (
    select cp.id, cp.nombre
      from public.collection_points cp
     where (v_point_id is null or cp.id::bigint = v_point_id)
  ), incoming as (
    select r.punto_acopio_id::bigint as point_id,
           rd.material_id::bigint as material_id,
           sum(rd.cantidad)::numeric as quantity
      from public.recyclings r
      join public.recycling_details rd on rd.reciclaje_id = r.id
     where public.waste_recycling_counts_as_stock(r.estado::text)
     group by r.punto_acopio_id, rd.material_id
  ), outgoing as (
    select wd.collection_point_id::bigint as point_id,
           wd.material_id::bigint as material_id,
           sum(wd.quantity_sent)::numeric as quantity
      from public.waste_deliveries wd
     where wd.status = 'completada'
     group by wd.collection_point_id, wd.material_id
  )
  select sp.id::bigint, sp.nombre::text, m.id::bigint, m.nombre::text,
         m.unidad::text, coalesce(i.quantity, 0), coalesce(o.quantity, 0),
         coalesce(i.quantity, 0) - coalesce(o.quantity, 0)
    from selected_points sp
    cross join public.materials m
    left join incoming i on i.point_id = sp.id::bigint and i.material_id = m.id::bigint
    left join outgoing o on o.point_id = sp.id::bigint and o.material_id = m.id::bigint
   where coalesce(i.quantity, 0) > 0 or coalesce(o.quantity, 0) > 0 or m.estado::text = 'activo'
   order by sp.nombre, m.nombre;
end;
$function$;

create or replace function public.get_waste_recyclers()
returns table (id bigint, name text, tax_id text, phone text, address text, is_active boolean)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare v_role text;
begin
  select p.rol::text into v_role from public.profiles p where p.id = auth.uid();
  if v_role not in ('administrador', 'encargado') or v_role is null then
    raise exception 'No tienes permiso para consultar recicladoras' using errcode = '42501';
  end if;
  return query
    select wr.id, wr.name, wr.tax_id, wr.phone, wr.address, wr.is_active
      from public.waste_recyclers wr
     where v_role = 'administrador' or wr.is_active
     order by wr.name;
end;
$function$;

create or replace function public.save_waste_recycler(
  p_id bigint, p_name text, p_tax_id text, p_phone text, p_address text, p_is_active boolean
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare v_id bigint;
begin
  perform public.waste_require_role('administrador');
  if nullif(btrim(p_name), '') is null then raise exception 'El nombre es obligatorio'; end if;
  if p_id is null then
    insert into public.waste_recyclers(name, tax_id, phone, address, is_active)
    values (btrim(p_name), nullif(btrim(p_tax_id), ''), nullif(btrim(p_phone), ''), nullif(btrim(p_address), ''), coalesce(p_is_active, true))
    returning id into v_id;
  else
    update public.waste_recyclers
       set name = btrim(p_name), tax_id = nullif(btrim(p_tax_id), ''),
           phone = nullif(btrim(p_phone), ''), address = nullif(btrim(p_address), ''),
           is_active = coalesce(p_is_active, true), updated_at = now()
     where id = p_id returning id into v_id;
    if v_id is null then raise exception 'No se encontró la recicladora'; end if;
  end if;
  return v_id;
end;
$function$;

create or replace function public.get_waste_deliveries()
returns table (
  id bigint, delivery_date date, point_id bigint, point_name text,
  recycler_id bigint, recycler_name text, material_id bigint, material_name text,
  unit text, quantity_sent numeric, quantity_received numeric, price_per_kg numeric,
  amount_received numeric, observations text, status text, created_by uuid,
  reviewed_by uuid, reviewed_at timestamptz, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare v_role text; v_point_id bigint;
begin
  select p.rol::text into v_role from public.profiles p where p.id = auth.uid();
  if v_role = 'encargado' then
    v_point_id := public.waste_current_point();
  elsif v_role <> 'administrador' or v_role is null then
    raise exception 'No tienes permiso para consultar entregas' using errcode = '42501';
  end if;
  return query
    select wd.id, wd.delivery_date, wd.collection_point_id::bigint, cp.nombre::text,
           wd.recycler_id, wr.name, wd.material_id::bigint, m.nombre::text, m.unidad::text,
           wd.quantity_sent, wd.quantity_received, wd.price_per_kg, wd.amount_received,
           wd.observations, wd.status, wd.created_by, wd.reviewed_by, wd.reviewed_at, wd.created_at
      from public.waste_deliveries wd
      join public.collection_points cp on cp.id = wd.collection_point_id
      join public.waste_recyclers wr on wr.id = wd.recycler_id
      join public.materials m on m.id = wd.material_id
     where v_role = 'administrador' or wd.collection_point_id::bigint = v_point_id
     order by wd.created_at desc;
end;
$function$;

create or replace function public.create_waste_delivery(
  p_recycler_id bigint, p_material_id bigint, p_quantity numeric,
  p_delivery_date date default current_date, p_observations text default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare v_point_id bigint; v_id bigint; v_stock numeric; v_reserved numeric;
begin
  perform public.waste_require_role('encargado');
  v_point_id := public.waste_current_point();
  if p_quantity is null or p_quantity <= 0 then raise exception 'La cantidad debe ser mayor que cero'; end if;
  if not exists (select 1 from public.waste_recyclers wr where wr.id = p_recycler_id and wr.is_active) then
    raise exception 'Selecciona una recicladora activa';
  end if;
  if not exists (select 1 from public.materials m where m.id::bigint = p_material_id and m.estado::text = 'activo') then
    raise exception 'Selecciona un material activo';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_point_id::text || ':' || p_material_id::text, 0));
  v_stock := public.waste_stock_for(v_point_id, p_material_id);
  select coalesce(sum(wd.quantity_sent), 0) into v_reserved
    from public.waste_deliveries wd
   where wd.collection_point_id::bigint = v_point_id
     and wd.material_id::bigint = p_material_id
     and wd.status = 'pendiente';
  if p_quantity + v_reserved > v_stock then
    raise exception 'La cantidad supera el inventario disponible después de considerar entregas pendientes (%).', greatest(v_stock - v_reserved, 0);
  end if;
  insert into public.waste_deliveries(collection_point_id, material_id, recycler_id, created_by, delivery_date, quantity_sent, observations)
  values (v_point_id, p_material_id, p_recycler_id, auth.uid(), coalesce(p_delivery_date, current_date), p_quantity, nullif(btrim(p_observations), ''))
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.review_waste_delivery(
  p_delivery_id bigint, p_action text, p_quantity_received numeric default null,
  p_price_per_kg numeric default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare v_delivery public.waste_deliveries%rowtype; v_stock numeric; v_amount numeric;
begin
  perform public.waste_require_role('administrador');
  select * into v_delivery from public.waste_deliveries where id = p_delivery_id for update;
  if not found then raise exception 'No se encontró la entrega'; end if;
  if v_delivery.status <> 'pendiente' then raise exception 'Solo se pueden revisar entregas pendientes'; end if;
  if p_action = 'rechazar' then
    update public.waste_deliveries set status = 'rechazada', reviewed_by = auth.uid(), reviewed_at = now()
     where id = p_delivery_id;
    return;
  end if;
  if p_action <> 'confirmar' then raise exception 'Acción de revisión no válida'; end if;
  if p_quantity_received is null or p_quantity_received < 0 then raise exception 'El peso recibido no puede ser negativo'; end if;
  if p_quantity_received > v_delivery.quantity_sent then raise exception 'El peso recibido no puede superar el peso enviado'; end if;
  if p_price_per_kg is not null and p_price_per_kg < 0 then raise exception 'El precio no puede ser negativo'; end if;
  if p_price_per_kg is not null and not exists (
    select 1 from public.materials m
     where m.id::bigint = v_delivery.material_id::bigint
       and lower(btrim(m.unidad)) = 'kg'
  ) then
    raise exception 'El precio por kilogramo solo aplica a materiales medidos en kg';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_delivery.collection_point_id::text || ':' || v_delivery.material_id::text, 0));
  v_stock := public.waste_stock_for(v_delivery.collection_point_id::bigint, v_delivery.material_id::bigint);
  if v_delivery.quantity_sent > v_stock then
    raise exception 'El inventario disponible ya no alcanza para confirmar esta entrega (% kg)', v_stock;
  end if;
  v_amount := case when p_price_per_kg is null then 0 else round(p_quantity_received * p_price_per_kg, 2) end;
  update public.waste_deliveries
     set status = 'completada', quantity_received = p_quantity_received,
         price_per_kg = p_price_per_kg, amount_received = v_amount,
         reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_delivery_id;
end;
$function$;

revoke all on function public.waste_require_role(text) from public, anon, authenticated;
revoke all on function public.waste_current_point() from public, anon, authenticated;
revoke all on function public.waste_recycling_counts_as_stock(text) from public, anon, authenticated;
revoke all on function public.waste_stock_for(bigint, bigint) from public, anon, authenticated;
revoke all on function public.get_waste_inventory(bigint) from public, anon, authenticated;
revoke all on function public.get_waste_recyclers() from public, anon, authenticated;
revoke all on function public.save_waste_recycler(bigint, text, text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.get_waste_deliveries() from public, anon, authenticated;
revoke all on function public.create_waste_delivery(bigint, bigint, numeric, date, text) from public, anon, authenticated;
revoke all on function public.review_waste_delivery(bigint, text, numeric, numeric) from public, anon, authenticated;

grant execute on function public.get_waste_inventory(bigint) to authenticated;
grant execute on function public.get_waste_recyclers() to authenticated;
grant execute on function public.save_waste_recycler(bigint, text, text, text, text, boolean) to authenticated;
grant execute on function public.get_waste_deliveries() to authenticated;
grant execute on function public.create_waste_delivery(bigint, bigint, numeric, date, text) to authenticated;
grant execute on function public.review_waste_delivery(bigint, text, numeric, numeric) to authenticated;

