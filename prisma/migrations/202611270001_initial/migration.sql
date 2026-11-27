CREATE SCHEMA IF NOT EXISTS "competitions";

CREATE SCHEMA IF NOT EXISTS "core";

CREATE SCHEMA IF NOT EXISTS "games";

CREATE SCHEMA IF NOT EXISTS "players";

CREATE SCHEMA IF NOT EXISTS "system";

CREATE TABLE core.clubs (
  id uuid PRIMARY KEY,
  "slug" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "timezone" text NOT NULL DEFAULT 'America/Santo_Domingo',
  "k_factor" integer NOT NULL DEFAULT 32,
  "initial_rating" integer NOT NULL DEFAULT 1000,
  "created_at" timestamptz(3) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(3) NOT NULL
);

ALTER TABLE core.clubs ENABLE ROW LEVEL SECURITY;

CREATE TABLE core.club_members (
  id uuid PRIMARY KEY,
  club_id uuid NOT NULL REFERENCES core.clubs(id),
  UNIQUE(club_id,id),
  "user_id" uuid NOT NULL,
  "roles" text[] NOT NULL,
  "active" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz(3) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(3) NOT NULL,
  UNIQUE("club_id","user_id")
);

ALTER TABLE core.club_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE players.players (
  id uuid PRIMARY KEY,
  club_id uuid NOT NULL REFERENCES core.clubs(id),
  UNIQUE(club_id,id),
  "first_name" text NOT NULL,
  "last_name" text NOT NULL,
  "name" text NOT NULL,
  "slug" text NOT NULL,
  "bio" text NOT NULL DEFAULT '',
  "photo_url" text,
  "user_id" uuid,
  "active" boolean NOT NULL DEFAULT true,
  "initial_rating" integer NOT NULL DEFAULT 1000,
  "joined_at" timestamptz(3) NOT NULL DEFAULT now(),
  "created_at" timestamptz(3) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(3) NOT NULL,
  UNIQUE("club_id","slug"),
  UNIQUE("club_id","user_id")
);

ALTER TABLE players.players ENABLE ROW LEVEL SECURITY;

CREATE TABLE competitions.seasons (
  id uuid PRIMARY KEY,
  club_id uuid NOT NULL REFERENCES core.clubs(id),
  UNIQUE(club_id,id),
  "name" text NOT NULL,
  "starts_at" timestamptz(3) NOT NULL,
  "ends_at" timestamptz(3) NOT NULL,
  "created_at" timestamptz(3) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(3) NOT NULL,
  UNIQUE("club_id","name")
);

ALTER TABLE competitions.seasons ENABLE ROW LEVEL SECURITY;

CREATE TABLE competitions.tournaments (
  id uuid PRIMARY KEY,
  club_id uuid NOT NULL REFERENCES core.clubs(id),
  UNIQUE(club_id,id),
  "name" text NOT NULL,
  "slug" text NOT NULL,
  "description" text NOT NULL DEFAULT '',
  "season_id" uuid,
  "format" text NOT NULL,
  "status" text NOT NULL DEFAULT 'DRAFT',
  "public" boolean NOT NULL DEFAULT false,
  "legs" integer NOT NULL DEFAULT 1,
  "modality" text NOT NULL DEFAULT 'RAPID',
  "rated" boolean NOT NULL DEFAULT true,
  "rules" jsonb NOT NULL DEFAULT '{}',
  "starts_at" timestamptz(3),
  "ends_at" timestamptz(3),
  "champion_id" uuid,
  "created_at" timestamptz(3) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(3) NOT NULL,
  UNIQUE("club_id","slug"),
  FOREIGN KEY(club_id,"season_id") REFERENCES competitions.seasons(club_id,id),
  FOREIGN KEY(club_id,"champion_id") REFERENCES players.players(club_id,id)
);

ALTER TABLE competitions.tournaments ENABLE ROW LEVEL SECURITY;

