-- Place Aqar ads on the advertiser's own Google Maps pin when the ad text links one.
-- Applied live via Supabase MCP (migrations ad_geo_from_map_links, apply_ad_geo, merge_listings_ad_geo);
-- ops.gmaps_latlng(text) parses !3d/!4d pins, ?q=/ll=/daddr=, /maps/search/lat,lng and DMS place names (never the @ viewport).
-- ops.resolve_ad_geo(n) follows maps.app.goo.gl / goo.gl short links with a HEAD request (pg http) and stores the pin in ops.ad_geo.
-- ops.apply_ad_geo() uses a pin only when it lies inside, or within 1.5 km of, the ad's district; merge_listings calls both.
create table if not exists ops.ad_geo(source text not null, ext_id text not null, lat double precision, lng double precision, how text not null,
  url text, d_m double precision, used boolean not null default false, checked_at timestamptz not null default now(), primary key(source, ext_id));
alter table ops.ad_geo enable row level security;
-- function bodies: see the live database (pg_get_functiondef) for ops.gmaps_latlng, ops.resolve_ad_geo, ops.apply_ad_geo, ops.merge_listings.
