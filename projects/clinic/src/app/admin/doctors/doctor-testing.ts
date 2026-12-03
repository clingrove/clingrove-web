import { Center, Doctor } from '../admin.models';

/** Test data shared by the doctor specs (made-up people). */

export const DOCTOR: Doctor = {
  id: 'd1',
  userId: 'u1',
  fullNameAr: 'منى حسن',
  fullNameEn: 'Mona Hassan',
  gender: 'FEMALE',
  title: 'SPECIALIST',
  specialty: { id: 's1', nameAr: 'طب الأسنان', nameEn: 'Dentistry', active: true },
  syndicateNo: '12345',
  syndicateCardExpiry: '2030-01-01',
  practiceLicenseNo: null,
  practiceLicenseExpiry: null,
  nationalIdMasked: '2**********245',
  email: 'mona@nile.example',
  mobile: '+201001234567',
  centers: [],
  loginStatus: 'INVITED',
  active: true,
  version: 4,
};

export function testCenter(id: string, specialtyIds: string[], active = true): Center {
  return {
    id,
    nameAr: `مركز ${id}`,
    nameEn: `Center ${id}`,
    mohLicenseNo: 'M',
    mohLicenseExpiry: '2030-01-01',
    licenseExpired: false,
    etaBranchCode: null,
    governorate: { code: 'CAI', nameAr: 'القاهرة', nameEn: 'Cairo' },
    city: 'Cairo',
    address: 'x',
    phone: '+20223456789',
    specialties: specialtyIds.map((s) => ({ id: s, nameAr: s, nameEn: s, active: true })),
    active,
    version: 0,
  };
}
