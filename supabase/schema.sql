-- StockTienda: esquema de base de datos para Supabase (PostgreSQL).
-- Ejecutar una vez en el SQL Editor del proyecto.
--
-- Todo usa el prefijo stk_ para poder convivir con otras apps en el mismo
-- proyecto. StockTienda tiene su propio registro de usuarios (no usa
-- Supabase Auth): las contraseñas se guardan con bcrypt (pgcrypto) y cada
-- inicio de sesión genera un token aleatorio.
--
-- Las tablas NO se pueden leer ni escribir directamente desde la app:
-- RLS está activado sin políticas. La app solo llama a las funciones stk_*,
-- que validan el token y trabajan únicamente con los datos de ese usuario.

create extension if not exists pgcrypto with schema extensions;

-- ---------- Tablas ----------
create table if not exists public.stk_users (
  id            uuid primary key default gen_random_uuid(),
  username      text not null unique check (username ~ '^[a-z0-9_.]{3,30}$'),
  full_name     text not null,
  password_hash text not null,
  created_at    timestamptz not null default now()
);

create table if not exists public.stk_sessions (
  token      text primary key,
  user_id    uuid not null references public.stk_users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);

create table if not exists public.stk_products (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.stk_users (id) on delete cascade,
  code        text not null,
  name        text not null,
  category    text not null default 'Otros',
  price       numeric(10, 2) not null check (price >= 0),
  stock       integer not null check (stock >= 0),
  min_stock   integer not null default 5 check (min_stock >= 0),
  supplier    text not null default '',
  description text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, code)
);

create table if not exists public.stk_sales (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.stk_users (id) on delete cascade,
  number         integer not null,
  customer       text not null default 'Cliente general',
  payment_method text not null default 'Efectivo',
  items          jsonb not null,
  total          numeric(10, 2) not null,
  status         text not null default 'completada' check (status in ('completada', 'anulada')),
  created_at     timestamptz not null default now(),
  cancelled_at   timestamptz,
  unique (user_id, number)
);

alter table public.stk_users    enable row level security;
alter table public.stk_sessions enable row level security;
alter table public.stk_products enable row level security;
alter table public.stk_sales    enable row level security;
revoke all on public.stk_users, public.stk_sessions, public.stk_products, public.stk_sales from anon, authenticated;

-- ---------- Ayudantes ----------
create or replace function public.stk_uid(p_token text)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select user_id into v from stk_sessions where token = p_token and expires_at > now();
  if v is null then raise exception 'Tu sesión expiró. Vuelve a iniciar sesión.'; end if;
  return v;
end $$;

create or replace function public.stk_product_json(p stk_products)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', p.id, 'code', p.code, 'name', p.name, 'category', p.category, 'price', p.price,
    'stock', p.stock, 'minStock', p.min_stock, 'supplier', p.supplier, 'description', p.description,
    'createdAt', p.created_at, 'updatedAt', p.updated_at)
$$;

create or replace function public.stk_sale_json(s stk_sales)
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', s.id, 'number', s.number, 'customer', s.customer, 'paymentMethod', s.payment_method,
    'items', s.items, 'total', s.total, 'status', s.status,
    'createdAt', s.created_at, 'cancelledAt', s.cancelled_at)
$$;