CREATE TABLE competitions.tournament_entries (
  id uuid PRIMARY KEY,
  club_id uuid NOT NULL REFERENCES core.clubs(id),
  UNIQUE(club_id,id),
  "tournament_id" uuid NOT NULL,
  "player_id" uuid NOT NULL,
  "seed" integer NOT NULL,
  "created_at" timestamptz(3) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(3) NOT NULL,
  UNIQUE("club_id","tournament_id","player_id"),
  UNIQUE("club_id","tournament_id","seed"),
  FOREIGN KEY(club_id,"tournament_id") REFERENCES competitions.tournaments(club_id,id),
  FOREIGN KEY(club_id,"player_id") REFERENCES players.players(club_id,id)
);

ALTER TABLE competitions.tournament_entries ENABLE ROW LEVEL SECURITY;

CREATE TABLE competitions.tournament_rounds (
  id uuid PRIMARY KEY,
  club_id uuid NOT NULL REFERENCES core.clubs(id),
  UNIQUE(club_id,id),
  "tournament_id" uuid NOT NULL,
  "number" integer NOT NULL,
  "stage" text NOT NULL,
  "bye_id" uuid,
  "created_at" timestamptz(3) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(3) NOT NULL,
  UNIQUE("club_id","tournament_id","stage","number"),
  FOREIGN KEY(club_id,"tournament_id") REFERENCES competitions.tournaments(club_id,id),
  FOREIGN KEY(club_id,"bye_id") REFERENCES players.players(club_id,id)
);

ALTER TABLE competitions.tournament_rounds ENABLE ROW LEVEL SECURITY;

CREATE TABLE games.matches (
  id uuid PRIMARY KEY,
  club_id uuid NOT NULL REFERENCES core.clubs(id),
  UNIQUE(club_id,id),
  "tournament_id" uuid NOT NULL,
  "round_id" uuid NOT NULL,
  "board" integer NOT NULL,
  "player_a" uuid NOT NULL,
  "player_b" uuid NOT NULL,
  "winner_id" uuid,
  "created_at" timestamptz(3) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(3) NOT NULL,
  UNIQUE("club_id","round_id","board"),
  FOREIGN KEY(club_id,"tournament_id") REFERENCES competitions.tournaments(club_id,id),
  FOREIGN KEY(club_id,"round_id") REFERENCES competitions.tournament_rounds(club_id,id),
  FOREIGN KEY(club_id,"player_a") REFERENCES players.players(club_id,id),
  FOREIGN KEY(club_id,"player_b") REFERENCES players.players(club_id,id),
  FOREIGN KEY(club_id,"winner_id") REFERENCES players.players(club_id,id)
);

ALTER TABLE games.matches ENABLE ROW LEVEL SECURITY;

CREATE TABLE games.games (
  id uuid PRIMARY KEY,
  club_id uuid NOT NULL REFERENCES core.clubs(id),
  UNIQUE(club_id,id),
  "tournament_id" uuid NOT NULL,
  "match_id" uuid NOT NULL,
  "number" integer NOT NULL,
  "white_id" uuid NOT NULL,
  "black_id" uuid NOT NULL,
  "arbiter_id" uuid,
  "status" text NOT NULL DEFAULT 'SCHEDULED',
  "result" text,
  "reason" text,
  "pgn" text,
  "fen" text,
  "played_at" timestamptz(3),
  "scheduled_at" timestamptz(3),
  "k_factor" integer NOT NULL,
  "rated" boolean NOT NULL,
  "created_at" timestamptz(3) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(3) NOT NULL,
  UNIQUE("club_id","match_id","number"),
  FOREIGN KEY(club_id,"tournament_id") REFERENCES competitions.tournaments(club_id,id),
  FOREIGN KEY(club_id,"match_id") REFERENCES games.matches(club_id,id),
  FOREIGN KEY(club_id,"white_id") REFERENCES players.players(club_id,id),
  FOREIGN KEY(club_id,"black_id") REFERENCES players.players(club_id,id),
  FOREIGN KEY(club_id,"arbiter_id") REFERENCES players.players(club_id,id)
);

ALTER TABLE games.games ENABLE ROW LEVEL SECURITY;

