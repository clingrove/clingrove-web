import { ADULT_NID, MINOR_NID, TODAY } from '../testing';
import { PersonForm } from './person-form';

function adult(): PersonForm {
  const p = new PersonForm(() => TODAY);
  p.identity.patchValue({ nationalId: ADULT_NID });
  p.personal.patchValue({ nameAr: 'محمد أحمد علي', nameEn: 'Mohamed Ahmed Ali' });
  p.contact.patchValue({ mobile: '01012345678', governorateCode: '01' });
  p.emergency.patchValue({ name: 'Sara', relationship: 'Sister', mobile: '01112345678' });
  return p;
}

describe('PersonForm', () => {
  it('locks gender and date of birth to a valid National ID', () => {
    const p = adult();
    expect(p.personal.controls.gender.disabled).toBeTrue();
    expect(p.personal.getRawValue().dateOfBirth).toBe('1990-05-15');
    p.identity.patchValue({ nationalId: '123' });
    expect(p.personal.controls.gender.enabled).toBeTrue();
    expect(p.personal.getRawValue().gender).toBe('');
  });

  it('an adult may leave the emergency contact out: an empty list is sent', () => {
    const p = adult();
    p.emergency.patchValue({ name: '', relationship: '', mobile: '' });
    expect(p.validate()).toBeTrue();
    expect(p.toInput().emergencyContacts).toEqual([]);
  });

  it('a partly filled emergency contact needs name, relationship and mobile', () => {
    const p = adult();
    p.emergency.patchValue({ name: 'Sara', relationship: '', mobile: '' });
    expect(p.validate()).toBeFalse();
    expect(p.emergency.controls.relationship.errors).toEqual({ required: true });
    expect(p.emergency.controls.mobile.errors).toEqual({ required: true });
    expect(p.emergency.controls.name.errors).toBeNull();
    p.emergency.patchValue({ relationship: 'Sister', mobile: '01112345678' });
    expect(p.validate()).toBeTrue();
  });

  it('marital status and occupation are cleared and not sent for a child', () => {
    const p = adult();
    p.personal.patchValue({ maritalStatus: 'MARRIED', occupation: 'Engineer' });
    expect(p.toInput()).toEqual(
      jasmine.objectContaining({ maritalStatus: 'MARRIED', occupation: 'Engineer' }),
    );
    p.identity.patchValue({ nationalId: MINOR_NID });
    expect(p.minor()).toBeTrue();
    expect(p.personal.getRawValue()).toEqual(
      jasmine.objectContaining({ maritalStatus: '', occupation: '' }),
    );
    expect(p.toInput().occupation).toBeUndefined();
    p.identity.patchValue({ nationalId: ADULT_NID });
    expect(p.minor()).toBeFalse();
    expect(p.personal.getRawValue().occupation).toBe('');
  });

  it('an adult with an emergency contact sends no guardian', () => {
    const p = adult();
    expect(p.minor()).toBeFalse();
    expect(p.validate()).toBeTrue();
    expect(p.toInput()).toEqual({
      identity: { kind: 'NATIONAL_ID', number: ADULT_NID },
      nameAr: 'محمد أحمد علي',
      nameEn: 'Mohamed Ahmed Ali',
      nationality: 'EG',
      mobile: '01012345678',
      address: { governorateCode: '01' },
      emergencyContacts: [{ name: 'Sara', relationship: 'Sister', mobile: '01112345678' }],
      coverages: [],
      guardians: [],
    });
  });

  it('a child with own National ID needs an adult guardian, no emergency contact', () => {
    const p = new PersonForm(() => TODAY);
    p.identity.patchValue({ nationalId: MINOR_NID });
    p.personal.patchValue({ nameAr: 'ليلى محمد', nameEn: 'Laila Mohamed' });
    p.contact.patchValue({ mobile: '01012345678', governorateCode: '01' });
    expect(p.minor()).toBeTrue();
    expect(p.emergency.disabled).toBeTrue();
    expect(p.validate()).toBeFalse();

    p.guardian.patchValue({
      relationship: 'FATHER',
      nameAr: 'محمد أحمد',
      mobile: '01012345678',
      idNumber: MINOR_NID,
    });
    expect(p.guardian.controls.idNumber.errors).toEqual({ 'patient.guardian-not-adult': true });
    p.guardian.patchValue({ idNumber: ADULT_NID });
    expect(p.validate()).toBeTrue();
    const input = p.toInput();
    expect(input.identity).toEqual({ kind: 'MINOR_OWN_ID', number: MINOR_NID });
    expect(input.emergencyContacts).toEqual([]);
    expect(input.guardians).toEqual([
      {
        relationship: 'FATHER',
        nameAr: 'محمد أحمد',
        mobile: '01012345678',
        idType: 'NATIONAL_ID',
        idNumber: ADULT_NID,
        primary: true,
      },
    ]);
  });

  it('a child without ID types gender and date of birth and must be under 18', () => {
    const p = new PersonForm(() => TODAY);
    p.identity.patchValue({ choice: 'NO_ID_MINOR' });
    expect(p.minor()).toBeTrue();
    expect(p.identity.getRawValue().nationality).toBe('EG');
    p.personal.patchValue({ gender: 'MALE', dateOfBirth: '2000-01-01' });
    expect(p.personal.controls.dateOfBirth.errors).toEqual({
      'patient.identity-kind-mismatch': true,
    });
    p.personal.patchValue({ dateOfBirth: '2020-01-01' });
    expect(p.personal.controls.dateOfBirth.valid).toBeTrue();
    expect(p.toInput().identity).toEqual({ kind: 'NO_ID_MINOR' });
  });

  it('a passport may not be Egyptian', () => {
    const p = new PersonForm(() => TODAY);
    p.identity.patchValue({ choice: 'PASSPORT', passportNumber: 'a12 345-67' });
    p.identity.patchValue({ nationality: 'EG' });
    expect(p.identity.controls.nationality.errors).toEqual({
      'patient.passport-nationality-required': true,
    });
    p.identity.patchValue({ nationality: 'SD' });
    expect(p.identity.controls.nationality.valid).toBeTrue();
    expect(p.toInput().identity).toEqual({ kind: 'PASSPORT', number: 'A1234567' });
  });

  it('sends the insurance only when ticked', () => {
    const p = adult();
    p.extra.patchValue({ hasInsurance: true });
    expect(p.validate()).toBeFalse();
    p.extra.patchValue({ payerId: '3f2c1b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b', memberNo: ' M 1 ' });
    expect(p.validate()).toBeTrue();
    expect(p.toInput().coverages).toEqual([
      { payerId: '3f2c1b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b', memberNo: 'M 1', primary: true },
    ]);
  });

  it('the next child gets the previous child’s contact and guardian', () => {
    const first = new PersonForm(() => TODAY);
    first.identity.patchValue({ choice: 'NO_ID_MINOR' });
    first.contact.patchValue({ mobile: '01012345678', governorateCode: '02', city: 'Giza' });
    first.guardian.patchValue({ relationship: 'MOTHER', nameAr: 'منى علي', idNumber: ADULT_NID });
    const next = new PersonForm(() => TODAY);
    next.copyFamilyFrom(first);
    expect(next.contact.getRawValue()).toEqual(
      jasmine.objectContaining({ mobile: '01012345678', governorateCode: '02', city: 'Giza' }),
    );
    expect(next.guardian.getRawValue()).toEqual(
      jasmine.objectContaining({ relationship: 'MOTHER', nameAr: 'منى علي' }),
    );
    expect(next.personal.getRawValue().nameAr).toBe('');
  });
});