-- ---------- Usuarios ----------
create or replace function public.stk_register(p_username text, p_full_name text, p_password text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user stk_users;
  v_token text := encode(gen_random_bytes(32), 'hex');
begin
  p_username := lower(trim(p_username));
  p_full_name := trim(p_full_name);
  if p_full_name = '' then raise exception 'Escribe tu nombre.'; end if;
  if p_username !~ '^[a-z0-9_.]{3,30}$' then
    raise exception 'Usuario inválido: 3 a 30 letras, números, punto o guion bajo.';
  end if;
  if length(p_password) < 6 then raise exception 'La contraseña debe tener al menos 6 caracteres.'; end if;
  if exists (select 1 from stk_users where username = p_username) then
    raise exception 'Ese usuario ya existe.';
  end if;

  insert into stk_users (username, full_name, password_hash)
  values (p_username, left(p_full_name, 60), crypt(p_password, gen_salt('bf')))
  returning * into v_user;
  insert into stk_sessions (token, user_id) values (v_token, v_user.id);

  return jsonb_build_object('token', v_token,
    'user', jsonb_build_object('id', v_user.id, 'username', v_user.username, 'fullName', v_user.full_name));
end $$;

create or replace function public.stk_login(p_username text, p_password text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user stk_users;
  v_token text := encode(gen_random_bytes(32), 'hex');
begin
  select * into v_user from stk_users where username = lower(trim(p_username));
  if v_user.id is null or v_user.password_hash <> crypt(p_password, v_user.password_hash) then
    raise exception 'Usuario o contraseña incorrectos.';
  end if;
  delete from stk_sessions where user_id = v_user.id and expires_at < now();
  insert into stk_sessions (token, user_id) values (v_token, v_user.id);
  return jsonb_build_object('token', v_token,
    'user', jsonb_build_object('id', v_user.id, 'username', v_user.username, 'fullName', v_user.full_name));
end $$;

create or replace function public.stk_me(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_user stk_users;
begin
  select u.* into v_user from stk_sessions s join stk_users u on u.id = s.user_id
   where s.token = p_token and s.expires_at > now();
  if v_user.id is null then return null; end if;
  return jsonb_build_object('id', v_user.id, 'username', v_user.username, 'fullName', v_user.full_name);
end $$;

create or replace function public.stk_logout(p_token text)
returns void language sql security definer set search_path = public as $$
  delete from stk_sessions where token = p_token
$$;

-- ---------- Productos ----------
create or replace function public.stk_products_list(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := stk_uid(p_token);
begin
  return coalesce((select jsonb_agg(stk_product_json(p) order by p.name)
                     from stk_products p where p.user_id = v_uid), '[]'::jsonb);
end $$;

-- p_id null = crear; si no, editar. p: {code, name, category, price, stock, minStock, supplier, description}
create or replace function public.stk_product_save(p_token text, p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := stk_uid(p_token);
  v_row stk_products;
  v_code text := upper(trim(p ->> 'code'));
begin
  if exists (select 1 from stk_products where user_id = v_uid and code = v_code and id is distinct from p_id) then
    raise exception 'Ya existe un producto con el código %.', v_code;
  end if;
  if p_id is null then
    insert into stk_products (user_id, code, name, category, price, stock, min_stock, supplier, description)
    values (v_uid, v_code, trim(p ->> 'name'), p ->> 'category', (p ->> 'price')::numeric,
            (p ->> 'stock')::integer, (p ->> 'minStock')::integer,
            coalesce(p ->> 'supplier', ''), coalesce(p ->> 'description', ''))
    returning * into v_row;
  else
    update stk_products set
      code = v_code, name = trim(p ->> 'name'), category = p ->> 'category',
      price = (p ->> 'price')::numeric, stock = (p ->> 'stock')::integer,
      min_stock = (p ->> 'minStock')::integer, supplier = coalesce(p ->> 'supplier', ''),
      description = coalesce(p ->> 'description', ''), updated_at = now()
    where id = p_id and user_id = v_uid
    returning * into v_row;
    if v_row.id is null then raise exception 'El producto ya no existe.'; end if;
  end if;
  return stk_product_json(v_row);
end $$;

create or replace function public.stk_product_delete(p_token text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from stk_products where id = p_id and user_id = stk_uid(p_token);
end $$;

-- Inserta varios productos de una vez, saltando los códigos que ya existan.
create or replace function public.stk_products_seed(p_token text, p_rows jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := stk_uid(p_token);
  v_count integer;
begin
  insert into stk_products (user_id, code, name, category, price, stock, min_stock, supplier)
  select v_uid, upper(r ->> 'code'), r ->> 'name', r ->> 'category', (r ->> 'price')::numeric,
         (r ->> 'stock')::integer, (r ->> 'minStock')::integer, coalesce(r ->> 'supplier', '')
    from jsonb_array_elements(p_rows) r
  on conflict (user_id, code) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ---------- Ventas ----------
create or replace function public.stk_sales_list(p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := stk_uid(p_token);
begin
  return coalesce((select jsonb_agg(stk_sale_json(s) order by s.number desc)
                     from stk_sales s where s.user_id = v_uid), '[]'::jsonb);
end $$;

-- Registra una venta: valida y descuenta existencias en la misma transacción.
-- p_items: [{"product_id": "...", "qty": 2}, ...]
create or replace function public.stk_sale_create(p_token text, p_items jsonb, p_customer text, p_payment text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := stk_uid(p_token);
  v_item  jsonb;
  v_prod  stk_products;
  v_qty   integer;
  v_lines jsonb := '[]'::jsonb;
  v_total numeric(10, 2) := 0;
  v_sale  stk_sales;
begin
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Agrega al menos un producto a la venta.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'qty')::integer;
    if v_qty is null or v_qty <= 0 then raise exception 'Las cantidades deben ser enteros mayores que 0.'; end if;

    select * into v_prod from stk_products
     where id = (v_item ->> 'product_id')::uuid and user_id = v_uid for update;
    if v_prod.id is null then raise exception 'Uno de los productos ya no existe.'; end if;
    if v_prod.stock < v_qty then
      raise exception 'No hay suficientes existencias de "%" (quedan %).', v_prod.name, v_prod.stock;
    end if;

    update stk_products set stock = stock - v_qty, updated_at = now() where id = v_prod.id;
    v_lines := v_lines || jsonb_build_object(
      'productId', v_prod.id, 'code', v_prod.code, 'name', v_prod.name,
      'price', v_prod.price, 'qty', v_qty, 'subtotal', round(v_prod.price * v_qty, 2));
    v_total := v_total + round(v_prod.price * v_qty, 2);
  end loop;

  insert into stk_sales (user_id, number, customer, payment_method, items, total)
  values (
    v_uid,
    coalesce((select max(number) from stk_sales where user_id = v_uid), 0) + 1,
    coalesce(nullif(left(trim(p_customer), 60), ''), 'Cliente general'),
    case when p_payment in ('Efectivo', 'Tarjeta', 'Transferencia') then p_payment else 'Efectivo' end,
    v_lines, v_total)
  returning * into v_sale;

  return stk_sale_json(v_sale);
end $$;

-- Anula una venta y devuelve las existencias de los productos que aún existan.
create or replace function public.stk_sale_cancel(p_token text, p_sale_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid  uuid := stk_uid(p_token);
  v_sale stk_sales;
  v_line jsonb;
begin
  select * into v_sale from stk_sales where id = p_sale_id and user_id = v_uid for update;
  if v_sale.id is null or v_sale.status = 'anulada' then return; end if;
  for v_line in select * from jsonb_array_elements(v_sale.items) loop
    update stk_products set stock = stock + (v_line ->> 'qty')::integer, updated_at = now()
     where id = (v_line ->> 'productId')::uuid and user_id = v_uid;
  end loop;
  update stk_sales set status = 'anulada', cancelled_at = now() where id = v_sale.id;
end $$;

-- ---------- Permisos: la app (anon) solo puede llamar a estas funciones ----------
revoke execute on function public.stk_uid(text), public.stk_product_json(stk_products), public.stk_sale_json(stk_sales)
  from public, anon, authenticated;
grant execute on function
  public.stk_register(text, text, text), public.stk_login(text, text), public.stk_me(text), public.stk_logout(text),
  public.stk_products_list(text), public.stk_product_save(text, uuid, jsonb), public.stk_product_delete(text, uuid),
  public.stk_products_seed(text, jsonb), public.stk_sales_list(text),
  public.stk_sale_create(text, jsonb, text, text), public.stk_sale_cancel(text, uuid)
  to anon, authenticated;
