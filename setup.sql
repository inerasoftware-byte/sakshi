create table if not exists public.diagrams (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  topic text not null check (char_length(topic) <= 1500),
  diagram_type text check (char_length(diagram_type) <= 100),
  mermaid text check (char_length(mermaid) <= 20000),
  explanation text check (char_length(explanation) <= 5000)
);
alter table public.diagrams enable row level security;
grant insert on public.diagrams to anon;
drop policy if exists "public insert" on public.diagrams;
create policy "public insert" on public.diagrams for insert to anon with check (true);
