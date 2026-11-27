CREATE FUNCTION core.search_text(value text) RETURNS text
 LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
 SELECT translate(lower(value),'áéíóúüñ','aeiouun')
$$;
CREATE INDEX player_search_prefix ON players.players(club_id,core.search_text(name) text_pattern_ops);
CREATE INDEX tournament_search_prefix ON competitions.tournaments(club_id,core.search_text(name) text_pattern_ops);
CREATE INDEX season_search_prefix ON competitions.seasons(club_id,core.search_text(name) text_pattern_ops);
