import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import app from '../src/index.js';

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

test('health endpoint reports API status', async () => {
  const response = await fetch(`${baseUrl}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', service: 'Queens Model School API' });
});

test('login rejects invalid input before querying the database', async () => {
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: '', password: 'short', role: 'unknown' })
  });
  assert.equal(response.status, 422);
  assert.equal((await response.json()).message, 'Please check the submitted information.');
});

test('student login accepts an admission number as the identifier', async () => {
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'QMS/2026/0001', password: 'short', role: 'student' })
  });
  assert.equal(response.status, 422);
  const result = await response.json();
  assert.deepEqual(result.errors.map(error => error.path), ['password']);
});

test('admission applications reject invalid contact, state/LGA, and password input before persistence', async () => {
  const response = await fetch(`${baseUrl}/admissions/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      firstName: 'Test', lastName: 'Applicant', email: 'not-an-email', phone: '12', gender: 'Other',
      dateOfBirth: 'not-a-date', guardianName: 'Guardian', guardianPhone: '12', stateOfOrigin: 'Invalid State',
      lga: 'Unknown LGA', homeAddress: '', classAppliedFor: 'Primary 1', password: 'weak'
    })
  });
  assert.equal(response.status, 422);
  const result = await response.json();
  assert.equal(result.message, 'Please check the submitted information.');
  assert.ok(result.errors.length >= 8);
});

test('admission applicant dashboards and administrator records require authentication', async () => {
  const ownApplication = await fetch(`${baseUrl}/admissions/applicant/me`);
  assert.equal(ownApplication.status, 401);
  const allApplications = await fetch(`${baseUrl}/admissions/applications`);
  assert.equal(allApplications.status, 401);
  const settings = await fetch(`${baseUrl}/admissions/settings`);
  assert.equal(settings.status, 401);
});

test('public account signup is disabled in favor of verified access requests', async () => {
  const response = await fetch(`${baseUrl}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Unverified User', email: 'unverified@example.com', password: 'StrongPass123!', role: 'student' })
  });
  assert.equal(response.status, 410);
  assert.match((await response.json()).message, /portal access request/i);
});

test('account requests reject unsupported roles', async () => {
  const response = await fetch(`${baseUrl}/account-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test User', email: 'test@example.com', phone: '12345', requestedRole: 'administrator' })
  });
  assert.equal(response.status, 422);
  assert.equal((await response.json()).message, 'Please check the submitted information.');
});

test('account requests enforce a strong password before persistence', async () => {
  const response = await fetch(`${baseUrl}/account-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test Student', email: 'student@example.com', phone: '12345', password: 'weak', requestedRole: 'student', admissionNumber: 'QMS/001' })
  });
  assert.equal(response.status, 422);
  assert.equal((await response.json()).message, 'Please check the submitted information.');
});

test('only authenticated administrators can view or approve account requests', async () => {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const listResponse = await fetch(`${baseUrl}/account-requests`);
    assert.equal(listResponse.status, 401);
    assert.equal((await listResponse.json()).message, 'Authentication required.');
  }

  const approvalResponse = await fetch(`${baseUrl}/account-requests/507f1f77bcf86cd799439011/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'approved' })
  });
  assert.equal(approvalResponse.status, 401);
  assert.equal((await approvalResponse.json()).message, 'Authentication required.');

  const deleteResponse = await fetch(`${baseUrl}/account-requests/507f1f77bcf86cd799439011`, { method: 'DELETE' });
  assert.equal(deleteResponse.status, 401);
  assert.equal((await deleteResponse.json()).message, 'Authentication required.');
});

test('subject registration catalog requires authentication', async () => {
  const response = await fetch(`${baseUrl}/subject-registration/configuration`);
  assert.equal(response.status, 401);
  assert.equal((await response.json()).message, 'Authentication required.');
});

test('admissions review endpoints require authentication', async () => {
  const listResponse = await fetch(`${baseUrl}/enquiries?type=admissions`);
  assert.equal(listResponse.status, 401);
  assert.equal((await listResponse.json()).message, 'Authentication required.');

  const deleteResponse = await fetch(`${baseUrl}/enquiries/507f1f77bcf86cd799439011`, { method: 'DELETE' });
  assert.equal(deleteResponse.status, 401);
  assert.equal((await deleteResponse.json()).message, 'Authentication required.');

  const updateResponse = await fetch(`${baseUrl}/enquiries/507f1f77bcf86cd799439011/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'approved' })
  });
  assert.equal(updateResponse.status, 401);
  assert.equal((await updateResponse.json()).message, 'Authentication required.');

  const admitResponse = await fetch(`${baseUrl}/enquiries/507f1f77bcf86cd799439011/admit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ className: 'JSS 1', academicSession: '2026/2027' })
  });
  assert.equal(admitResponse.status, 401);
  assert.equal((await admitResponse.json()).message, 'Authentication required.');
});

test('student profiles cannot be created without administrator authentication', async () => {
  const response = await fetch(`${baseUrl}/students`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ firstName: 'Test', lastName: 'Student', className: 'JSS 1', academicSession: '2026/2027' })
  });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).message, 'Authentication required.');
});
