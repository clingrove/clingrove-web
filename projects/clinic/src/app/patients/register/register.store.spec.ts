import { TestBed } from '@angular/core/testing';

import { CENTER_A, CENTER_B } from '../patients-testing';
import { lowField, scanFields } from '../../scan/scan-testing';
import { RegisterStore, maritalStatusOf } from './register.store';
import {
  ADULT_NID,
  GUARDIAN_NID,
  MINOR_NID,
  fillAdult,
  fillChildWithoutId,
  setUpRegister,
} from './register-testing';
import { StepConsent } from './step-consent';

async function store(centerIds = [CENTER_A]): Promise<RegisterStore> {
  await setUpRegister(StepConsent, { centerIds });
  return TestBed.inject(RegisterStore);
}

describe('RegisterStore', () => {
  it('picks the only center; leaves it open with several', async () => {
    expect((await store()).identity.controls.centerId.value).toBe(CENTER_A);
    TestBed.resetTestingModule();
    expect((await store([CENTER_A, CENTER_B])).identity.controls.centerId.value).toBe('');
  });

  it('builds the body of an adult with a National ID: DOB and gender left to the server', async () => {
    const s = await store();
    fillAdult(s);
    expect(s.toRequest()).toEqual({
      centerId: CENTER_A,
      identity: { kind: 'NATIONAL_ID', number: ADULT_NID },
      nameAr: 'محمد أحمد علي',
      nameEn: 'Mohamed Ahmed Ali',
      nationality: 'EG',
      mobile: '01001234567',
      address: { governorateCode: 'CAI' },
      emergencyContacts: [{ name: 'أحمد علي', relationship: 'أخ', mobile: '01112345678' }],
      coverages: [],
      consents: [{ type: 'DATA_PROCESSING', granted: true, textVersion: 1 }],
      registeredVia: 'DESK_FORM',
      guardians: [],
    });
  });

  it('a minor National ID is sent as MINOR_OWN_ID and needs a guardian, not an emergency contact', async () => {
    const s = await store();
    s.identity.patchValue({ nationalId: MINOR_NID });
    expect(s.isMinor()).toBeTrue();
    expect(s.steps()).toContain('guardians');
    expect(s.toRequest().identity.kind).toBe('MINOR_OWN_ID');
    expect(s.guardians.errors).toEqual({ 'patient.guardian-required': true });
    expect(s.contact.controls.emergencyContacts.errors).toBeNull();

    s.identity.patchValue({ nationalId: ADULT_NID });
    expect(s.steps()).not.toContain('guardians');
    expect(s.guardians.errors).toBeNull();
    expect(s.contact.controls.emergencyContacts.errors).toEqual({
      'patient.emergency-contact-required': true,
    });
  });

  it('a child without ID sends gender, DOB, the guardians and a differentChild reason when given', async () => {
    const s = await store();
    fillChildWithoutId(s);
    const body = s.toRequest({ differentChild: { reason: 'توأم' } });
    expect(body.identity).toEqual({ kind: 'NO_ID_MINOR' });
    expect(body.gender).toBe('MALE');
    expect(body.dateOfBirth).toBe('2020-05-01');
    expect(body.nationality).toBe('EG');
    expect(body.guardians).toEqual([
      {
        relationship: 'FATHER',
        nameAr: 'أحمد محمد',
        mobile: '01012345678',
        idType: 'NATIONAL_ID',
        idNumber: GUARDIAN_NID,
        primary: true,
      },
    ]);
    expect(body.differentChild).toEqual({ reason: 'توأم' });
  });

  it('upgrades a Provisional: provisionalPatientId and linkToExisting', async () => {
    const s = await store();
    fillAdult(s);
    s.provisionalId.set('prov-1');
    expect(s.toRequest({ linkToExisting: 'p9' })).toEqual(
      jasmine.objectContaining({ provisionalPatientId: 'prov-1', linkToExisting: 'p9' }),
    );
  });

  it('maps server fields to their step', async () => {
    const s = await store();
    expect(s.stepOf('identity.number')).toBe('identity');
    expect(s.stepOf('address.governorateCode')).toBe('contact');
    expect(s.stepOf('emergencyContacts[0].mobile')).toBe('contact');
    expect(s.stepOf('consents')).toBe('consent');
    expect(s.stepOf('guardians[0].idNumber')).toBeNull(); // no guardians step for an adult
  });

  describe('ID scan (LLD-PAT-01 §4.3)', () => {
    it('fills the form from the card and registers via DESK_SCAN', async () => {
      const s = await store();
      s.applyScan(scanFields());
      expect(s.identity.getRawValue()).toEqual(
        jasmine.objectContaining({
          choice: 'NATIONAL_ID',
          nationalId: ADULT_NID,
          cardExpiry: '2030-01-31',
        }),
      );
      expect(s.personal.getRawValue()).toEqual(
        jasmine.objectContaining({
          nameAr: 'محمد أحمد علي',
          occupation: 'مهندس',
          maritalStatus: 'MARRIED',
          gender: 'MALE',
          dateOfBirth: '1990-01-15',
        }),
      );
      expect(s.contact.controls.address.value).toBe('١٢ شارع التحرير، الدقي');
      expect(s.lowConfidence().size).toBe(0);
      expect(s.toRequest().registeredVia).toBe('DESK_SCAN');
    });

    it('highlights fields under 0.8 until they are edited', async () => {
      const s = await store();
      s.applyScan(scanFields({ nameAr: lowField('محمد احمد علي', 0.79), address: lowField('x') }));
      expect([...s.lowConfidence()].sort()).toEqual(['address', 'nameAr']);
      s.personal.controls.nameAr.setValue('محمد أحمد علي');
      expect([...s.lowConfidence()]).toEqual(['address']);
    });

    it('leaves the form as it is for fields not read; flags what does not fit', async () => {
      const s = await store();
      s.personal.controls.occupation.setValue('طبيب');
      s.applyScan(
        scanFields({
          occupation: { value: null, confidence: 0 },
          maritalStatus: { value: 'غير معروف', confidence: 0.99 },
          cardExpiry: { value: '31/01/2030', confidence: 0.99 },
        }),
      );
      expect(s.personal.controls.occupation.value).toBe('طبيب');
      expect(s.personal.controls.maritalStatus.value).toBe('');
      expect(s.identity.controls.cardExpiry.value).toBe('');
      expect([...s.lowConfidence()].sort()).toEqual(['cardExpiry', 'maritalStatus']);
    });

    it('warns about an expired card', async () => {
      const s = await store();
      s.applyScan(scanFields({ cardExpiry: { value: '2001-01-01', confidence: 0.9 } }));
      expect(s.cardExpired()).toBeTrue();
    });

    it('reads the marital status as printed, male or female form', () => {
      expect(maritalStatusOf('أعزب')).toBe('SINGLE');
      expect(maritalStatusOf('آنسة')).toBe('SINGLE');
      expect(maritalStatusOf('متزوجة')).toBe('MARRIED');
      expect(maritalStatusOf('مطلقة')).toBe('DIVORCED');
      expect(maritalStatusOf('أرملة')).toBe('WIDOWED');
      expect(maritalStatusOf('؟')).toBeNull();
    });
  });
});
