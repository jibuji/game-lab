// the skill cards: id -> max level, icon. Numbers in max match scripts/game.js and tuning.yml.
// name/desc live in the dictionaries (local/src/i18n/locales, keys card.<id>.name/.desc) — this
// table stays the game-logic-facing shape: ids and numbers only, locale is presentation.
export const CARDS = {
  pierce: { max: 4, icon: "🎯" },
  freeze: { max: 3, icon: "❄️" },
  blast:  { max: 3, icon: "💣" },
  chain:  { max: 3, icon: "🌩" },
  poison: { max: 3, icon: "🧪" },
  burn:   { max: 3, icon: "🔥" },
  rocket: { max: 3, icon: "🚀" },
  vigor:  { max: 5, icon: "💪" },
  strong: { max: 3, icon: "🛡" },
  power:  { max: 9, icon: "⚡" },
  multi:  { max: 9, icon: "✨" },
  crit:   { max: 4, icon: "💥" },
  heal:   { max: 99, icon: "💚" },
};
