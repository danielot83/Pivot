/*
 * shared/basketball/assessment-criteria.js
 *
 * The 36 criteria of a player assessment, grouped by sector, and the average of a sector. Used by
 * Player assessment and Compare. Saved ratings depend on the POSITION of each criterion: add new ones
 * only at the end of a group, and never change the order.
 */
const CRITERIA = {
  technique: { label: "Technique", groups: {
    dribble: { label: "Dribble", items: [
      { text: "Looks at the ball", basic: true },
      { text: "Dribbles with right hand", basic: true },
      { text: "Dribbles with left hand", basic: true },
      { text: "Changes of direction", basic: false },
    ]},
    tir: { label: "Shooting", items: [
      { text: "Shooting technique", basic: true },
      { text: "Balance / footwork for the shot", basic: false },
      { text: "Speed of execution", basic: false },
      { text: "Free throw", basic: true },
    ]},
    passe: { label: "Passing", items: [
      { text: "Passing technique", basic: true },
      { text: "Passing out of the dribble", basic: false },
      { text: "Catching passes", basic: true },
    ]},
    defense: { label: "Defense", items: [
      { text: "Defensive stance", basic: true },
      { text: "On-ball defense (strong side)", basic: false },
      { text: "Off-ball defense (weak side)", basic: false },
    ]},
  }},
  intelligence: { label: "Basketball IQ", groups: {
    sans_ballon: { label: "Off the ball", items: [
      { text: "Getting open, back door cuts", basic: false },
      { text: "Spacing", basic: false },
      { text: "Rebounding", basic: true },
      { text: "Setting screens (U18)", basic: false },
    ]},
    avec_ballon: { label: "With the ball", items: [
      { text: "Uses the dribble effectively", basic: true },
      { text: "Reads the defense", basic: false },
      { text: "Shot selection", basic: false },
    ]},
    defense: { label: "Defense", items: [
      { text: "Anticipation", basic: false },
      { text: "Reading the offense", basic: false },
      { text: "Help defense", basic: false },
      { text: "Defending screens", basic: false },
      { text: "Character, motivation, determination", basic: true },
    ]},
    divers: { label: "Other", items: [
      { text: "Pace of play", basic: false },
      { text: "Tactical choices", basic: false },
      { text: "Influence on the game", basic: false },
    ]},
  }},
  personnalite: { label: "Personality", groups: {
    attitude: { label: "General attitude", items: [
      { text: "Towards teammates / coaches", basic: true },
      { text: "Towards their own mistakes", basic: true },
      { text: "Towards referees", basic: true },
    ]},
  }},
  comportement: { label: "Behaviour", groups: {
    comportement: { label: "", items: [
      { text: "Motivation, willing to sacrifice time for the sport, willing to push their limits", basic: true },
      { text: "Tactical discipline: follows the coach's instructions, pays attention when others are corrected", basic: true },
      { text: "Team integration: helps and supports teammates", basic: true },
      { text: "Adaptability: can adapt quickly to a new role", basic: true },
    ]},
  }},
};
const SECTOR_ORDER = ["technique", "intelligence", "personnalite", "comportement"];
// Average of the answered criteria of one sector, or null if there is none.
function sectorAverage(ratings, sectKey) {
  let sum = 0, count = 0;
  const groups = (ratings && ratings[sectKey]) || {};
  for (const grpKey in groups) (groups[grpKey] || []).forEach((v) => { if (v !== null && v !== undefined) { sum += v; count++; } });
  return count > 0 ? sum / count : null;
}
