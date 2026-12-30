/**
 * explainer-video · core/production/film-director-v13.mjs
 * Unified 24-genre intelligent film production planner (dry-run only — zero video generation!).
 */
import { GENRE_REGISTRY_V13 } from "./genre-registry.mjs";
import { planSemanticShotSequence } from "./shot-planner-v13.mjs";
import { checkShotContinuity } from "./continuity-manager.mjs";

export function createFilmPlanV13({ title = "Untitled", genre = "family_drama", aspect = "16:9", beats = null, cast = {} } = {}) {
  const g = GENRE_REGISTRY_V13[genre] || GENRE_REGISTRY_V13.family_drama;
  const rawBeats = beats || g.arc.map((name, i) => ({ id: name, name, speaker: Object.keys(cast)[i % Math.max(1, Object.keys(cast).length)] || null }));
  const shots = planSemanticShotSequence(rawBeats, { aspect });
  const continuity = checkShotContinuity(shots, cast);
  return {
    schemaVersion: "13.0.0",
    title,
    genre,
    aspect,
    config: g,
    cast,
    shots,
    continuity,
    dryRunOnly: true,
  };
}
