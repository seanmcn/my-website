import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {relatedItems} from '../../src/lib/related.mjs';

/*
 * The Related rail's rules (src/lib/related.mjs), on small made-up libraries.
 */
function item(slug, {
  type = 'post',
  date = '2025-06-01',
  tags = [],
  category = '',
  series,
  related = [],
} = {}) {
  return {
    id: slug,
    data: {
      slug,
      title: slug,
      type,
      date: new Date(date),
      tags,
      category,
      series,
      related,
    },
  };
}

// Old unrelated notes that pad the library and make `common` a common tag.
const filler = Array.from({length: 8}, (_, n) =>
  item(`filler-${n}`, {type: 'note', date: '2010-01-01', tags: ['common']}));

const slugs = (current, items) =>
  relatedItems(current, items).map(related => related.slug);

describe('relatedItems', () => {
  test('puts hand-picked items first, in the order given', () => {
    const current = item('current', {
      tags: ['php'],
      related: ['picked-b', 'picked-a'],
    });
    const items = [
      current,
      item('match', {tags: ['php']}),
      item('picked-a', {type: 'find', date: '2009-01-01'}),
      item('picked-b', {type: 'note', date: '2009-01-01'}),
      ...filler,
    ];

    assert.deepEqual(slugs(current, items), ['picked-b', 'picked-a', 'match']);
  });

  test('ignores hand-picked slugs that are missing or the item itself', () => {
    const current = item('current', {related: ['missing', 'current']});
    const items = [current, item('other'), ...filler];

    assert.deepEqual(slugs(current, items), ['other']);
  });

  test('counts a rare shared tag for more than a common one', () => {
    const current = item('current', {tags: ['rare', 'common']});
    const items = [
      current,
      item('shares-common', {tags: ['common']}),
      item('shares-rare', {tags: ['rare']}),
      ...filler,
    ];

    assert.deepEqual(slugs(current, items).slice(0, 2),
        ['shares-rare', 'shares-common']);
  });

  test('ranks the same series above shared tags', () => {
    const current = item('current', {series: 'RTS', tags: ['rare']});
    const items = [
      current,
      item('shares-tag', {tags: ['rare']}),
      item('same-series', {type: 'note', series: 'rts'}),
      ...filler,
    ];

    assert.equal(slugs(current, items)[0], 'same-series');
  });

  describe('type', () => {
    test('prefers an unrelated post to an unrelated note or find', () => {
      const current = item('current', {tags: ['php']});
      const items = [
        current,
        item('note', {type: 'note'}),
        item('find', {type: 'find'}),
        item('post', {date: '2025-01-01'}),
        ...filler,
      ];

      assert.deepEqual(slugs(current, items), ['post']);
    });

    test('prefers a post when the matches are equally weak', () => {
      const current = item('current', {category: 'systems'});
      const items = [
        current,
        item('note', {type: 'note', category: 'systems'}),
        item('post', {category: 'systems'}),
        ...filler,
      ];

      assert.deepEqual(slugs(current, items).slice(0, 2), ['post', 'note']);
    });

    test('lets a clearly related note beat a weakly related post', () => {
      const current = item('current', {
        category: 'systems',
        tags: ['linux', 'ubuntu'],
      });
      const items = [
        current,
        item('weak-post', {category: 'systems'}),
        item('strong-note', {type: 'note', tags: ['linux', 'ubuntu']}),
        ...filler,
      ];

      assert.equal(slugs(current, items)[0], 'strong-note');
    });
  });

  describe('recency', () => {
    test('marks pre-2023 items well down on pages from 2023 on', () => {
      const current = item('current', {date: '2025-06-01', tags: ['php']});
      const items = [
        current,
        item('recent-unrelated', {date: '2025-01-01'}),
        item('old-match', {date: '2021-06-01', tags: ['php']}),
        ...filler,
      ];

      assert.deepEqual(slugs(current, items).slice(0, 2),
          ['recent-unrelated', 'old-match']);
    });

    test('still shows a strongly related pre-2023 item', () => {
      const current = item('current', {date: '2025-06-01', series: 'kobas'});
      const items = [
        current,
        item('recent-unrelated', {date: '2025-01-01'}),
        item('old-series', {date: '2021-06-01', series: 'kobas'}),
        ...filler,
      ];

      assert.equal(slugs(current, items)[0], 'old-series');
    });

    test('prefers the newer of two equal matches', () => {
      const current = item('current', {date: '2025-06-01', tags: ['php']});
      const items = [
        current,
        item('older', {date: '2023-03-01', tags: ['php']}),
        item('newer', {date: '2025-03-01', tags: ['php']}),
        ...filler,
      ];

      assert.deepEqual(slugs(current, items).slice(0, 2), ['newer', 'older']);
    });

    test('keeps related items on older pages instead of new unrelated posts',
        () => {
          const current = item('current', {date: '2015-06-01', tags: ['php']});
          const items = [
            item('new-unrelated', {date: '2026-01-01'}),
            current,
            item('old-match',
                {type: 'note', date: '2011-06-01', tags: ['php']}),
            ...filler,
          ];

          assert.equal(slugs(current, items)[0], 'old-match');
        });
  });

  test('shows at most three items', () => {
    const current = item('current', {tags: ['php']});
    const items = [
      current,
      ...Array.from({length: 5}, (_, n) => item(`match-${n}`, {tags: ['php']})),
      ...filler,
    ];

    assert.equal(relatedItems(current, items).length, 3);
  });
});
