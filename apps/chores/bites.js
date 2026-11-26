// Bite names and bite list rebuilding for the Cut step (design sections 2 and 3).
// No DOM and no fairness math here, so it can be imported by tests.

// Prepared names for the sample chores: [bite 1, bite 2].
export const BITE_NAMES = {
  Dishes: ['Dishes: Sink', 'Dishes: Counters'],
  Trash: ['Trash: Bags', 'Trash: Recycling and curb'],
  Bathroom: ['Bathroom: Sink', 'Bathroom: Toilet'],
  Vacuum: ['Vacuum: Rugs', 'Vacuum: Hallway and entry'],
  Laundry: ['Laundry: Towels', 'Laundry: Mats and cloths'],
  Cooking: ['Cooking: Prep', 'Cooking: Dinner'],
  Groceries: ['Groceries: List', 'Groceries: Market run'],
  Mopping: ['Mopping: Kitchen', 'Mopping: Bath and floors'],
};

// The two bite names for a chore, with the "<Chore> 1" and "<Chore> 2" fallback.
export function biteNames(chore) {
  const prepared = Object.prototype.hasOwnProperty.call(BITE_NAMES, chore) ? BITE_NAMES[chore] : null;
  return prepared ? [...prepared] : [`${chore} 1`, `${chore} 2`];
}

/**
 * Rebuild the bite list from the chores and their chopped flags.
 * An unchopped chore is one bite with id = chore name. A chopped chore is two bites
 * with ids "<Chore>.1" and "<Chore>.2". A bite whose id exists in `previous` keeps its
 * rating and plate. New bites (including those from a chop or an undo) start unrated
 * and in the tray, so a chopped chore's own rating and plate are dropped.
 */
export function buildBites(chores, chopped, previous = []) {
  const before = new Map(previous.map((b) => [b.id, b]));
  const make = (id, chore, name) => {
    const old = before.get(id);
    return { id, chore, name, rating: old ? old.rating : null, plate: old ? old.plate : null };
  };
  const bites = [];
  chores.forEach((c, i) => {
    const chore = typeof c === 'string' ? c : c.name;
    if (chopped[i]) {
      const [a, b] = biteNames(chore);
      bites.push(make(`${chore}.1`, chore, a), make(`${chore}.2`, chore, b));
    } else {
      bites.push(make(chore, chore, chore));
    }
  });
  return bites;
}
