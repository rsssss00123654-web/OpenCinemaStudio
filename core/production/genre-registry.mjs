/**
 * explainer-video · core/production/genre-registry.mjs
 * 24 genres with tailored narrative arc, voice preset, camera language, lighting,
 * audio profile, preferred renderer, and caption style.
 */
export const GENRE_REGISTRY_V13 = Object.freeze({
  scientific_explainer: { arc: ["hook", "paradox", "mechanism", "proof", "takeaway"], voice: "curious_science", renderer: "threejs", lighting: "studio", shotSec: 4.0, captions: "clean_hi" },
  engineering_anim:     { arc: ["hook", "cutaway", "flow", "assembly", "recap"], voice: "curious_science", renderer: "threejs", lighting: "industrial", shotSec: 4.2, captions: "tech_badge" },
  comedy:               { arc: ["hook", "setup", "escalation", "twist", "punchline"], voice: "sarcastic_comedy", renderer: "blender", lighting: "soft_indoor", shotSec: 3.2, captions: "punch_pop" },
  family_drama:         { arc: ["hook", "bond", "conflict", "revelation", "resolution"], voice: "emotional_father", renderer: "blender", lighting: "golden_hour", shotSec: 4.8, captions: "cinema_bar" },
  emotional_story:      { arc: ["hook", "memory", "loss", "turning_point", "healing"], voice: "quiet_reflective", renderer: "blender", lighting: "blue_hour", shotSec: 5.0, captions: "cinema_bar" },
  horror:               { arc: ["hook", "unease", "shadow", "reveal", "lingering"], voice: "suspense_narrator", renderer: "blender", lighting: "horror_lowkey", shotSec: 5.2, captions: "minimal_dark" },
  suspense:             { arc: ["hook", "clue", "tension", "twist", "cliffhanger"], voice: "suspense_narrator", renderer: "hybrid", lighting: "dramatic_lowkey", shotSec: 4.0, captions: "minimal_dark" },
  historical_doc:       { arc: ["hook", "context", "conflict", "turning_point", "legacy"], voice: "historical_storyteller", renderer: "hybrid", lighting: "golden_hour", shotSec: 4.8, captions: "doc_serif" },
  mythological:         { arc: ["invocation", "setup", "dharma_conflict", "climax", "wisdom"], voice: "historical_storyteller", renderer: "blender", lighting: "golden_hour", shotSec: 5.0, captions: "epic_gold" },
  educational_lecture:  { arc: ["hook", "concept", "example", "practice", "summary"], voice: "calm_documentary", renderer: "hyperframes", lighting: "daylight", shotSec: 4.5, captions: "clean_hi" },
  mathematics:          { arc: ["question", "intuition", "derivation", "visual_proof", "insight"], voice: "curious_science", renderer: "manim", lighting: "studio", shotSec: 4.6, captions: "formula_clean" },
  news:                 { arc: ["headline", "facts", "context", "impact", "outlook"], voice: "news_presenter", renderer: "hyperframes", lighting: "studio", shotSec: 3.5, captions: "lower_third" },
  geopolitics:          { arc: ["hook", "map_context", "actors", "stakes", "forecast"], voice: "serious_investigative", renderer: "maplibre", lighting: "documentary", shotSec: 4.4, captions: "doc_serif" },
  finance_markets:      { arc: ["hook", "chart", "driver", "comparison", "takeaway"], voice: "news_presenter", renderer: "echarts", lighting: "studio", shotSec: 3.8, captions: "data_clean" },
  travel_doc:           { arc: ["arrival", "landmark", "culture", "golden_moment", "outro"], voice: "calm_documentary", renderer: "hybrid", lighting: "golden_hour", shotSec: 4.2, captions: "cinema_bar" },
  nature_doc:           { arc: ["wonder", "habitat", "behavior", "survival", "reflection"], voice: "calm_documentary", renderer: "comfyui_optional", lighting: "daylight", shotSec: 5.0, captions: "minimal_clean" },
  product_ad:           { arc: ["hook", "pain", "reveal", "benefit", "cta"], voice: "energetic_ad", renderer: "hyperframes", lighting: "product_studio", shotSec: 2.5, captions: "bold_cta" },
  software_tutorial:    { arc: ["goal", "setup", "walkthrough", "result", "next"], voice: "curious_science", renderer: "hyperframes", lighting: "studio", shotSec: 4.0, captions: "tech_badge" },
  wedding_invite:       { arc: ["opening", "couple", "ceremony", "venue", "blessing"], voice: "soft_romantic", renderer: "hyperframes", lighting: "candlelight", shotSec: 4.2, captions: "elegant_gold" },
  festival_greeting:    { arc: ["spark", "wish", "symbol", "blessing"], voice: "happy_child", renderer: "hyperframes", lighting: "candlelight", shotSec: 3.2, captions: "festive_glow" },
  children_story:       { arc: ["once", "adventure", "problem", "teamwork", "moral"], voice: "happy_child", renderer: "blender", lighting: "daylight", shotSec: 3.6, captions: "playful_big" },
  short_film:           { arc: ["hook", "setup", "conflict", "climax", "resolution"], voice: "quiet_reflective", renderer: "blender", lighting: "golden_hour", shotSec: 4.8, captions: "cinema_bar" },
  talking_head:         { arc: ["hook", "point_1", "point_2", "cta"], voice: "calm_documentary", renderer: "portrait_optional", lighting: "soft_indoor", shotSec: 3.8, captions: "bold_hi" },
  podcast_clip:         { arc: ["hook", "exchange", "punch", "cta"], voice: "sarcastic_comedy", renderer: "hyperframes", lighting: "soft_indoor", shotSec: 3.2, captions: "punch_pop" },
});

export function listGenresV13() { return Object.keys(GENRE_REGISTRY_V13); }
