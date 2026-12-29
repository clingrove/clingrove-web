import { appointmentSearch } from './appointment-search';

describe('appointmentSearch', () => {
  it('digits are a mobile, also Arabic ones and with separators', () => {
    expect(appointmentSearch('0190')).toEqual({ mobile: '0190' });
    expect(appointmentSearch(' ٠١٩ ٠٠٠ ')).toEqual({ mobile: '019000' });
    expect(appointmentSearch('+20 100-123-4567')).toEqual({ mobile: '01001234567' });
  });

  it('Arabic letters are an Arabic name, anything else an English one', () => {
    expect(appointmentSearch(' عمر  خالد ')).toEqual({ nameAr: 'عمر خالد' });
    expect(appointmentSearch('Omar  K')).toEqual({ nameEn: 'Omar K' });
  });

  it('needs three characters, spaces around them not counted', () => {
    for (const typed of ['', '   ', '01', '٠١', ' عم ', 'Om ', '0 1']) {
      expect(appointmentSearch(typed)).withContext(typed).toBeNull();
    }
  });
});
