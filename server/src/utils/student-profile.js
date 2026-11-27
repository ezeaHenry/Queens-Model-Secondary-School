import { Student, User } from '../models/index.js';
import { academicLevelForClass, normalizeSecondaryClass } from './student-class.js';

// Repair one-sided legacy links using the existing student account relationship; never match by name or email.
export async function resolveStudentProfile(user) {
  if (!user || user.role !== 'student') return null;

  const [accountLink, profileLink] = await Promise.all([
    Student.findOne({ account: user._id }),
    user.studentProfile ? Student.findById(user.studentProfile) : Promise.resolve(null)
  ]);
  if (accountLink && profileLink && String(accountLink._id) !== String(profileLink._id)) {
    return null;
  }

  const profile = accountLink || profileLink;
  if (!profile || (profile.account && String(profile.account) !== String(user._id))) return null;
  const normalizedClass = normalizeSecondaryClass(profile.className);
  const derivedLevel = academicLevelForClass(normalizedClass);
  if (normalizedClass && (profile.className !== normalizedClass || profile.academicLevel !== derivedLevel)) {
    await Student.updateOne({ _id: profile._id }, { $set: { className: normalizedClass, academicLevel: derivedLevel } });
    profile.className = normalizedClass;
    profile.academicLevel = derivedLevel;
  }
  if (!accountLink && !profile.account) {
    await Student.updateOne({ _id: profile._id, $or: [{ account: null }, { account: { $exists: false } }] }, { $set: { account: user._id } });
    profile.account = user._id;
  }
  if (!user.studentProfile || String(user.studentProfile) !== String(profile._id)) {
    await User.updateOne({ _id: user._id, role: 'student' }, { $set: { studentProfile: profile._id } });
    user.studentProfile = profile._id;
  }
  return profile;
}
