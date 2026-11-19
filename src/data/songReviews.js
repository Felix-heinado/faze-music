import originals from './originalReviews.json';

// Only verified recordings are included. The corpus remains separate from this
// public recording catalog; contextual and version-ambiguous originals live in
// reviewJournal and are never assigned to a recording by title alone.
export const songReviews = Object.freeze(originals);
