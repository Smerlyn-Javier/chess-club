CREATE TABLE core.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE
);
CREATE TABLE core.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE
);
CREATE TABLE core.role_permissions (
  role_id uuid NOT NULL REFERENCES core.roles(id),
  permission_id uuid NOT NULL REFERENCES core.permissions(id),
  PRIMARY KEY (role_id,permission_id)
);
CREATE TABLE core.catalog_values (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL, code text NOT NULL, label text NOT NULL,
  UNIQUE(category,code)
);
ALTER TABLE core.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.catalog_values ENABLE ROW LEVEL SECURITY;
ALTER TABLE competitions.seasons ADD CHECK(ends_at >= starts_at);
ALTER TABLE competitions.tournaments ADD CHECK(ends_at >= starts_at), ADD CHECK(legs BETWEEN 1 AND 8);
ALTER TABLE games.matches ADD UNIQUE(club_id,tournament_id,id);
ALTER TABLE competitions.tournament_rounds ADD UNIQUE(club_id,tournament_id,id);
ALTER TABLE games.games ADD FOREIGN KEY(club_id,tournament_id,match_id) REFERENCES games.matches(club_id,tournament_id,id);
ALTER TABLE games.matches ADD FOREIGN KEY(club_id,tournament_id,round_id) REFERENCES competitions.tournament_rounds(club_id,tournament_id,id);
ALTER TABLE games.games ADD FOREIGN KEY(club_id,tournament_id,white_id) REFERENCES competitions.tournament_entries(club_id,tournament_id,player_id);
ALTER TABLE games.games ADD FOREIGN KEY(club_id,tournament_id,black_id) REFERENCES competitions.tournament_entries(club_id,tournament_id,player_id);
ALTER TABLE core.club_members ADD CHECK (roles <@ ARRAY['SUPER_ADMIN','CLUB_ADMIN','TOURNAMENT_MANAGER','ARBITER','PLAYER','VIEWER']::text[]);
