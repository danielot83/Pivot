/*
 * shared/basketball/exercise-categories.js
 *
 * The exercise categories and their icons, used by the Exercise creator, the Library, Training and
 * Season plan.
 */
// =============================================================================
// Las categorías de ejercicio, y su icono (sobrio, sin color) -- una
// sola fuente de verdad, para que "Warm-up" tenga siempre el mismo
// icono en Exercise creator, Library y Training builder, y no haya que
// tocar tres archivos cada vez que se añade o cambia una categoría.
// =============================================================================

const CATEGORIES = ["Warm-up","Dribble","Shooting","Passing","Rebounding","Footwork","Defense","Screening","1v1","2v2","Fast break","Conditioning","Competition","Fun"];

const CATEGORY_ICONS = {
  "Warm-up": "🔥", "Dribble": "⛹️", "Shooting": "🎯", "Passing": "🤝",
  "Rebounding": "💪", "Footwork": "👟", "Defense": "🛡️", "Screening": "🧱",
  "1v1": "⚔️", "2v2": "👥", "Fast break": "⚡", "Conditioning": "🏃",
  "Competition": "🏆", "Fun": "🎉",
};
