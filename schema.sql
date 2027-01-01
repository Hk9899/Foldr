-- Safe to run again: it only adds what is missing. Money is whole paise.
create table if not exists shop (
  id boolean primary key default true check (id),
  next_no integer not null default 1,
  daily boolean not null default true
);
insert into shop default values on conflict do nothing;

create table if not exists orders (
  no integer primary key,
  key uuid not null unique,            -- made on the phone, so saving twice makes one order
  token text not null unique,          -- the private part of the customer's bill link
  who text not null,
  tel text not null default '' check (tel ~ '^([0-9]{10})?$'),
  items jsonb not null,
  date text not null,
  due text not null,
  st text not null default 'received' check (st in ('received', 'ready', 'collected')),
  pay text check (pay in ('Cash', 'UPI')),
  paid_on text,
  at_pickup boolean not null default false,
  done text,
  told text,
  void boolean not null default false,
  void_on text,
  check ((pay is null) = (paid_on is null)),
  check (st <> 'collected' or (pay is not null and done is not null))
);
alter table orders add column if not exists gave bigint; -- cash the customer gave, when it was more than the bill
create index if not exists orders_paid_on on orders (paid_on);

create table if not exists spend (
  id uuid primary key,
  date text not null,
  cat text not null,
  who text not null default '',
  amt bigint not null check (amt > 0),
  source text not null check (source in ('bank', 'drawer')),
  note text not null default '',
  deleted boolean not null default false
);
create index if not exists spend_date on spend (date);

create table if not exists days (
  date text primary key,
  open bigint check (open >= 0),
  count bigint check (count >= 0)
);
