begin;
-- Extend the existing owner-only store. Existing grants and RLS are unchanged.
alter table public.gymquest_progress
  drop constraint gymquest_progress_entry_key_check,
  add constraint gymquest_progress_entry_key_check check (
    (length(entry_key) <= 128 and (
      entry_key ~ '^(log|habit|check):[a-zA-Z0-9:_-]+$'
      or entry_key ~ '^focus:[a-zA-Z0-9_-]+$'
      or entry_key ~ '^focusday:[a-zA-Z0-9_-]+:[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or entry_key ~ '^measure:[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    ))
    or entry_key ~ '^(libroutine|libfolder|libassign):[a-zA-Z0-9_-]{1,120}$'
    or entry_key ~ '^libexercise:([0-9a-f]{2}){1,160}$'
    or entry_key = 'fitness:profile'
    or entry_key ~ '^food:[a-zA-Z0-9_-]{1,120}$'
  );

create function gq_social.gymquest_valid_fitness(k text,p jsonb)
returns boolean language plpgsql immutable
set search_path = '' set datestyle = 'ISO, YMD'
as $$
declare
  f text;
  a numeric;
  h numeric;
  w numeric;
  n numeric;
  d text;
begin
  if (k <> 'fitness:profile' and k not like 'food:%') or p is null then return true; end if;
  if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>4096 then return false; end if;
  if k='fitness:profile' then
    for f in select jsonb_object_keys(p) loop
      if f not in ('age','heightCm','startingKg','startingDay','sex','activity','goal','experience','equipment','days','estimateCalories','targetKg','proteinGoal') then return false; end if;
    end loop;
    foreach f in array array['age','heightCm','startingKg','days'] loop
      if jsonb_typeof(p->f) is distinct from 'number' then return false; end if;
    end loop;
    foreach f in array array['startingDay','sex','activity','goal','experience','equipment'] loop
      if jsonb_typeof(p->f) is distinct from 'string' then return false; end if;
    end loop;
    if jsonb_typeof(p->'estimateCalories') is distinct from 'boolean' then return false; end if;
    a:=(p->>'age')::numeric; h:=(p->>'heightCm')::numeric; w:=(p->>'startingKg')::numeric; n:=(p->>'days')::numeric; d:=p->>'startingDay';
    if a<>trunc(a) or a not between 13 and 120 or h not between 100 and 250 or w not between 25 and 350 or n<>trunc(n) or n not between 1 and 7 then return false; end if;
    if (p->>'sex') not in ('Not specified','Female equation','Male equation')
      or (p->>'activity') not in ('Mostly seated','Lightly active','Moderately active','Very active')
      or (p->>'goal') not in ('Build muscle','Lose fat','Maintain fitness','Get stronger','Improve conditioning')
      or (p->>'experience') not in ('Beginner','Intermediate','Advanced')
      or (p->>'equipment') not in ('Bodyweight only','Dumbbells only','Resistance band','Suspension trainer','Full gym') then return false; end if;
    if p ? 'targetKg' then
      if jsonb_typeof(p->'targetKg') is distinct from 'number' then return false; end if;
      w:=(p->>'targetKg')::numeric;
      if a<20 or w not between 25 and 350 or w/(h/100)^2<18.5 then return false; end if;
    end if;
    if p ? 'proteinGoal' then
      if jsonb_typeof(p->'proteinGoal') is distinct from 'number' then return false; end if;
      n:=(p->>'proteinGoal')::numeric;
      if a<20 or n not between 1 and 350 then return false; end if;
    end if;
  else
    for f in select jsonb_object_keys(p) loop
      if f not in ('id','day','meal','name','kcal','protein') then return false; end if;
    end loop;
    foreach f in array array['id','day','meal','name'] loop
      if jsonb_typeof(p->f) is distinct from 'string' then return false; end if;
    end loop;
    if p->>'id' is distinct from split_part(k,':',2)
      or p->>'meal' not in ('Breakfast','Lunch','Dinner','Snack','Other')
      or length(p->>'name') not between 1 and 120 or length(btrim(p->>'name'))=0 or p->>'name' ~ '[[:cntrl:]]'
      or jsonb_typeof(p->'kcal') is distinct from 'number' then return false; end if;
    n:=(p->>'kcal')::numeric; d:=p->>'day';
    if n<>trunc(n) or n not between 0 and 10000 then return false; end if;
    if p ? 'protein' then
      if jsonb_typeof(p->'protein') is distinct from 'number' then return false; end if;
      n:=(p->>'protein')::numeric;
      if n not between 0 and 350 then return false; end if;
    end if;
  end if;
  if d !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or d::date::text is distinct from d then return false; end if;
  return true;
exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation or numeric_value_out_of_range then return false;
end;
$$;
revoke all on function gq_social.gymquest_valid_fitness(text,jsonb) from public,anon;
grant execute on function gq_social.gymquest_valid_fitness(text,jsonb) to authenticated;
alter table public.gymquest_progress
 add constraint gymquest_progress_fitness_payload_check check(gq_social.gymquest_valid_fitness(entry_key,payload));
notify pgrst,'reload schema';
commit;
