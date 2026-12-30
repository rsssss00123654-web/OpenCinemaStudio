/**
 * explainer-video · core/audio/voice-casting.mjs
 * Preserves existing verified ElevenLabs voices (Alice, Brian, George, Chris)
 * and casts distinct speakers without fake pitch-shifting!
 */
export const ELEVENLABS_CAST_ROSTER = Object.freeze({
  alice:  Object.freeze({ id: "alice",  name: "Alice",  voiceId: "Xb7hH8MSUJpSbSDYk0k2", gender: "female", ageGroup: "young_adult", roles: ["narrator", "mother", "daughter", "news_presenter", "teacher"], basePreset: "calm_documentary" }),
  brian:  Object.freeze({ id: "brian",  name: "Brian",  voiceId: "nPczCjzI2devNBz1zQrb", gender: "male",   ageGroup: "adult",       roles: ["father", "husband", "narrator", "documentary", "detective"], basePreset: "emotional_father" }),
  george: Object.freeze({ id: "george", name: "George", voiceId: "JBFqnCBsd6RMkjVDRZzb", gender: "male",   ageGroup: "mature",      roles: ["elder", "historian", "mythology", "judge", "narrator"], basePreset: "historical_storyteller" }),
  chris:  Object.freeze({ id: "chris",  name: "Chris",  voiceId: "iP95p4xoKVk53GoZ742B", gender: "male",   ageGroup: "young_adult", roles: ["friend", "comedy", "ad", "explainer", "sports"], basePreset: "sarcastic_comedy" }),
});

export function castSpeaker({ role = "narrator", gender = null, preferredVoice = null } = {}) {
  if (preferredVoice && ELEVENLABS_CAST_ROSTER[preferredVoice]) return ELEVENLABS_CAST_ROSTER[preferredVoice];
  const list = Object.values(ELEVENLABS_CAST_ROSTER);
  const byRole = list.find((v) => v.roles.includes(role) && (!gender || v.gender === gender));
  if (byRole) return byRole;
  const byGender = gender ? list.find((v) => v.gender === gender) : null;
  return byGender || ELEVENLABS_CAST_ROSTER.alice;
}
