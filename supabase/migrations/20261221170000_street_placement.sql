-- Applied live via Supabase MCP (osm_streets_table, import_osm_streets_rpc, street_placement, merge_listings_street).
-- ops.osm_streets: named OpenStreetMap ways in Jeddah (centre point), loaded by public.import_osm_streets(jsonb) from the browser.
-- offers.loc_kind: 'pin' (advertiser's own pin: Bayut, or an Aqar ad's Google Maps link), 'street' (on the street the ad names,
-- inside its district), 'district' (no street or pin), 'manual'. ops.place_on_street() sets 'street'; merge_listings calls it.
alter table public.offers add column if not exists loc_kind text check (loc_kind in ('pin','street','district','manual'));
create table if not exists ops.osm_streets(osm_id bigint primary key, name_ar text, name text, hw text, nk text, geom geometry(Point,4326));
alter table ops.osm_streets enable row level security;
-- function bodies: see the live database (pg_get_functiondef) for ops.skey, ops.place_on_street, public.import_osm_streets.
