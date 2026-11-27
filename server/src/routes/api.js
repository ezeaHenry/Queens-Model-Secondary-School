import { Router } from 'express';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { body, param, validationResult } from 'express-validator';
import { AccountRequest, Activity, Announcement, Attendance, Enquiry, Fee, Payment, Result, SchoolClass, Student, Subject, SubjectRegistration, Subscriber, User } from '../models/index.js';
import { authenticate, allowRoles, isAdminRole, ADMIN_ROLES } from '../middleware/auth.js';
import subjectRegistration from './subject-registration.js';
import admissions from './admissions.js';
import { academicLevelForClass, normalizeSecondaryClass, SECONDARY_CLASSES } from '../utils/student-class.js';
import { resolveStudentProfile } from '../utils/student-profile.js';
import { generateAdmissionNumber } from '../utils/admission-number.js';

const router = Router();
router.use('/subject-registration', subjectRegistration);
router.use('/admissions', admissions);
const validate = (req, res, next) => { const errors = validationResult(req); if (!errors.isEmpty()) return res.status(422).json({ message: 'Please check the submitted information.', errors: errors.array() }); next(); };
const logActivity = (actor, action, entity, entityId, metadata = {}) => Activity.create({ actor, action, entity, entityId: String(entityId ?? ''), metadata });
router.get('/health', (_req, res) => res.json({ status: 'ok', service: 'Queens Model School API' }));
router.post('/enquiries', [body('type').isIn(['admissions', 'contact']), body('name').trim().notEmpty().isLength({ max: 160 }), body('email').isEmail().normalizeEmail(), body('message').trim().notEmpty().isLength({ max: 3000 }), body('phone').optional().trim().isLength({ max: 40 }), body('yearGroup').optional().trim().isLength({ max: 80 }), body('topic').optional().trim().isLength({ max: 120 }), validate], async (req, res, next) => { try { const enquiry = await Enquiry.create(req.body); res.status(201).json({ message: 'Your enquiry has been received.', id: enquiry.id }); } catch (e) { next(e); } });
router.post('/account-requests', [body('name').trim().notEmpty().isLength({ max: 160 }), body('email').isEmail().normalizeEmail(), body('phone').trim().notEmpty().isLength({ max: 40 }), body('password').isStrongPassword({ minLength: 12, minLowercase: 1, minUppercase: 1, minNumbers: 1, minSymbols: 1 }), body('requestedRole').isIn(['student', 'parent']), body('admissionNumber').custom((value, { req }) => req.body.requestedRole !== 'student' || (typeof value === 'string' && value.trim().length > 0)).withMessage('Student admission number is required.'), body('admissionNumber').optional({ values: 'falsy' }).trim().isLength({ max: 40 }), body('studentAdmissionNumbers').custom((value, { req }) => req.body.requestedRole !== 'parent' || (Array.isArray(value) && value.length > 0 && value.length <= 10)).withMessage('Enter at least one linked student admission number.'), body('studentAdmissionNumbers.*').optional().trim().isLength({ min: 1, max: 40 }), body('message').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }), validate], async (req, res, next) => {
 try {
  const email = req.body.email.toLowerCase();
  if (await User.exists({ email })) return res.status(409).json({ message: 'An account already exists for this email. Please sign in or contact the school office.' });
  if (await AccountRequest.exists({ email, status: { $in: ['new', 'reviewed'] } })) return res.status(409).json({ message: 'An access request for this email is already awaiting review.' });
  const admissionNumber = req.body.requestedRole === 'student' ? req.body.admissionNumber.trim() : undefined;
  if (admissionNumber) {
   const student = await Student.findOne({ admissionNumber }).select('_id account');
   if (student) {
    const linkedUser = student.account
     ? await User.exists({ _id: student.account, role: 'student' })
     : await User.exists({ role: 'student', studentProfile: student._id });
    if (linkedUser) return res.status(409).json({ message: 'This student already has portal access. Sign in with the admission number and password chosen for the approved account, or contact the school office.' });
   }
   if (await AccountRequest.exists({ admissionNumber, requestedRole: 'student', status: { $in: ['new', 'reviewed', 'approved'] } })) {
    return res.status(409).json({ message: 'An access request for this student is already pending or has been approved. Use the existing request or sign in with the approved account.' });
   }
  }
  const studentAdmissionNumbers = [...new Set((req.body.studentAdmissionNumbers || []).map(value => String(value).trim()).filter(Boolean))];
  if (req.body.requestedRole === 'parent' && studentAdmissionNumbers.length !== req.body.studentAdmissionNumbers.length) return res.status(422).json({ message: 'Duplicate or empty student admission numbers are not allowed.' });
  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const request = await AccountRequest.create({ name: req.body.name, email, phone: req.body.phone, requestedRole: req.body.requestedRole, admissionNumber: req.body.admissionNumber, studentAdmissionNumbers, passwordHash, message: req.body.message });
  res.status(201).json({ message: 'Your request was sent. The school will verify your details before activating your account.', id: request.id });
 } catch (e) { next(e); }
});
router.post('/newsletter', [body('email').isEmail().normalizeEmail(), validate], async (req, res, next) => { try { await Subscriber.findOneAndUpdate({ email: req.body.email }, { email: req.body.email, active: true }, { upsert: true, new: true, runValidators: true }); res.status(201).json({ message: 'Subscription saved.' }); } catch (e) { next(e); } });
const issueToken = user => jwt.sign({ sub: user.id, ver: user.tokenVersion ?? 0 }, process.env.JWT_SECRET, { expiresIn: '8h' });
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
router.post('/auth/login', [body('email').trim().notEmpty().isLength({ max: 254 }).if((_value, { req }) => !['student', 'applicant'].includes(req.body.role)).isEmail(), body('password').isLength({ min: 8 }), body('role').isIn(['super_admin', 'administrator', 'teacher', 'student', 'parent', 'applicant']), validate], async (req, res, next) => {
 try {
  const identifier = req.body.email.trim();
  let user;
  if (req.body.role === 'student' && !identifier.includes('@')) {
    const admissionNumber = identifier.replace(/\s+/g, '');
    const student = await Student.findOne({ admissionNumber: { $regex: `^${escapeRegex(admissionNumber)}$`, $options: 'i' }, active: true }).select('_id account');
   if (student) {
    const linkedAccounts = [{ studentProfile: student._id }];
    if (student.account) linkedAccounts.push({ _id: student.account });
    user = await User.findOne({ role: 'student', active: true, $or: linkedAccounts }).select('+passwordHash');
   }
  } else {
   user = await User.findOne({ email: identifier.toLowerCase(), role: req.body.role, active: true }).select('+passwordHash');
  }
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) return res.status(401).json({ message: 'The account details could not be verified.' });
  res.json({ token: issueToken(user), user: { id: user.id, name: user.name, email: user.email, role: user.role } });
 } catch (error) { next(error); }
});
router.post('/auth/admin-login', [body('email').isEmail().normalizeEmail(), body('password').isLength({ min: 8 }), validate], async (req, res, next) => {
 try { const user = await User.findOne({ email: req.body.email, role: { $in: ADMIN_ROLES }, active: true }).select('+passwordHash'); if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) return res.status(401).json({ message: 'Administrator email or password is incorrect.' }); res.json({ token: issueToken(user), user: { id: user.id, name: user.name, email: user.email, role: user.role } }); } catch (error) { next(error); }
});
router.post('/auth/signup', (_req, res) => res.status(410).json({ message: 'Portal signup is disabled. Submit a verified portal access request instead.' }));
router.get('/auth/me', authenticate, (req, res) => res.json({ user: { id: req.user.id, name: req.user.name, email: req.user.email, role: req.user.role } }));
router.post('/auth/logout', authenticate, async (req, res, next) => { try { await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } }); res.status(204).end(); } catch (error) { next(error); } });
router.get('/super-admin/accounts', authenticate, allowRoles('super_admin'), async (_req, res, next) => { try { res.json(await User.find({ role: { $in: ADMIN_ROLES } }).select('name email role active createdAt').sort({ role: 1, name: 1 })); } catch (error) { next(error); } });
router.patch('/super-admin/accounts/:id/role', authenticate, allowRoles('super_admin'), [param('id').isMongoId(), body('role').isIn(['administrator', 'teacher', 'student', 'parent']), validate], async (req, res, next) => {
 try {
  const account = await User.findOne({ _id: req.params.id, role: { $ne: 'super_admin' } });
  if (!account) return res.status(404).json({ message: 'Managed account not found.' });
  account.role = req.body.role;
  account.tokenVersion = (account.tokenVersion || 0) + 1;
  await account.save();
  await logActivity(req.user._id, 'user.role-updated', 'User', account._id, { role: account.role });
  res.json({ id: account.id, name: account.name, email: account.email, role: account.role, active: account.active });
 } catch (error) { next(error); }
});
router.patch('/users/:id/status', authenticate, allowRoles('administrator'), [param('id').isMongoId(), body('active').isBoolean(), validate], async (req, res, next) => {
 try {
  const account = await User.findOne({ _id: req.params.id, role: { $nin: ADMIN_ROLES } });
  if (!account) return res.status(404).json({ message: 'Managed account not found.' });
  account.active = req.body.active;
  account.tokenVersion = (account.tokenVersion || 0) + 1;
  await account.save();
  await logActivity(req.user._id, req.body.active ? 'user.activated' : 'user.deactivated', 'User', account._id, { role: account.role });
  res.json({ id: account.id, name: account.name, email: account.email, role: account.role, active: account.active });
 } catch (error) { next(error); }
});
router.post('/users', authenticate, allowRoles('administrator'), [body('name').trim().notEmpty().isLength({ max: 160 }), body('email').isEmail().normalizeEmail(), body('password').isLength({ min: 12 }), body('role').isIn(['teacher', 'student', 'parent']), body('studentProfile').optional().isMongoId(), body('linkedStudents').optional().isArray(), validate], async (req, res, next) => { try { const { name, email, password, role, studentProfile, linkedStudents } = req.body; if (role === 'student' && !studentProfile) return res.status(422).json({ message: 'A student account must be linked to a student profile.' }); if (role === 'parent' && (!linkedStudents || linkedStudents.length === 0)) return res.status(422).json({ message: 'A parent account must be linked to at least one student.' }); if (role === 'student' && !(await Student.exists({ _id: studentProfile }))) return res.status(404).json({ message: 'Student profile not found.' }); if (role === 'student' && await User.exists({ role: 'student', studentProfile })) return res.status(409).json({ message: 'This student already has a portal account.' }); if (role === 'parent' && await Student.countDocuments({ _id: { $in: linkedStudents } }) !== new Set(linkedStudents.map(String)).size) return res.status(404).json({ message: 'One or more linked student profiles were not found.' }); const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12), role, studentProfile: role === 'student' ? studentProfile : undefined, linkedStudents: role === 'parent' ? linkedStudents : [] }); if (role === 'student') await Student.findByIdAndUpdate(studentProfile, { account: user._id }); await logActivity(req.user._id, 'user.created', 'User', user._id, { role }); res.status(201).json({ id: user.id, name: user.name, email: user.email, role: user.role }); } catch (e) { next(e); } });
router.get('/users', authenticate, allowRoles('administrator'), async (req, res, next) => { try { const role = ['teacher', 'student', 'parent'].includes(req.query.role) ? req.query.role : null; if (!role) return res.status(422).json({ message: 'Choose a valid user role.' }); const filter = { role, active: true }; if (role === 'student' && req.query.unlinked === 'true') { const assignedAccounts = await Student.distinct('account', { account: { $exists: true } }); filter.$and = [{ $or: [{ studentProfile: { $exists: false } }, { studentProfile: null }] }, { _id: { $nin: assignedAccounts } }]; } res.json(await User.find(filter).select('name email role studentProfile').sort({ name: 1 }).limit(500)); } catch (e) { next(e); } });
router.get('/dashboard/summary', authenticate, async (req, res, next) => {
 try {
  const role = req.user.role;
  if (isAdminRole(role)) {
   const [students, teachers, classNames, subjects, registrations, paymentTotals, feeTotals, recentStudents, activities] = await Promise.all([
    Student.countDocuments({ active: true }),
    User.countDocuments({ role: 'teacher', active: true }),
    Student.distinct('className', { active: true }),
    Subject.countDocuments(),
    SubjectRegistration.countDocuments(),
    Payment.aggregate([{ $match: { status: 'success' } }, { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: '$amount' } } }]),
    Fee.aggregate([{ $group: { _id: null, due: { $sum: '$amountDue' }, paid: { $sum: '$amountPaid' } } }]),
    Student.find().sort({ createdAt: -1 }).limit(5).select('firstName lastName admissionNumber className createdAt'),
    Activity.find().sort({ createdAt: -1 }).limit(8).populate('actor', 'name')
   ]);
   return res.json({ role, students, teachers, classes: classNames.length, subjects, registrations, payments: paymentTotals[0] ?? { count: 0, amount: 0 }, fees: feeTotals[0] ?? { due: 0, paid: 0 }, recentStudents, activities });
  }
 const owned = role === 'student' && req.user.studentProfile ? req.user.studentProfile : null;
 const studentIds = role === 'parent' ? req.user.linkedStudents : owned ? [owned] : [];
 const [subjects, results, fees, announcements, studentProfiles] = await Promise.all([Subject.find(role === 'teacher' ? { teachers: req.user._id } : studentIds.length ? { className: { $in: (await Student.find({ _id: { $in: studentIds } }).distinct('className')) } } : {}).limit(30), role === 'teacher' ? Promise.resolve([]) : Result.find({ student: { $in: studentIds }, published: true }).populate('subject', 'name code').sort({ session: -1, term: 1 }), role === 'teacher' ? Promise.resolve([]) : Fee.find({ student: { $in: studentIds } }).sort({ createdAt: -1 }), Announcement.find({ audience: role, publishedAt: { $lte: new Date() } }).sort({ publishedAt: -1 }).limit(6), role === 'teacher' ? Promise.resolve([]) : Student.find({ _id: { $in: studentIds }, active: true }).select('admissionNumber firstName lastName className dateOfBirth guardianName guardianEmail guardianPhone')]);
 return res.json({ role, subjects, results, fees, announcements, studentProfiles }); } catch (error) { next(error); }
});
router.get('/students', authenticate, allowRoles('administrator', 'teacher'), async (req, res, next) => {
 try {
  if (req.query.level && !['junior', 'senior'].includes(req.query.level)) return res.status(422).json({ message: 'Choose a valid academic level.' });
  if (req.query.className && !normalizeSecondaryClass(req.query.className)) return res.status(422).json({ message: 'Choose a valid JSS or SS class.' });
  const admin = isAdminRole(req.user.role);
  const baseFilter = admin ? {} : { className: { $in: await Subject.find({ teachers: req.user._id }).distinct('className') } };
  const query = Student.find(baseFilter).sort({ lastName: 1 }).limit(1000);
  if (admin) query.populate('account', 'name email role active');
  const students = await query;
  const linkedAccounts = admin ? await User.find({ role: 'student', studentProfile: { $in: students.map(student => student._id) } }).select('name email role active studentProfile').lean() : [];
  const accountByProfile = new Map(linkedAccounts.map(account => [String(account.studentProfile), account]));
  const records = students.map(student => {
   const data = student.toObject();
   const normalizedClass = normalizeSecondaryClass(data.className);
    if (normalizedClass) data.className = normalizedClass;
    data.academicLevel = academicLevelForClass(normalizedClass);
   data.portalAccount = data.account || accountByProfile.get(String(data._id)) || null;
   return data;
  }).filter(student => {
  if (!admin) return true;
  if (req.query.unassigned === 'true' && SECONDARY_CLASSES.includes(student.className)) return false;
   if (req.query.level && student.academicLevel !== req.query.level) return false;
   if (req.query.className && student.className !== normalizeSecondaryClass(req.query.className)) return false;
   return true;
  });
  res.json(records);
 } catch (e) { next(e); }
});
router.post('/students', authenticate, allowRoles('administrator'), [body('firstName').trim().notEmpty().isLength({ max: 80 }), body('lastName').trim().notEmpty().isLength({ max: 80 }), body('className').trim().notEmpty().isLength({ max: 80 }), body('academicSession').trim().notEmpty().isLength({ max: 20 }), body('dateOfBirth').optional({ values: 'falsy' }).isISO8601(), body('gender').optional().isIn(['female', 'male', 'other', 'unspecified']), body('guardianName').optional({ values: 'falsy' }).trim().isLength({ max: 160 }), body('guardianEmail').optional({ values: 'falsy' }).isEmail().normalizeEmail(), body('guardianPhone').optional({ values: 'falsy' }).trim().isLength({ max: 40 }), body('previousSchool').optional({ values: 'falsy' }).trim().isLength({ max: 160 }), body('admissionDate').optional({ values: 'falsy' }).isISO8601(), validate], async (req, res, next) => {
 try {
  const normalizedClass = normalizeSecondaryClass(req.body.className);
  if (/^(JSS|SS)/i.test(req.body.className) && !normalizedClass) return res.status(422).json({ message: 'Choose a valid JSS 1–3 or SS 1–3 class.' });
  const academicLevel = academicLevelForClass(normalizedClass);
  if (req.body.academicLevel && req.body.academicLevel !== academicLevel) return res.status(422).json({ message: 'Academic level must match the assigned class.' });
  const student = await Student.create({
   admissionNumber: await generateAdmissionNumber(req.body.academicSession), firstName: req.body.firstName, lastName: req.body.lastName,
   className: normalizedClass || req.body.className, academicLevel: academicLevel || undefined, academicSession: req.body.academicSession,
   dateOfBirth: req.body.dateOfBirth, gender: req.body.gender, guardianName: req.body.guardianName, guardianEmail: req.body.guardianEmail,
   guardianPhone: req.body.guardianPhone, previousSchool: req.body.previousSchool, admissionDate: req.body.admissionDate || new Date()
  });
  await logActivity(req.user._id, 'student.created', 'Student', student._id, { admissionNumber: student.admissionNumber });
  res.status(201).json(student);
 } catch (e) { next(e); }
});
router.patch('/students/:id', authenticate, allowRoles('administrator'), [param('id').isMongoId(), body('firstName').optional().trim().notEmpty().isLength({ max: 80 }), body('lastName').optional().trim().notEmpty().isLength({ max: 80 }), body('className').optional().trim().notEmpty().isLength({ max: 80 }), body('academicLevel').optional().isIn(['junior', 'senior']), body('academicSession').optional({ values: 'falsy' }).trim().isLength({ max: 20 }), body('dateOfBirth').optional({ values: 'falsy' }).isISO8601(), body('gender').optional().isIn(['female', 'male', 'other', 'unspecified']), body('guardianName').optional({ values: 'falsy' }).trim().isLength({ max: 160 }), body('guardianEmail').optional({ values: 'falsy' }).isEmail().normalizeEmail(), body('guardianPhone').optional({ values: 'falsy' }).trim().isLength({ max: 40 }), body('previousSchool').optional({ values: 'falsy' }).trim().isLength({ max: 160 }), body('admissionDate').optional({ values: 'falsy' }).isISO8601(), validate], async (req, res, next) => {
 try {
  const allowed = ['firstName', 'lastName', 'className', 'academicLevel', 'academicSession', 'dateOfBirth', 'gender', 'guardianName', 'guardianEmail', 'guardianPhone', 'previousSchool', 'admissionDate'];
  const updates = Object.fromEntries(allowed.filter(key => Object.hasOwn(req.body, key)).map(key => [key, req.body[key] || undefined]));
  if (!Object.keys(updates).length) return res.status(422).json({ message: 'Provide at least one student field to update.' });
  const student = await Student.findById(req.params.id);
  if (!student) return res.status(404).json({ message: 'Student not found.' });
  const resolvedClass = normalizeSecondaryClass(updates.className ?? student.className);
  const resolvedLevel = academicLevelForClass(resolvedClass);
  if (Object.hasOwn(updates, 'className') && /^(JSS|SS)/i.test(updates.className) && !resolvedClass) return res.status(422).json({ message: 'Choose a valid JSS 1–3 or SS 1–3 class.' });
  if (Object.hasOwn(req.body, 'academicLevel') && req.body.academicLevel !== resolvedLevel) return res.status(422).json({ message: 'Academic level must match the assigned JSS or SS class.' });
  if (Object.hasOwn(updates, 'className')) updates.className = resolvedClass || updates.className;
  if (resolvedLevel) updates.academicLevel = resolvedLevel;
  else if (Object.hasOwn(updates, 'className')) updates.academicLevel = undefined;
  Object.assign(student, updates);
  await student.save();
  if (student.account) await User.updateOne({ _id: student.account, role: 'student' }, { $set: { studentProfile: student._id } });
  await logActivity(req.user._id, 'student.updated', 'Student', student._id, { fields: Object.keys(updates) });
  res.json(student);
 } catch (e) { next(e); }
});
router.patch('/students/:id/class', authenticate, allowRoles('administrator'), [param('id').isMongoId(), body('className').isIn(SECONDARY_CLASSES), validate], async (req, res, next) => {
 try {
  const student = await Student.findById(req.params.id);
  if (!student) return res.status(404).json({ message: 'Student profile not found.' });
  const className = normalizeSecondaryClass(req.body.className);
  student.className = className;
  student.academicLevel = academicLevelForClass(className);
  await student.save();
  if (student.account) await User.updateOne({ _id: student.account, role: 'student' }, { $set: { studentProfile: student._id } });
  else {
   const linkedUser = await User.findOne({ role: 'student', studentProfile: student._id });
   if (linkedUser) { student.account = linkedUser._id; await student.save(); }
  }
  await logActivity(req.user._id, 'student.class-assigned', 'Student', student._id, { className, academicLevel: student.academicLevel });
  res.json(student);
 } catch (e) { next(e); }
});
router.post('/students/:id/promote', authenticate, allowRoles('administrator'), [param('id').isMongoId(), validate], async (req, res, next) => {
 try {
  const student = await Student.findById(req.params.id);
  if (!student) return res.status(404).json({ message: 'Student profile not found.' });
  const currentClass = normalizeSecondaryClass(student.className);
  const currentIndex = SECONDARY_CLASSES.indexOf(currentClass);
  if (currentIndex < 0) return res.status(422).json({ message: 'Assign this student to a valid JSS or SS class before promoting.' });
  if (currentIndex === SECONDARY_CLASSES.length - 1) return res.status(409).json({ message: 'SS 3 is the final secondary class and has no next class to promote to.' });
  student.className = SECONDARY_CLASSES[currentIndex + 1];
  student.academicLevel = academicLevelForClass(student.className);
  await student.save();
  if (student.account) await User.updateOne({ _id: student.account, role: 'student' }, { $set: { studentProfile: student._id } });
  await logActivity(req.user._id, 'student.promoted', 'Student', student._id, { fromClass: currentClass, toClass: student.className, academicLevel: student.academicLevel });
  res.json(student);
 } catch (e) { next(e); }
});
router.patch('/students/:id/account', authenticate, allowRoles('administrator'), [param('id').isMongoId(), body('accountId').isMongoId(), validate], async (req, res, next) => {
 try {
  const [student, account] = await Promise.all([Student.findById(req.params.id), User.findOne({ _id: req.body.accountId, role: 'student', active: true })]);
  if (!student) return res.status(404).json({ message: 'Student profile not found.' });
  if (!account) return res.status(404).json({ message: 'Active student portal account not found.' });
  if (student.account && String(student.account) !== String(account._id)) return res.status(409).json({ message: 'This profile is already linked to another portal account.' });
  if (await Student.exists({ _id: { $ne: student._id }, account: account._id })) return res.status(409).json({ message: 'This portal account is already linked to another student profile.' });
  if (account.studentProfile && String(account.studentProfile) !== String(student._id)) return res.status(409).json({ message: 'This portal account already points to another student profile.' });
  student.account = account._id;
  account.studentProfile = student._id;
  await Promise.all([student.save(), account.save()]);
  await logActivity(req.user._id, 'student.account-linked', 'Student', student._id, { accountId: String(account._id) });
  res.json({ student, account: { id: account.id, name: account.name, email: account.email } });
 } catch (e) { next(e); }
});
router.patch('/students/:id/status', authenticate, allowRoles('administrator'), [param('id').isMongoId(), body('active').isBoolean(), validate], async (req, res, next) => { try { const student = await Student.findByIdAndUpdate(req.params.id, { $set: { active: req.body.active } }, { new: true, runValidators: true }); if (!student) return res.status(404).json({ message: 'Student not found.' }); if (student.account) await User.updateOne({ _id: student.account, role: 'student' }, { $set: { active: req.body.active } }); await logActivity(req.user._id, req.body.active ? 'student.activated' : 'student.deactivated', 'Student', student._id); res.json(student); } catch (e) { next(e); } });
router.get('/enquiries', authenticate, allowRoles('administrator'), async (req, res, next) => { try { const filter = ['admissions', 'contact'].includes(req.query.type) ? { type: req.query.type } : {}; res.json(await Enquiry.find(filter).populate('reviewedBy', 'name').populate('student', 'firstName lastName admissionNumber className academicSession').sort({ createdAt: -1 }).limit(200)); } catch (e) { next(e); } });
router.delete('/enquiries/:id', authenticate, allowRoles('administrator'), [param('id').isMongoId(), validate], async (req, res, next) => {
 try {
  const enquiry = await Enquiry.findById(req.params.id);
  if (!enquiry) return res.status(404).json({ message: 'Enquiry not found.' });
  const linkedStudent = enquiry.student
   ? await Student.exists({ $or: [{ _id: enquiry.student }, { admissionEnquiry: enquiry._id }] })
   : await Student.exists({ admissionEnquiry: enquiry._id });
  if (linkedStudent) return res.status(409).json({ message: 'This enquiry is linked to an admitted student and cannot be deleted.' });
  await Enquiry.deleteOne({ _id: enquiry._id });
  await logActivity(req.user._id, 'enquiry.deleted', 'Enquiry', enquiry._id, { type: enquiry.type, name: enquiry.name });
  res.json({ message: 'Enquiry deleted.' });
 } catch (e) { next(e); }
});
router.patch('/enquiries/:id/status', authenticate, allowRoles('administrator'), [param('id').isMongoId(), body('status').isIn(['in-progress', 'approved', 'declined', 'closed']), body('reviewNotes').optional().trim().isLength({ max: 1000 }), validate], async (req, res, next) => { try { const enquiry = await Enquiry.findOne({ _id: req.params.id, type: 'admissions' }); if (!enquiry) return res.status(404).json({ message: 'Admissions enquiry not found.' }); enquiry.status = req.body.status; enquiry.reviewNotes = req.body.reviewNotes ?? enquiry.reviewNotes; enquiry.reviewedBy = req.user._id; enquiry.reviewedAt = new Date(); await enquiry.save(); await logActivity(req.user._id, `admissions.${req.body.status}`, 'Enquiry', enquiry._id, { yearGroup: enquiry.yearGroup }); res.json(await enquiry.populate('reviewedBy', 'name')); } catch (e) { next(e); } });
router.post('/enquiries/:id/admit', authenticate, allowRoles('administrator'), [param('id').isMongoId(), body('className').trim().notEmpty().isLength({ max: 80 }), body('academicSession').trim().notEmpty().isLength({ max: 20 }), validate], async (req, res, next) => {
 try {
  const enquiry = await Enquiry.findOne({ _id: req.params.id, type: 'admissions' });
  if (!enquiry) return res.status(404).json({ message: 'Admissions enquiry not found.' });
  const existing = enquiry.student ? await Student.findById(enquiry.student) : await Student.findOne({ admissionEnquiry: enquiry._id });
    if (existing) {
     if (!enquiry.student) { enquiry.student = existing._id; await enquiry.save(); }
     return res.status(200).json({ message: 'A student profile already exists for this admissions enquiry.', student: existing });
    }
  if (enquiry.status !== 'approved') return res.status(409).json({ message: 'Approve the admissions enquiry before creating its student profile.' });
  const [firstName, ...lastParts] = enquiry.name.trim().split(/\s+/);
  const className = normalizeSecondaryClass(req.body.className) || req.body.className.trim();
  if (/^(JSS|SS)/i.test(req.body.className) && !normalizeSecondaryClass(req.body.className)) return res.status(422).json({ message: 'Choose a valid JSS 1–3 or SS 1–3 class.' });
  const student = await Student.create({
   admissionNumber: await generateAdmissionNumber(req.body.academicSession), firstName, lastName: lastParts.join(' ') || firstName,
   className, academicLevel: academicLevelForClass(className) || undefined, academicSession: req.body.academicSession,
    guardianName: enquiry.name, guardianEmail: enquiry.email, guardianPhone: enquiry.phone, admissionEnquiry: enquiry._id, admissionDate: new Date()
  });
  enquiry.student = student._id;
  enquiry.reviewedBy = req.user._id;
  enquiry.reviewedAt = new Date();
  await enquiry.save();
  await logActivity(req.user._id, 'admissions.student-admitted', 'Student', student._id, { enquiryId: String(enquiry._id), admissionNumber: student.admissionNumber });
  res.status(201).json({ message: 'Student admitted. Admission number generated by Admissions Management.', student });
 } catch (e) { next(e); }
});
router.get('/account-requests', authenticate, allowRoles('administrator'), async (_req, res, next) => {
 try {
  const requests = await AccountRequest.find().select('+passwordHash').sort({ createdAt: -1 }).limit(200);
  res.json(requests.map(request => {
   const data = request.toObject();
   const canProvision = Boolean(data.passwordHash);
   delete data.passwordHash;
   return { ...data, canProvision };
  }));
 } catch (e) { next(e); }
});
router.patch('/account-requests/:id/status', authenticate, allowRoles('administrator'), [param('id').isMongoId(), body('status').isIn(['reviewed', 'approved', 'declined']), validate], async (req, res, next) => {
 try {
  const accessRequest = await AccountRequest.findById(req.params.id).select('+passwordHash');
  if (!accessRequest) return res.status(404).json({ message: 'Access request not found.' });
  if (req.body.status === 'reviewed') {
   if (accessRequest.status !== 'new') return res.status(409).json({ message: 'Only new access requests can be marked for review.' });
   accessRequest.status = 'reviewed';
  } else if (req.body.status === 'declined') {
   if (!['new', 'reviewed'].includes(accessRequest.status)) return res.status(409).json({ message: 'This access request has already been processed.' });
   accessRequest.status = 'declined';
   accessRequest.passwordHash = undefined;
  } else {
   if (!['new', 'reviewed'].includes(accessRequest.status)) return res.status(409).json({ message: 'This access request has already been processed.' });
   if (!accessRequest.passwordHash) return res.status(422).json({ message: 'This older request has no applicant password. Create a verified account from User accounts instead.' });
   if (await User.exists({ email: accessRequest.email })) return res.status(409).json({ message: 'An account already exists for this email. No duplicate account was created.' });

   let studentProfile;
   let linkedStudents = [];
   if (accessRequest.requestedRole === 'student') {
    studentProfile = await Student.findOne({ admissionNumber: accessRequest.admissionNumber, active: true });
    if (!studentProfile) return res.status(404).json({ message: 'No active student profile matches this admission number.' });
    if (studentProfile.account || await User.exists({ role: 'student', studentProfile: studentProfile._id })) return res.status(409).json({ message: 'This student already has a linked portal account.' });
   } else {
    const admissionNumbers = [...new Set(accessRequest.studentAdmissionNumbers || [])];
    if (!admissionNumbers.length) return res.status(422).json({ message: 'Add at least one verified student admission number before approving this parent request.' });
    const students = await Student.find({ admissionNumber: { $in: admissionNumbers }, active: true }).select('_id admissionNumber');
    if (students.length !== admissionNumbers.length) return res.status(404).json({ message: 'One or more active linked student profiles could not be found.' });
    linkedStudents = students.map(student => student._id);
   }

   const user = new User({ name: accessRequest.name, email: accessRequest.email, passwordHash: accessRequest.passwordHash, role: accessRequest.requestedRole, studentProfile: studentProfile?._id, linkedStudents });
   await user.save();
   if (studentProfile) {
    const linked = await Student.updateOne({ _id: studentProfile._id, active: true, $or: [{ account: { $exists: false } }, { account: null }] }, { $set: { account: user._id } });
    if (!linked.modifiedCount) {
     await User.deleteOne({ _id: user._id });
     return res.status(409).json({ message: 'This student profile was linked to another account. No account was created.' });
    }
   }
   accessRequest.status = 'approved';
   accessRequest.passwordHash = undefined;
  }
  await accessRequest.save();
  await logActivity(req.user._id, `account-request.${req.body.status}`, 'AccountRequest', accessRequest._id, { requestedRole: accessRequest.requestedRole });
  const data = accessRequest.toObject();
  delete data.passwordHash;
  res.json({ ...data, canProvision: false });
 } catch (e) { next(e); }
});
router.delete('/account-requests/:id', authenticate, allowRoles('administrator'), [param('id').isMongoId(), validate], async (req, res, next) => {
 try {
  const accessRequest = await AccountRequest.findById(req.params.id);
  if (!accessRequest) return res.status(404).json({ message: 'Access request not found.' });
  await AccountRequest.deleteOne({ _id: accessRequest._id });
  await logActivity(req.user._id, 'account-request.deleted', 'AccountRequest', accessRequest._id, { name: accessRequest.name, email: accessRequest.email, status: accessRequest.status });
  res.json({ message: 'Access request deleted. Any previously approved portal account was not changed.' });
 } catch (e) { next(e); }
});
router.get('/attendance', authenticate, allowRoles('administrator', 'teacher'), async (req, res, next) => { try { const classes = req.user.role === 'teacher' ? await Subject.find({ teachers: req.user._id }).distinct('className') : null; const studentIds = classes ? await Student.find({ className: { $in: classes } }).distinct('_id') : null; const filter = studentIds ? { student: { $in: studentIds } } : {}; res.json(await Attendance.find(filter).populate('student', 'firstName lastName admissionNumber className').populate('recordedBy', 'name').sort({ date: -1 }).limit(500)); } catch (e) { next(e); } });
router.post('/attendance', authenticate, allowRoles('administrator', 'teacher'), [body('student').isMongoId(), body('date').isISO8601(), body('status').isIn(['present', 'absent', 'late', 'excused']), validate], async (req, res, next) => { try { const student = await Student.findById(req.body.student); if (!student) return res.status(404).json({ message: 'Student not found.' }); if (req.user.role === 'teacher' && !(await Subject.exists({ className: student.className, teachers: req.user._id }))) return res.status(403).json({ message: 'You are not assigned to this student’s class.' }); const record = await Attendance.findOneAndUpdate({ student: student._id, date: new Date(req.body.date) }, { ...req.body, recordedBy: req.user._id }, { new: true, upsert: true, runValidators: true }); await logActivity(req.user._id, 'attendance.recorded', 'Attendance', record._id); res.json(record); } catch (e) { next(e); } });
router.get('/subjects', authenticate, async (req, res, next) => { try { let filter = {}; if (req.user.role === 'teacher') filter = { teachers: req.user._id }; else if (req.user.role === 'student' && req.user.studentProfile) { const student = await Student.findById(req.user.studentProfile).select('className'); filter = { className: student?.className || '__none__' }; } else if (req.user.role === 'parent') { const classes = await Student.find({ _id: { $in: req.user.linkedStudents } }).distinct('className'); filter = { className: { $in: classes } }; } res.json(await Subject.find(filter).populate('teachers', 'name email').sort({ className: 1, name: 1 })); } catch (e) { next(e); } });
router.post('/subjects', authenticate, allowRoles('administrator'), [body('name').trim().notEmpty(), body('code').trim().notEmpty(), body('className').trim().notEmpty(), validate], async (req, res, next) => { try { const subject = await Subject.create(req.body); await logActivity(req.user._id, 'subject.created', 'Subject', subject._id); res.status(201).json(subject); } catch (e) { next(e); } });
router.patch('/subjects/:id', authenticate, allowRoles('administrator'), [param('id').isMongoId(), body('name').optional().trim().notEmpty().isLength({ max: 120 }), body('code').optional().trim().notEmpty().isLength({ max: 40 }), body('className').optional().trim().notEmpty().isLength({ max: 80 }), body('description').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }), validate], async (req, res, next) => { try { const allowed = ['name', 'code', 'className', 'description']; const updates = Object.fromEntries(allowed.filter(key => Object.hasOwn(req.body, key)).map(key => [key, req.body[key] || undefined])); if (!Object.keys(updates).length) return res.status(422).json({ message: 'Provide at least one subject field to update.' }); const subject = await Subject.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true }).populate('teachers', 'name email'); if (!subject) return res.status(404).json({ message: 'Subject not found.' }); await logActivity(req.user._id, 'subject.updated', 'Subject', subject._id, { fields: Object.keys(updates) }); res.json(subject); } catch (e) { next(e); } });
router.delete('/subjects/:id', authenticate, allowRoles('administrator'), [param('id').isMongoId(), validate], async (req, res, next) => { try { if (await Result.exists({ subject: req.params.id })) return res.status(409).json({ message: 'Subjects with recorded results cannot be removed.' }); const subject = await Subject.findByIdAndDelete(req.params.id); if (!subject) return res.status(404).json({ message: 'Subject not found.' }); await logActivity(req.user._id, 'subject.deleted', 'Subject', subject._id, { name: subject.name, code: subject.code }); res.json({ message: 'Subject removed.' }); } catch (e) { next(e); } });
router.patch('/subjects/:id/teachers', authenticate, allowRoles('administrator'), [body('teacherIds').isArray({ max: 30 }), body('teacherIds.*').isMongoId(), validate], async (req, res, next) => { try { const teacherIds = [...new Set(req.body.teacherIds.map(String))]; if (await User.countDocuments({ _id: { $in: teacherIds }, role: 'teacher', active: true }) !== teacherIds.length) return res.status(422).json({ message: 'Select only active teacher accounts.' }); const subject = await Subject.findByIdAndUpdate(req.params.id, { $set: { teachers: teacherIds } }, { new: true, runValidators: true }).populate('teachers', 'name email'); if (!subject) return res.status(404).json({ message: 'Subject not found.' }); await logActivity(req.user._id, 'subject.teachers.updated', 'Subject', subject._id, { teacherIds }); res.json(subject); } catch (e) { next(e); } });
router.get('/results', authenticate, async (req, res, next) => { try { let filter; if (req.user.role === 'administrator') filter = {}; else if (req.user.role === 'teacher') { const assigned = await Subject.find({ teachers: req.user._id }); const studentIds = await Student.find({ className: { $in: assigned.map(subject => subject.className) } }).distinct('_id'); filter = { subject: { $in: assigned.map(subject => subject._id) }, student: { $in: studentIds } }; } else filter = { student: { $in: req.user.role === 'parent' ? req.user.linkedStudents : req.user.studentProfile ? [req.user.studentProfile] : [] }, published: true }; res.json(await Result.find(filter).populate('subject', 'name code').populate('student', 'firstName lastName admissionNumber').sort({ session: -1 })); } catch (e) { next(e); } });
router.post('/results', authenticate, allowRoles('administrator', 'teacher'), [body('caScore').isFloat({ min: 0, max: 40 }), body('examScore').isFloat({ min: 0, max: 60 }), body('student').isMongoId(), body('subject').isMongoId(), body('session').trim().notEmpty().isLength({ max: 20 }), body('term').trim().notEmpty().isLength({ max: 40 }), validate], async (req, res, next) => { try { const { student: studentId, subject: subjectId } = req.body; const [student, subject] = await Promise.all([Student.findById(studentId), Subject.findById(subjectId)]); if (!student || !subject) return res.status(404).json({ message: 'Student or subject not found.' }); if (student.className !== subject.className) return res.status(422).json({ message: 'The subject is not assigned to this student’s class.' }); if (req.user.role === 'teacher' && !subject.teachers.some(id => String(id) === String(req.user._id))) return res.status(403).json({ message: 'This subject is not assigned to you.' }); if (req.user.role === 'teacher' && await Result.exists({ student: studentId, subject: subjectId, session: req.body.session, term: req.body.term, published: true })) return res.status(403).json({ message: 'An administrator must unpublish this result before it can be changed.' }); const result = await Result.findOneAndUpdate({ student: studentId, subject: subjectId, session: req.body.session, term: req.body.term }, { $set: { caScore: Number(req.body.caScore), examScore: Number(req.body.examScore), enteredBy: req.user._id } }, { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }); await logActivity(req.user._id, 'result.updated', 'Result', result._id); res.json(result); } catch (e) { next(e); } });
router.patch('/results/:id/publish', authenticate, allowRoles('administrator'), async (req, res, next) => { try { const result = await Result.findByIdAndUpdate(req.params.id, { published: Boolean(req.body.published) }, { new: true }); if (!result) return res.status(404).json({ message: 'Result not found.' }); await logActivity(req.user._id, result.published ? 'result.published' : 'result.unpublished', 'Result', result._id); res.json(result); } catch (e) { next(e); } });
router.get('/fees', authenticate, async (req, res, next) => { try { let filter = {}; if (req.user.role === 'student') filter.student = { $in: req.user.studentProfile ? [req.user.studentProfile] : [] }; else if (req.user.role === 'parent') filter.student = { $in: req.user.linkedStudents }; else if (req.user.role === 'teacher') return res.status(403).json({ message: 'Fee records are not available to teacher accounts.' }); res.json(await Fee.find(filter).populate('student', 'firstName lastName admissionNumber').sort({ createdAt: -1 })); } catch (e) { next(e); } });
router.post('/fees', authenticate, allowRoles('administrator'), [body('student').isMongoId(), body('category').trim().notEmpty().isLength({ max: 100 }), body('session').trim().notEmpty().isLength({ max: 20 }), body('term').trim().notEmpty().isLength({ max: 40 }), body('amountDue').isFloat({ min: 0.01 }), validate], async (req, res, next) => { try { if (!(await Student.exists({ _id: req.body.student }))) return res.status(404).json({ message: 'Student not found.' }); const fee = await Fee.create({ student: req.body.student, category: req.body.category, session: req.body.session, term: req.body.term, amountDue: Number(req.body.amountDue), amountPaid: 0 }); await logActivity(req.user._id, 'fee.created', 'Fee', fee._id); res.status(201).json(fee); } catch (e) { next(e); } });
router.get('/payments', authenticate, async (req, res, next) => { try { let filter = {}; if (req.user.role === 'student') filter.student = req.user.studentProfile || null; else if (req.user.role === 'parent') filter.student = { $in: req.user.linkedStudents }; else if (req.user.role === 'teacher') return res.status(403).json({ message: 'Payment history is not available to teacher accounts.' }); res.json(await Payment.find(filter).populate('fee', 'category session term').sort({ createdAt: -1 }).limit(300)); } catch (e) { next(e); } });
router.post('/payments/initialize', authenticate, allowRoles('student', 'parent'), [body('feeId').isMongoId(), body('email').isEmail(), validate], async (req, res, next) => { try { if (!process.env.PAYSTACK_SECRET_KEY) return res.status(503).json({ message: 'Online payments are not configured. Please contact the school office.' }); const fee = await Fee.findById(req.body.feeId); if (!fee) return res.status(404).json({ message: 'Fee record not found.' }); const permitted = req.user.role === 'parent' ? req.user.linkedStudents.some(id => String(id) === String(fee.student)) : String(req.user.studentProfile || '') === String(fee.student); if (!permitted) return res.status(403).json({ message: 'You cannot pay this fee.' }); const remaining = fee.amountDue - fee.amountPaid; if (remaining <= 0) return res.status(409).json({ message: 'This fee has no outstanding balance.' }); const reference = `QMS-${crypto.randomUUID()}`; const payment = await Payment.create({ reference, student: fee.student, fee: fee._id, amount: remaining }); const response = await fetch('https://api.paystack.co/transaction/initialize', { method: 'POST', headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: req.user.email, amount: Math.round(remaining * 100), reference, callback_url: `${process.env.CLIENT_ORIGIN || 'http://localhost:5173'}/dashboard`, metadata: { paymentId: payment.id } }) }); const result = await response.json(); if (!response.ok || !result.status) { payment.status = 'failed'; await payment.save(); return res.status(502).json({ message: 'Payment provider could not initialize the transaction.' }); } res.json({ authorizationUrl: result.data.authorization_url, reference }); } catch (e) { next(e); } });
router.get('/payments/verify/:reference', authenticate, allowRoles('student', 'parent', 'administrator'), async (req, res, next) => { try { if (!process.env.PAYSTACK_SECRET_KEY) return res.status(503).json({ message: 'Online payments are not configured.' }); const payment = await Payment.findOne({ reference: req.params.reference }); if (!payment) return res.status(404).json({ message: 'Payment reference not found.' }); if (req.user.role !== 'administrator') { const owns = req.user.role === 'parent' ? req.user.linkedStudents.some(id => String(id) === String(payment.student)) : String(req.user.studentProfile || '') === String(payment.student); if (!owns) return res.status(403).json({ message: 'You cannot access this payment.' }); } const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(payment.reference)}`, { headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` } }); const result = await response.json(); if (!response.ok || !result.status) return res.status(502).json({ message: 'Could not verify payment with the provider.' }); if (result.data.status === 'success' && result.data.amount === Math.round(payment.amount * 100) && result.data.currency === 'NGN') { const claimed = await Payment.updateOne({ _id: payment._id, status: { $ne: 'success' } }, { $set: { status: 'success' } }); if (claimed.modifiedCount) await Fee.findByIdAndUpdate(payment.fee, { $inc: { amountPaid: payment.amount } }); payment.status = 'success'; } else if (result.data.status !== 'success') { await Payment.updateOne({ _id: payment._id, status: { $ne: 'success' } }, { $set: { status: 'failed' } }); payment.status = payment.status === 'success' ? 'success' : 'failed'; } else return res.status(409).json({ message: 'The verified transaction amount or currency does not match the school fee.' }); res.json({ reference: payment.reference, status: payment.status, amount: payment.amount }); } catch (e) { next(e); } });
router.get('/announcements', authenticate, async (req, res, next) => { try { const filter = req.user.role === 'administrator' ? {} : { audience: req.user.role, publishedAt: { $lte: new Date() } }; res.json(await Announcement.find(filter).sort({ createdAt: -1 }).limit(100)); } catch (e) { next(e); } });
router.post('/announcements', authenticate, allowRoles('administrator'), [body('title').trim().notEmpty().isLength({ max: 180 }), body('body').trim().notEmpty().isLength({ max: 5000 }), body('audience').optional().isArray(), body('audience.*').optional().isIn(['administrator', 'teacher', 'student', 'parent']), validate], async (req, res, next) => { try { const audience = req.body.audience?.length ? req.body.audience : ['administrator', 'teacher', 'student', 'parent']; const announcement = await Announcement.create({ title: req.body.title, body: req.body.body, audience, publishedAt: req.body.publish ? new Date() : undefined }); await logActivity(req.user._id, 'announcement.created', 'Announcement', announcement._id); res.status(201).json(announcement); } catch (e) { next(e); } });
router.get('/activities', authenticate, allowRoles('administrator'), async (_req, res, next) => { try { res.json(await Activity.find().populate('actor', 'name role').sort({ createdAt: -1 }).limit(100)); } catch (e) { next(e); } });
router.use((err, _req, res, _next) => { console.error(err); if (err.code === 11000) return res.status(409).json({ message: 'That record already exists.' }); res.status(err.status || 500).json({ message: err.status ? err.message : 'An unexpected error occurred.' }); });
export default router;
