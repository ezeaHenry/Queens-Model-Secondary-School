import assert from 'node:assert/strict';
import { test } from 'node:test';
import { academicLevelForClass, normalizeSecondaryClass } from '../src/utils/student-class.js';

test('JSS 1 and JSS 3 normalize to junior secondary classes', () => {
  assert.equal(normalizeSecondaryClass('JSS 1'), 'JSS 1');
  assert.equal(normalizeSecondaryClass('jss3'), 'JSS 3');
  assert.equal(academicLevelForClass('JSS 1'), 'junior');
  assert.equal(academicLevelForClass('Junior Secondary 3'), 'junior');
});

test('SS 1 and SS 3 normalize to senior secondary classes', () => {
  assert.equal(normalizeSecondaryClass('SS 1'), 'SS 1');
  assert.equal(normalizeSecondaryClass('ss3'), 'SS 3');
  assert.equal(academicLevelForClass('SS 1'), 'senior');
  assert.equal(academicLevelForClass('Senior Secondary School 3'), 'senior');
});

test('missing and non-secondary classes are not misclassified', () => {
  assert.equal(normalizeSecondaryClass(''), null);
  assert.equal(normalizeSecondaryClass('Primary 4'), null);
  assert.equal(academicLevelForClass('Primary 4'), null);
});
