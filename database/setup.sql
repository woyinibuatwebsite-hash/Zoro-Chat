-- Run only in a NEW, empty Supabase project if switching from Vercel Blob.
begin;
create table public.zoro_state (
 id smallint primary key check (id=1),
 rev text not null, content text not null
);
alter table public.zoro_state enable row level security;
revoke all on public.zoro_state from public, anon, authenticated;
grant select,insert,update on public.zoro_state to service_role;
insert into storage.buckets(id,name,public,file_size_limit)
 values('zoro-private','zoro-private',false,8388608);
commit;
