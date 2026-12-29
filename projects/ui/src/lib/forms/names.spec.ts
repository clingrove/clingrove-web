import { nameSearchKey } from './names';

describe('nameSearchKey', () => {
  it('Arabic letters are nameAr, anything else nameEn', () => {
    expect(nameSearchKey('  منى   أحمد ')).toEqual({ nameAr: 'منى أحمد' });
    expect(nameSearchKey('Mona منى')).toEqual({ nameAr: 'Mona منى' });
    expect(nameSearchKey(' Mona  Ahmed ')).toEqual({ nameEn: 'Mona Ahmed' });
    expect(nameSearchKey('١٢٣')).toEqual({ nameEn: '١٢٣' });
  });

  it('is null when nothing is typed', () => {
    expect(nameSearchKey('  ')).toBeNull();
  });
});
