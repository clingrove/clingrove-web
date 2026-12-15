import { inviteTone, statusTone } from './tones';

describe('tones', () => {
  it('shows an active organization as success and a suspended one as warning', () => {
    expect(statusTone('ACTIVE')).toBe('success');
    expect(statusTone('SUSPENDED')).toBe('warning');
  });

  it('never shows an invite in the success tone of an active organization', () => {
    expect(inviteTone('INVITED')).toBe('info');
    expect(inviteTone('FAILED')).toBe('danger');
    expect(inviteTone('PENDING')).toBe('neutral');
    expect(inviteTone('DISABLED')).toBe('neutral');
    expect(inviteTone(null)).toBe('neutral');
  });
});