CREATE TABLE players.player_ratings (
  id uuid PRIMARY KEY,
  club_id uuid NOT NULL REFERENCES core.clubs(id),
  UNIQUE(club_id,id),
  "player_id" uuid NOT NULL,
  "pool" text NOT NULL,
  "rating" integer NOT NULL,
  "created_at" timestamptz(3) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(3) NOT NULL,
  UNIQUE("club_id","player_id","pool"),
  FOREIGN KEY(club_id,"player_id") REFERENCES players.players(club_id,id)
);

ALTER TABLE players.player_ratings ENABLE ROW LEVEL SECURITY;

CREATE TABLE players.rating_history (
  id uuid PRIMARY KEY,
  club_id uuid NOT NULL REFERENCES core.clubs(id),
  UNIQUE(club_id,id),
  "player_id" uuid NOT NULL,
  "opponent_id" uuid NOT NULL,
  "game_id" uuid NOT NULL,
  "pool" text NOT NULL,
  "before" integer NOT NULL,
  "opponent_rating" integer NOT NULL,
  "after" integer NOT NULL,
  "expected" double precision NOT NULL,
  "score" double precision NOT NULL,
  "k_factor" integer NOT NULL,
  "version" text NOT NULL,
  "played_at" timestamptz(3) NOT NULL,
  "created_at" timestamptz(3) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(3) NOT NULL,
  UNIQUE("club_id","game_id","player_id","pool"),
  FOREIGN KEY(club_id,"player_id") REFERENCES players.players(club_id,id),
  FOREIGN KEY(club_id,"opponent_id") REFERENCES players.players(club_id,id),
  FOREIGN KEY(club_id,"game_id") REFERENCES games.games(club_id,id)
);

ALTER TABLE players.rating_history ENABLE ROW LEVEL SECURITY;

CREATE TABLE system.audit_logs (
  id uuid PRIMARY KEY,
  club_id uuid NOT NULL REFERENCES core.clubs(id),
  UNIQUE(club_id,id),
  "user_id" uuid NOT NULL,
  "action" text NOT NULL,
  "entity_id" uuid NOT NULL,
  "details" jsonb NOT NULL,
  "created_at" timestamptz(3) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(3) NOT NULL
);

ALTER TABLE system.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE TABLE games.game_result_revisions (
  id uuid PRIMARY KEY,
  club_id uuid NOT NULL REFERENCES core.clubs(id),
  UNIQUE(club_id,id),
  "game_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "previous" jsonb NOT NULL,
  "reason" text NOT NULL,
  "created_at" timestamptz(3) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(3) NOT NULL,
  FOREIGN KEY(club_id,"game_id") REFERENCES games.games(club_id,id)
);

ALTER TABLE games.game_result_revisions ENABLE ROW LEVEL SECURITY;

CREATE TABLE system.import_jobs (
  id uuid PRIMARY KEY,
  club_id uuid NOT NULL REFERENCES core.clubs(id),
  UNIQUE(club_id,id),
  "file_hash" text NOT NULL,
  "report" jsonb NOT NULL,
  "status" text NOT NULL,
  "created_by" uuid NOT NULL,
  "created_at" timestamptz(3) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(3) NOT NULL,
  UNIQUE("club_id","file_hash")
);

ALTER TABLE system.import_jobs ENABLE ROW LEVEL SECURITY;

ALTER TABLE games.games ADD CHECK (white_id <> black_id AND arbiter_id IS DISTINCT FROM white_id AND arbiter_id IS DISTINCT FROM black_id);

ALTER TABLE games.games ADD CHECK (result IS NULL OR result IN ('1-0','0-1','1/2-1/2'));

ALTER TABLE games.matches ADD CHECK (player_a <> player_b);

ALTER TABLE games.matches ADD FOREIGN KEY(club_id,tournament_id,player_a) REFERENCES competitions.tournament_entries(club_id,tournament_id,player_id), ADD FOREIGN KEY(club_id,tournament_id,player_b) REFERENCES competitions.tournament_entries(club_id,tournament_id,player_id);

CREATE INDEX games_club_tournament_status_idx ON games.games(club_id,tournament_id,status);
