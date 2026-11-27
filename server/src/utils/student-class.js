export const SECONDARY_CLASSES = ['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'];

export function normalizeSecondaryClass(value) {
  const normalized = String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const match = normalized.match(/^(?:JSS|JUNIORSECONDARY(?:SCHOOL)?)([1-3])$/) || normalized.match(/^(?:SS|SENIORSECONDARY(?:SCHOOL)?)([1-3])$/);
  if (!match) return null;
  const prefix = /^(?:JSS|JUNIOR)/.test(normalized) ? 'JSS' : 'SS';
  return `${prefix} ${match[1]}`;
}

export function academicLevelForClass(value) {
  const className = normalizeSecondaryClass(value);
  if (!className) return null;
  return className.startsWith('JSS') ? 'junior' : 'senior';
}
