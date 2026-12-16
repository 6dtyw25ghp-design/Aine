-- Verifies the isolated auth shim and role context before ledger SQL is added.
\set ON_ERROR_STOP on

do $$
begin
  if to_regrole('anon') is null or to_regrole('authenticated') is null then
    raise exception 'test roles were not bootstrapped';
  end if;
  if to_regclass('auth.users') is null then
    raise exception 'auth.users test table was not bootstrapped';
  end if;
end
$$;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false);
do $$
begin
  if auth.uid() is distinct from '00000000-0000-4000-8000-000000000001'::uuid then
    raise exception 'auth.uid() did not resolve the authenticated test subject';
  end if;
end
$$;
reset role;

select set_config('request.jwt.claim.sub', '', false);
do $$
begin
  if auth.uid() is not null then
    raise exception 'auth.uid() must be null without a subject claim';
  end if;
end
$$;

select 'postgres harness bootstrap OK' as result;
