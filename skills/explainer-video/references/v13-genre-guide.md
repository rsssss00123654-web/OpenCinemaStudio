# Studio V13 — 24-Genre Registry & Production Templates

`core/production/genre-registry.mjs` defines **`GENRE_REGISTRY_V13`** with 24 genres, each specifying narrative `arc`, `voice` preset, preferred `renderer`, `lighting` mood, average `shotSec` pacing, and `captions` style:

| Group | Genres |
|---|---|
| Science, Tech & Data | `scientific_explainer`, `engineering_anim`, `mathematics`, `finance_markets`, `geopolitics`, `software_tutorial` |
| Narrative & Character | `comedy`, `family_drama`, `emotional_story`, `horror`, `suspense`, `short_film`, `children_story` |
| Documentary & News | `historical_doc`, `mythological`, `travel_doc`, `nature_doc`, `news`, `educational_lecture` |
| Commercial & Social | `product_ad`, `wedding_invite`, `festival_greeting`, `talking_head`, `podcast_clip` |

Use `core/production/film-director-v13.mjs`, `core/production/shot-planner-v13.mjs`, and `core/production/continuity-manager.mjs` to plan beats, shot grammar, reaction cutaways, and cast continuity before generating any audio or video.
