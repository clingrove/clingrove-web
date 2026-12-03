import { FormControl } from '@angular/forms';

import {
  egyptianMobileValidator,
  egyptianPhoneValidator,
  isEgyptianMobile,
  isEgyptianPhone,
  toNationalPhone,
} from './egyptian-phone';

describe('Egyptian phone', () => {
  it('turns typed forms into the national form', () => {
    expect(toNationalPhone('+20 100 123 4567')).toBe('01001234567');
    expect(toNationalPhone('0020-100-123-4567')).toBe('01001234567');
    expect(toNationalPhone('201001234567')).toBe('01001234567');
    expect(toNationalPhone('٠١٠٠١٢٣٤٥٦٧')).toBe('01001234567');
    expect(toNationalPhone('(02) 2345 6789')).toBe('0223456789');
  });

  it('mobile: 010, 011, 012, 015 + 8 digits', () => {
    for (const ok of ['01001234567', '01101234567', '01201234567', '01501234567']) {
      expect(isEgyptianMobile(ok)).withContext(ok).toBeTrue();
    }
    for (const bad of ['01301234567', '0100123456', '0223456789']) {
      expect(isEgyptianMobile(bad)).withContext(bad).toBeFalse();
    }
  });

  it('phone: a mobile or a landline', () => {
    expect(isEgyptianPhone('0223456789')).toBeTrue();
    expect(isEgyptianPhone('045123456')).toBeTrue();
    expect(isEgyptianPhone('01001234567')).toBeTrue();
    expect(isEgyptianPhone('12345')).toBeFalse();
  });

  it('validators use the server error codes and let empty values pass', () => {
    expect(egyptianMobileValidator(new FormControl(''))).toBeNull();
    expect(egyptianMobileValidator(new FormControl('0223456789'))).toEqual({
      'validation.egyptian-mobile': true,
    });
    expect(egyptianPhoneValidator(new FormControl('1'))).toEqual({
      'validation.egyptian-phone': true,
    });
  });
});
