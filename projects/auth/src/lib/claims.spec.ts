import { centerIdsFromClaims } from './claims';

describe('centerIdsFromClaims', () => {
  it('reads the center_ids array and drops anything that is not an id', () => {
    expect(centerIdsFromClaims({ center_ids: ['c1', '', 7, 'c2'] })).toEqual(['c1', 'c2']);
  });

  it('is empty without the claim or when signed out', () => {
    expect(centerIdsFromClaims({})).toEqual([]);
    expect(centerIdsFromClaims({ center_ids: 'c1' })).toEqual([]);
    expect(centerIdsFromClaims(null)).toEqual([]);
  });
});
