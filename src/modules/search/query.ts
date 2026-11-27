import { db } from "@/lib/prisma";
type SearchHit = { type: string; name: string; url: string };
export async function search(
  clubId: string,
  q: string,
  category: string | null,
) {
  const needle = q.trim().slice(0, 120);
  if (!needle) return [];
  return db.$queryRaw<SearchHit[]>`
 WITH candidates(type,name,url) AS (
 SELECT 'player',name,'/players/'||slug FROM players.players WHERE club_id=${clubId}::uuid AND active
 UNION ALL SELECT 'tournament',name,'/tournaments/'||slug FROM competitions.tournaments WHERE club_id=${clubId}::uuid AND public
 UNION ALL SELECT DISTINCT 'season',s.name,'/rankings?seasonId='||s.id FROM competitions.seasons s JOIN competitions.tournaments t ON t.club_id=s.club_id AND t.season_id=s.id AND t.public WHERE s.club_id=${clubId}::uuid
 UNION ALL SELECT 'match',p.name||' · '||o.name||' · '||t.name,'/matches/'||m.id FROM games.matches m
 JOIN competitions.tournaments t ON t.id=m.tournament_id AND t.public
 JOIN players.players p ON p.id=m.player_a JOIN players.players o ON o.id=m.player_b WHERE m.club_id=${clubId}::uuid
 UNION ALL SELECT 'result',p.name||' '||g.result||' '||o.name,'/matches/'||g.match_id FROM games.games g
 JOIN competitions.tournaments t ON t.id=g.tournament_id AND t.public
 JOIN players.players p ON p.id=g.white_id JOIN players.players o ON o.id=g.black_id WHERE g.club_id=${clubId}::uuid AND g.status='COMPLETED')
 SELECT type,name,url FROM candidates WHERE position(core.search_text(${needle}) in core.search_text(name))>0 AND (${category}::text IS NULL OR type=${category})
 ORDER BY (core.search_text(name)=core.search_text(${needle})) DESC,position(core.search_text(${needle}) in core.search_text(name)),name,url LIMIT 25`;
}
