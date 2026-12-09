/*
 * The "Related" rail on an item page: the item's hand-picked `related` slugs
 * first, then the best-scoring other items. An item's score is
 *
 *   (topic overlap + post bonus) × freshness
 *
 * Topic overlap counts shared series, tags and category, with rare tags
 * counting for more than common ones. Items with no overlap only get in on the
 * post bonus, so a weak or unrelated pick is a post rather than a note or find.
 * Freshness favours newer items, and pushes items from before 2023 well down
 * for anything written since.
 *
 * Plain module (no astro:content) so the unit tests can load it.
 */

const MAX_RELATED = 3;
const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

// Same series all but guarantees a place.
const SERIES_WEIGHT = 10;
// A shared category is a looser link than a shared tag of the same rarity.
const CATEGORY_WEIGHT = 0.5;
// About one common shared tag: enough to beat a weak note or find, not a
// clearly related one.
const POST_BONUS = 1;
// Each year a candidate is older than the item being read keeps this share of
// its score. Newer candidates aren't marked down.
const YEARLY_DECAY = 0.95;
// The site from 2023 on; earlier items are mostly out of date next to it.
export const CURRENT_ERA_START = new Date('2023-01-01T00:00:00Z');
const OLD_ERA_FACTOR = 0.4;

function normalise(value) {
  return (value || '').toString().trim().toLowerCase();
}

function topics({data}) {
  return {
    series: normalise(data.series),
    category: normalise(data.category),
    tags: new Set((data.tags || []).map(normalise).filter(Boolean)),
  };
}

// log(items / items using it): a tag on 2 of 58 items scores 3.4, one on 13
// scores 1.5.
function rarityWeights(items) {
  const counts = new Map();
  const count = key => counts.set(key, (counts.get(key) || 0) + 1);

  items.forEach((item) => {
    const {category, tags} = topics(item);
    tags.forEach(tag => count(`tag:${tag}`));
    if (category) count(`category:${category}`);
  });

  return key => Math.log(items.length / (counts.get(key) || items.length));
}

function topicOverlap(current, candidate, weight) {
  const a = topics(current);
  const b = topics(candidate);
  let score = 0;

  if (a.series && a.series === b.series) {
    score += SERIES_WEIGHT;
  }

  b.tags.forEach((tag) => {
    if (a.tags.has(tag)) score += weight(`tag:${tag}`);
  });

  if (a.category && a.category === b.category) {
    score += CATEGORY_WEIGHT * weight(`category:${a.category}`);
  }

  return score;
}

function freshness(current, candidate) {
  const years = Math.max(0,
      (current.data.date - candidate.data.date) / YEAR_MS);
  const oldEra = current.data.date >= CURRENT_ERA_START &&
    candidate.data.date < CURRENT_ERA_START;

  return YEARLY_DECAY ** years * (oldEra ? OLD_ERA_FACTOR : 1);
}

function scorer(current, items) {
  const weight = rarityWeights(items);

  return (candidate) => {
    const bonus = candidate.data.type === 'post' ? POST_BONUS : 0;
    return (topicOverlap(current, candidate, weight) + bonus) *
      freshness(current, candidate);
  };
}

function toRelated({data}) {
  return {
    title: data.title,
    slug: data.slug,
    type: data.type,
    featured: data.featured,
  };
}

/*
 * `items` is the whole library, newest first; the sort is stable, so equal
 * scores keep that order.
 */
export function relatedItems(current, items) {
  const bySlug = new Map(items.map(item => [item.data.slug, item]));
  const handPicked = (current.data.related || [])
      .map(slug => bySlug.get(slug))
      .filter(item => item && item !== current);

  const score = scorer(current, items);
  const scored = items
      .filter(item => item !== current && !handPicked.includes(item))
      .map(item => ({item, score: score(item)}))
      .filter(({score}) => score > 0)
      .sort((a, b) => b.score - a.score)
      .map(({item}) => item);

  return [...handPicked, ...scored].slice(0, MAX_RELATED).map(toRelated);
}
