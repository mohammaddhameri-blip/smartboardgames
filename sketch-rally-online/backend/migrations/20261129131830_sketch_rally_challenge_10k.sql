-- Version the new 10 km course without changing older leaderboard or replay data.
alter table public.sro_simple_best
  drop constraint sro_simple_best_mode_check,
  add constraint sro_simple_best_mode_check check (mode in ('drag','challenge','auto_drag','auto_challenge','auto_challenge_10k')),
  add constraint sro_simple_best_10k_distance_check check (mode <> 'auto_challenge_10k' or (done and distance=10000) or (not done and distance<10000));
alter table public.sro_simple_replays
  drop constraint sro_simple_replays_mode_check,
  add constraint sro_simple_replays_mode_check check (mode in ('auto_drag','auto_challenge','auto_challenge_10k')),
  add constraint sro_simple_replays_10k_distance_check check (mode <> 'auto_challenge_10k' or (done and distance=10000) or (not done and distance<10000));

create or replace function public.sro_simple_board(p_room uuid,p_mode text)
returns table(name text,car text,done boolean,distance numeric,seconds numeric)
language sql stable security invoker set search_path = '' as $$
  select r.name,b.car,b.done,b.distance,b.seconds
  from public.sro_simple_best b join public.sro_simple_racers r on r.id=b.racer_id
  where r.room_id=p_room and b.mode=p_mode and (p_mode in ('challenge','auto_challenge','auto_challenge_10k') or b.done)
  order by b.done desc,case when not b.done then b.distance end desc,b.seconds asc,r.id
  limit 100;
$$;

create or replace function public.sro_simple_ghosts(p_room uuid,p_racer uuid,p_mode text)
returns table(name text,car text,done boolean,distance numeric,seconds numeric,replay jsonb)
language sql stable security invoker set search_path = '' as $$
  select r.name,g.car,g.done,g.distance,g.seconds,g.payload
  from public.sro_simple_best b
  join public.sro_simple_racers r on r.id=b.racer_id
  join public.sro_simple_replays g on g.racer_id=b.racer_id and g.mode=b.mode
  where r.room_id=p_room and b.mode=p_mode and b.racer_id<>p_racer
    and p_mode in ('auto_drag','auto_challenge','auto_challenge_10k')
    and (b.done or p_mode in ('auto_challenge','auto_challenge_10k'))
    and (g.done or p_mode in ('auto_challenge','auto_challenge_10k'))
  order by b.done desc,case when not b.done then b.distance end desc,b.seconds asc,r.id
  limit 3;
$$;
revoke all on function public.sro_simple_board(uuid,text) from public,anon,authenticated;
grant execute on function public.sro_simple_board(uuid,text) to service_role;
revoke all on function public.sro_simple_ghosts(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.sro_simple_ghosts(uuid,uuid,text) to service_role;
