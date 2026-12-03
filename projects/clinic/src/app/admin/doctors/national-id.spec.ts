import { FormControl, FormGroup } from '@angular/forms';

import {
  NID_CENTURY,
  NID_DATE,
  NID_LENGTH,
  NID_MISMATCH,
  checkNationalId,
  nationalIdMatchValidator,
  nationalIdValidator,
} from './national-id';

const TODAY = '2026-12-03';

describe('National ID (client check)', () => {
  // Made-up IDs: century, YYMMDD, governorate, serial, gender digit (13), check digit.
  const table: {
    id: string;
    why: string;
    expected: { dateOfBirth: string; gender: string } | string;
  }[] = [
    {
      id: '29001150101234',
      why: '1990, male (3 odd)',
      expected: { dateOfBirth: '1990-01-15', gender: 'MALE' },
    },
    {
      id: '29001150101245',
      why: '1990, female (4 even)',
      expected: { dateOfBirth: '1990-01-15', gender: 'FEMALE' },
    },
    {
      id: '30002290101219',
      why: '2000 leap day, male',
      expected: { dateOfBirth: '2000-02-29', gender: 'MALE' },
    },
    {
      id: '  29001150101234 ',
      why: 'spaces trimmed',
      expected: { dateOfBirth: '1990-01-15', gender: 'MALE' },
    },
    { id: '2900115010123', why: '13 digits', expected: NID_LENGTH },
    { id: '290011501012345', why: '15 digits', expected: NID_LENGTH },
    { id: '2900115010123a', why: 'a letter', expected: NID_LENGTH },
    { id: '', why: 'empty', expected: NID_LENGTH },
    { id: '19001150101234', why: 'century 1', expected: NID_CENTURY },
    { id: '49001150101234', why: 'century 4', expected: NID_CENTURY },
    { id: '29013150101234', why: 'month 13', expected: NID_DATE },
    { id: '29002300101234', why: '30 February', expected: NID_DATE },
    { id: '29102290101234', why: '29 February 1991', expected: NID_DATE },
    { id: '29001000101234', why: 'day 00', expected: NID_DATE },
    { id: '32701010101234', why: 'born in 2027, after today', expected: NID_DATE },
  ];

  for (const row of table) {
    it(`${row.why} → ${typeof row.expected === 'string' ? row.expected : 'ok'}`, () => {
      const check = checkNationalId(row.id, TODAY);
      if (typeof row.expected === 'string') {
        expect(check).toEqual({ ok: false, code: row.expected } as never);
      } else {
        expect(check).toEqual({ ok: true, facts: row.expected } as never);
      }
    });
  }

  it('control validator: empty passes, errors carry the code', () => {
    const validate = nationalIdValidator(() => TODAY);
    expect(validate(new FormControl(''))).toBeNull();
    expect(validate(new FormControl('29001150101234'))).toBeNull();
    expect(validate(new FormControl('123'))).toEqual({ [NID_LENGTH]: true });
  });

  describe('gender and date of birth must match (R-12)', () => {
    function group(nationalId: string, gender: string, dateOfBirth: string) {
      return new FormGroup(
        {
          nationalId: new FormControl(nationalId),
          gender: new FormControl(gender),
          dateOfBirth: new FormControl(dateOfBirth),
        },
        { validators: nationalIdMatchValidator(undefined, () => TODAY) },
      );
    }

    const cases: [string, string, string, boolean][] = [
      ['29001150101234', 'MALE', '1990-01-15', true],
      ['29001150101234', 'FEMALE', '1990-01-15', false],
      ['29001150101234', 'MALE', '1990-01-16', false],
      ['29001150101245', 'FEMALE', '1990-01-15', true],
      ['29001150101234', '', '', true], // nothing to compare yet
      ['', 'MALE', '1990-01-15', true], // no ID: nothing to check
      ['123', 'FEMALE', '1990-01-15', true], // malformed: the control shows its own error
    ];
    for (const [id, gender, dob, ok] of cases) {
      it(`${id || '(none)'} / ${gender || '-'} / ${dob || '-'} → ${ok ? 'ok' : 'mismatch'}`, () => {
        expect(group(id, gender, dob).hasError(NID_MISMATCH)).toBe(!ok);
      });
    }
  });
});
