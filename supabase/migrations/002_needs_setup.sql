-- =====================================================================
-- 002: 아직 가계부가 없는 설치본인지 (로그인 화면이 첫 가입 화면을 바로 보여 주기 위해 씀)
--   로그인 전에도 부를 수 있지만 있음/없음만 알려 줍니다.
-- =====================================================================
create function needs_setup() returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from households);
$$;
grant execute on function needs_setup() to anon, authenticated;

insert into app_migrations (name) values ('002_needs_setup');
