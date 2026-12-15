import { SPECIALTIES, click, setUp, texts } from '../admin-testing';
import { Page } from '../admin.models';
import { DOCTOR, testCenter } from './doctor-testing';
import { DoctorsPage, searchCriteria } from './doctors-page';

const URL = '/api/v1/admin/doctors';

function page<T>(content: T[]): Page<T> {
  return { content, page: 0, size: 20, totalElements: content.length, totalPages: 1 };
}

describe('searchCriteria', () => {
  it('reads the box as National ID, syndicate no. or name', () => {
    expect(searchCriteria('29001150101234')).toEqual({ nationalId: '29001150101234' });
    expect(searchCriteria(' 12345 ')).toEqual({ syndicateNo: '12345' });
    expect(searchCriteria('Mona')).toEqual({ name: 'Mona' });
    expect(searchCriteria('   ')).toBeNull();
  });
});

describe('DoctorsPage', () => {
  async function render() {
    const h = setUp(DoctorsPage);
    await h.fixture.whenStable();
    h.backend.expectOne('/api/v1/admin/specialties').flush(SPECIALTIES);
    h.backend
      .expectOne((r) => r.url === '/api/v1/admin/centers')
      .flush(page([testCenter('c1', ['s1'])]));
    const list = h.backend.expectOne((r) => r.url === URL && r.method === 'GET');
    expect(list.request.params.get('active')).toBe('true');
    list.flush(page([{ ...DOCTOR, loginStatus: 'FAILED' }]));
    await h.fixture.whenStable();
    return h;
  }

  it('shows the masked National ID and the login status by default', async () => {
    const h = await render();
    expect(texts(h.el, 'masked-id')).toEqual([DOCTOR.nationalIdMasked]);
    expect(texts(h.el, 'login-status')).toEqual([h.t('admin.doctors.login.FAILED')]);
  });

  it('searches by National ID in a POST body, never the URL', async () => {
    const h = await render();
    const input = h.el.querySelector<HTMLInputElement>('[data-testid="search-input"]')!;
    input.value = '29001150101234';
    input.dispatchEvent(new Event('input'));
    click(h.el, 'search');
    const req = h.backend.expectOne((r) => r.url === `${URL}/search`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ nationalId: '29001150101234' });
    expect(req.request.urlWithParams).not.toContain('29001150101234');
    req.flush(page([]));
    await h.fixture.whenStable();
    expect(h.el.textContent).toContain(h.t('admin.doctors.search.none'));
  });

  it('opens the doctor from the row and keeps the other actions in the row menu', async () => {
    const h = await render();
    expect(h.el.querySelector('[data-testid="edit-doctor"]')?.getAttribute('href')).toContain(
      DOCTOR.id,
    );
    const trigger = h.el.querySelector<HTMLButtonElement>('[data-testid="row-actions"]')!;
    expect(trigger.getAttribute('aria-label')).toContain(DOCTOR.fullNameAr);

    trigger.click();
    await h.fixture.whenStable();
    const menu = document.querySelector('[data-testid="row-menu"]')!;
    expect(menu.getAttribute('role')).toBe('menu');
    const items = Array.from(menu.querySelectorAll('[role="menuitem"]')).map((i) =>
      i.getAttribute('data-testid'),
    );
    expect(items).toEqual(['show-id', 'assign-centers', 'resend-invite', 'toggle-doctor']);
    document.querySelectorAll('.cdk-overlay-container').forEach((c) => (c.innerHTML = ''));
  });
});
