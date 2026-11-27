import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/index.js';
import { AdmissionApplication, AdmissionCriterion, AdmissionSettings, Student, User } from '../src/models/index.js';

const testMongoUri = process.env.MONGODB_TEST_URI;
const testDatabase = testMongoUri ? decodeURIComponent(new URL(testMongoUri).pathname.slice(1)) : '';
const safeTestDatabase = /(?:^|[_-])test$/i.test(testDatabase);
const skipReason = !testMongoUri ? 'Set MONGODB_TEST_URI to a disposable database ending in _test to run database integration checks.' : !safeTestDatabase ? 'MONGODB_TEST_URI must target a dedicated database whose name ends in _test.' : false;
const secret = 'admissions-integration-test-secret-only';
let server;
let baseUrl;
let administratorToken;

process.env.JWT_SECRET = secret;

before(async () => {
  if (skipReason) return;
  await mongoose.connect(testMongoUri);
  await mongoose.connection.dropDatabase();
  await Promise.all([AdmissionApplication.init(), AdmissionCriterion.init(), AdmissionSettings.init(), Student.init(), User.init()]);
  await AdmissionSettings.create({ key: 'main', prefix: 'QMS/ADM', numberingYear: '2098', admissionSession: '2098/2099', applicationsEnabled: true });
  const admin = await User.create({ name: 'Admissions Test Admin', email: 'admissions-admin@test.invalid', passwordHash: await bcrypt.hash('IntegrationAdminPassword!2026', 12), role: 'administrator' });
  administratorToken = jwt.sign({ sub: admin.id, ver: 0 }, secret, { expiresIn: '1h' });
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (skipReason) return;
  if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('multiple applicants receive unique numbers and only their own linked dashboard', { skip: skipReason }, async () => {
  const applicants = [
    { firstName: 'Ada', middleName: '', lastName: 'Okafor', email: 'ada-applicant@test.invalid', phone: '+2348011111001', gender: 'Female', dateOfBirth: '2012-02-11', guardianName: 'Guardian One', guardianPhone: '+2348022222001', guardianEmail: '', stateOfOrigin: 'Abia', lga: 'Aba North', homeAddress: 'Test address one', classAppliedFor: 'JSS 1', password: 'StrongPass!2026Ada' },
    { firstName: 'Tunde', middleName: 'Kola', lastName: 'Bello', email: 'tunde-applicant@test.invalid', phone: '+2348011111002', gender: 'Male', dateOfBirth: '2011-06-20', guardianName: 'Guardian Two', guardianPhone: '+2348022222002', guardianEmail: '', stateOfOrigin: 'Lagos', lga: 'Ikeja', homeAddress: 'Test address two', classAppliedFor: 'JSS 2', password: 'StrongPass!2026Tunde' }
  ];
  const submissions = await Promise.all(applicants.map(payload => fetch(`${baseUrl}/admissions/applications`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })));
  assert.deepEqual(submissions.map(response => response.status), [201, 201]);
  const submitted = await Promise.all(submissions.map(response => response.json()));
  const applicantNumbers = submitted.map(result => result.applicant.applicantNumber);
  assert.equal(new Set(applicantNumbers).size, 2);
  assert.ok(applicantNumbers.every(value => /^QMS\/ADM\/2098\/\d{4,}$/.test(value)));

  const saved = await AdmissionApplication.find({ applicantNumber: { $in: applicantNumbers } }).sort({ email: 1 });
  assert.equal(saved.length, 2);
  for (const application of saved) {
    const account = await User.findById(application.account);
    assert.equal(account.role, 'applicant');
    assert.equal(String(account.admissionApplication), String(application._id));
    assert.equal(String(application.account), String(account._id));
  }

  for (const [index, response] of submitted.entries()) {
    const dashboardResponse = await fetch(`${baseUrl}/admissions/applicant/me`, { headers: { Authorization: `Bearer ${response.token}` } });
    assert.equal(dashboardResponse.status, 200);
    const dashboard = await dashboardResponse.json();
    assert.equal(dashboard.application.applicantNumber, applicantNumbers[index]);
    assert.equal(Object.hasOwn(dashboard.application, 'account'), false);
    const forbiddenAdminList = await fetch(`${baseUrl}/admissions/applications`, { headers: { Authorization: `Bearer ${response.token}` } });
    assert.equal(forbiddenAdminList.status, 403);
  }

  const adminList = await fetch(`${baseUrl}/admissions/applications`, { headers: { Authorization: `Bearer ${administratorToken}` } });
  assert.equal(adminList.status, 200);
  assert.equal((await adminList.json()).length, 2);
  const chosen = saved[0];
  const updateResponse = await fetch(`${baseUrl}/admissions/applications/${chosen._id}`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${administratorToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Exam Scheduled', examDate: '2098-01-15', examTime: '9:00 AM', examVenue: 'School Hall', examInstructions: 'Bring the printed slip.' })
  });
  assert.equal(updateResponse.status, 200);
  const scheduledDashboard = await fetch(`${baseUrl}/admissions/applicant/me`, { headers: { Authorization: `Bearer ${submitted.find(result => result.applicant.applicantNumber === chosen.applicantNumber).token}` } });
  const scheduled = await scheduledDashboard.json();
  assert.equal(scheduled.application.status, 'Exam Scheduled');
  assert.equal(scheduled.application.examVenue, 'School Hall');
});

test('only qualified applicants can be passed and become one permanent student record', { skip: skipReason }, async () => {
  const base = { middleName: '', gender: 'Female', guardianName: 'Admission Guardian', guardianPhone: '+2348022222999', guardianEmail: '', stateOfOrigin: 'Lagos', lga: 'Ikeja', homeAddress: 'Test admission address', classAppliedFor: 'JSS 1', password: 'StrongPass!2026Admission' };
  const submit = async values => {
    const response = await fetch(`${baseUrl}/admissions/applications`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...base, ...values }) });
    assert.equal(response.status, 201); return response.json();
  };
  const qualified = await submit({ firstName: 'Qualified', lastName: 'Applicant', email: 'qualified-admission@test.invalid', phone: '+2348015555001', dateOfBirth: '2012-03-12' });
  const unqualified = await submit({ firstName: 'Unqualified', lastName: 'Applicant', email: 'unqualified-admission@test.invalid', phone: '+2348015555002', dateOfBirth: '2012-04-13' });
  const criterionResponse = await fetch(`${baseUrl}/admissions/criteria`, { method: 'PUT', headers: { Authorization: `Bearer ${administratorToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ admissionSession: '2098/2099', classAppliedFor: 'JSS 1', cutOffMark: 50, maximumScore: 100, requirements: ['Verified application'] }) });
  assert.equal(criterionResponse.status, 200);
  const applications = await AdmissionApplication.find({ email: { $in: ['qualified-admission@test.invalid', 'unqualified-admission@test.invalid'] } });
  const byEmail = new Map(applications.map(item => [item.email, item]));
  for (const [email, score] of [['qualified-admission@test.invalid', 75], ['unqualified-admission@test.invalid', 42]]) {
    const update = await fetch(`${baseUrl}/admissions/applications/${byEmail.get(email)._id}`, { method: 'PATCH', headers: { Authorization: `Bearer ${administratorToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ examScore: score, status: 'Exam Completed' }) });
    assert.equal(update.status, 200);
  }
  const evaluationResponse = await fetch(`${baseUrl}/admissions/evaluations?admissionSession=2098%2F2099&classAppliedFor=JSS%201`, { headers: { Authorization: `Bearer ${administratorToken}` } });
  const evaluations = (await evaluationResponse.json()).evaluations;
  assert.equal(evaluations.find(item => item.email === 'qualified-admission@test.invalid').qualificationStatus, 'Qualified');
  assert.equal(evaluations.find(item => item.email === 'unqualified-admission@test.invalid').qualificationStatus, 'Not Qualified');
  const forbidden = await fetch(`${baseUrl}/admissions/applications/${byEmail.get('qualified-admission@test.invalid')._id}/approve`, { method: 'POST', headers: { Authorization: `Bearer ${qualified.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'true' }) });
  assert.equal(forbidden.status, 403);
  const blocked = await fetch(`${baseUrl}/admissions/applications/${byEmail.get('unqualified-admission@test.invalid')._id}/approve`, { method: 'POST', headers: { Authorization: `Bearer ${administratorToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'true' }) });
  assert.equal(blocked.status, 409);
  const approved = await fetch(`${baseUrl}/admissions/applications/${byEmail.get('qualified-admission@test.invalid')._id}/approve`, { method: 'POST', headers: { Authorization: `Bearer ${administratorToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'true' }) });
  assert.equal(approved.status, 200);
  const admission = await approved.json();
  assert.match(admission.student.admissionNumber, /^QMS\/2098\/\d{4,}$/);
  assert.equal(await Student.countDocuments({ applicantApplication: byEmail.get('qualified-admission@test.invalid')._id }), 1);
  const applicantDashboard = await fetch(`${baseUrl}/admissions/applicant/me`, { headers: { Authorization: `Bearer ${qualified.token}` } });
  const dashboard = await applicantDashboard.json();
  assert.equal(dashboard.application.status, 'Admitted');
  assert.equal(dashboard.application.studentRegistrationNumber, admission.student.admissionNumber);
  const repeatedApproval = await fetch(`${baseUrl}/admissions/applications/${byEmail.get('qualified-admission@test.invalid')._id}/approve`, { method: 'POST', headers: { Authorization: `Bearer ${administratorToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'true' }) });
  assert.equal(repeatedApproval.status, 200);
  assert.equal(await Student.countDocuments({ applicantApplication: byEmail.get('qualified-admission@test.invalid')._id }), 1);
  assert.ok(unqualified.token);
});
