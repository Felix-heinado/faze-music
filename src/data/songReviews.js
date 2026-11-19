import originals from './originalReviews.json';

// Only verified recordings are included. The corpus remains separate from this
// public catalog; unknown and album-level fragments are never matched by title.
export const songReviews = Object.freeze(originals);
