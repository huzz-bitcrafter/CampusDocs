import { expect, it } from 'vitest';
import { teamLoginEmail } from './AuthPage';

const origin = 'http://localhost:3000';
const api = 'http://127.0.0.1:8000/api/v1';
const email = 'local-team@example.org';

it('suggests the configured email for local live sign-in', () => {
  expect(teamLoginEmail(origin, api, false, ' ' + email + ' ')).toBe(email);
});

it('never defaults a shared, demo, unconfigured or remote sign-in', () => {
  expect(teamLoginEmail(origin, api, false)).toBe('');
  expect(teamLoginEmail(origin, api, true, email)).toBe('');
  expect(teamLoginEmail('https://campus.example', api, false, email)).toBe('');
  expect(teamLoginEmail(origin, 'https://campus.example/api', false, email)).toBe('');
  expect(teamLoginEmail(origin, 'http://localhost.example/api', false, email)).toBe('');
});
