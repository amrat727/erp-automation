import { test, expect, login } from '../_helpers/api-fixtures';

// Login and "who am I" through the API (no browser). Read-only: logging in saves nothing.

test.describe('API auth', () => {
  test('login with the right details returns a token and the user', async () => {
    const { res, body } = await login(process.env.ERP_COMPANY_CODE!, process.env.ERP_USERNAME!, process.env.ERP_PASSWORD!);
    expect(res.status()).toBe(200);
    expect(body.token, 'token').toBeTruthy();
    expect(body.refreshToken, 'refreshToken').toBeTruthy();
    expect(body.userName).toBe(process.env.ERP_USERNAME);
    expect(body.role).toBeTruthy();
  });

  test('wrong password is refused and gives no token', async () => {
    const { res, body } = await login(process.env.ERP_COMPANY_CODE!, process.env.ERP_USERNAME!, 'Wrong-Password-123!');
    expect([400, 401]).toContain(res.status());
    expect(body.token).toBeFalsy();
  });

  test('unknown company code is refused', async () => {
    const { res, body } = await login('zzzz-no-such', process.env.ERP_USERNAME!, 'x');
    expect([400, 401, 404]).toContain(res.status());
    expect(body.token).toBeFalsy();
  });

  test('empty login body is refused (400/401), not a server error', async () => {
    const { res } = await login('', '', '');
    expect(res.status()).toBeLessThan(500);
    expect(res.status()).toBeGreaterThanOrEqual(400);
  });

  test('the error for a wrong password does not say which part was wrong', async () => {
    const wrongUser = await login(process.env.ERP_COMPANY_CODE!, 'no-such-user-zz', 'Wrong-Password-123!');
    const wrongPass = await login(process.env.ERP_COMPANY_CODE!, process.env.ERP_USERNAME!, 'Wrong-Password-123!');
    expect(wrongUser.res.status()).toBe(wrongPass.res.status());
    expect(JSON.stringify(wrongUser.body)).toBe(JSON.stringify(wrongPass.body));
  });

  test('/auth/me returns the logged-in user and company', async ({ api }) => {
    const res = await api.get('/auth/me');
    expect(res.status()).toBe(200);
    const me = await res.json();
    for (const k of ['userId', 'companyId', 'companyName', 'companyCode', 'role', 'isPlatformAdmin']) expect(me, k).toHaveProperty(k);
    expect(me.companyCode.toLowerCase()).toBe(process.env.ERP_COMPANY_CODE!.toLowerCase());
  });

  test('/auth/me does not leak a password or token', async ({ api }) => {
    const text = await (await api.get('/auth/me')).text();
    expect(text).not.toMatch(/password|passwordHash|"token"|refreshToken/i);
  });
});
