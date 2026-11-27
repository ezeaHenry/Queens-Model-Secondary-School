import { Router } from 'express';
import { body, param, validationResult } from 'express-validator';
import { AcademicSession, Activity, RegistrationApproval, SchoolClass, Subject, SubjectCategory, SubjectRegistration } from '../models/index.js';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { academicLevelForClass, normalizeSecondaryClass } from '../utils/student-class.js';
import { resolveStudentProfile } from '../utils/student-profile.js';

const router = Router();
const classNames = ['JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3'];
const terms = ['First term', 'Second term', 'Third term'];
const categories = ['Junior Secondary Subjects', 'Compulsory / General Subjects', 'Science Subjects', 'Commercial / Business Subjects', 'Arts / Humanities Subjects', 'Technical / Vocational Subjects'];
const subjectCatalog = [
  ...[
    'English Language', 'Mathematics', 'Basic Science', 'Basic Technology', 'Social Studies', 'Civic Education', 'Business Studies', 'Computer Studies / ICT', 'Agricultural Science', 'Home Economics', 'Physical and Health Education (PHE)', 'Cultural and Creative Arts (CCA)', 'Christian Religious Studies (CRS)', 'Islamic Religious Studies (IRS)', 'Nigerian Languages', 'French Language', 'Security Education'
  ].map((name, index) => ({ name, category: 'Junior Secondary Subjects', level: 'junior', classes: ['JSS 1', 'JSS 2', 'JSS 3'], compulsory: [0, 1, 2, 5].includes(index), pathways: [] })),
  ...[
    ['English Language', 'Compulsory / General Subjects', true, []], ['Mathematics', 'Compulsory / General Subjects', true, []], ['Civic Education', 'Compulsory / General Subjects', true, []], ['Trade / Entrepreneurship-related Subject', 'Compulsory / General Subjects', true, []], ['Computer Studies / ICT', 'Compulsory / General Subjects', true, []],
    ['Biology', 'Science Subjects', false, ['Science']], ['Chemistry', 'Science Subjects', false, ['Science']], ['Physics', 'Science Subjects', false, ['Science']], ['Further Mathematics', 'Science Subjects', false, ['Science']], ['Agricultural Science', 'Science Subjects', false, ['Science']], ['Geography', 'Science Subjects', false, ['Science']], ['Health Education', 'Science Subjects', false, ['Science']],
    ['Financial Accounting', 'Commercial / Business Subjects', false, ['Commercial']], ['Commerce', 'Commercial / Business Subjects', false, ['Commercial']], ['Economics', 'Commercial / Business Subjects', false, ['Commercial']], ['Marketing', 'Commercial / Business Subjects', false, ['Commercial']], ['Business Studies', 'Commercial / Business Subjects', false, ['Commercial']], ['Office Practice', 'Commercial / Business Subjects', false, ['Commercial']],
    ['Literature-in-English', 'Arts / Humanities Subjects', false, ['Arts']], ['Government', 'Arts / Humanities Subjects', false, ['Arts']], ['History', 'Arts / Humanities Subjects', false, ['Arts']], ['Christian Religious Studies (CRS)', 'Arts / Humanities Subjects', false, ['Arts']], ['Islamic Religious Studies (IRS)', 'Arts / Humanities Subjects', false, ['Arts']], ['Visual Arts', 'Arts / Humanities Subjects', false, ['Arts']], ['Music', 'Arts / Humanities Subjects', false, ['Arts']], ['French Language', 'Arts / Humanities Subjects', false, ['Arts']], ['Nigerian Languages', 'Arts / Humanities Subjects', false, ['Arts']],
    ['Technical Drawing', 'Technical / Vocational Subjects', false, ['Technical/Vocational']], ['Data Processing', 'Technical / Vocational Subjects', false, ['Technical/Vocational']], ['Computer Studies', 'Technical / Vocational Subjects', false, ['Technical/Vocational']], ['Food and Nutrition', 'Technical / Vocational Subjects', false, ['Technical/Vocational']], ['Clothing and Textiles', 'Technical / Vocational Subjects', false, ['Technical/Vocational']], ['Auto Mechanics', 'Technical / Vocational Subjects', false, ['Technical/Vocational']], ['Electrical Installation', 'Technical / Vocational Subjects', false, ['Technical/Vocational']], ['Building Construction', 'Technical / Vocational Subjects', false, ['Technical/Vocational']], ['Fisheries', 'Technical / Vocational Subjects', false, ['Technical/Vocational']], ['Animal Husbandry', 'Technical / Vocational Subjects', false, ['Technical/Vocational']]
  ].map(([name, category, compulsory, pathways]) => ({ name, category, compulsory, pathways, level: 'senior', classes: ['SS 1', 'SS 2', 'SS 3'] }))
];

let defaultsPromise;
function ensureDefaults() {
  if (!defaultsPromise) defaultsPromise = Promise.all([
    SchoolClass.bulkWrite(classNames.map(name => ({ updateOne: { filter: { name }, update: { $setOnInsert: { name, level: name.startsWith('JSS') ? 'junior' : 'senior', active: true } }, upsert: true } }))),
    SubjectCategory.bulkWrite(categories.map(name => ({ updateOne: { filter: { name }, update: { $setOnInsert: { name, active: true } }, upsert: true } }))),
    AcademicSession.bulkWrite(terms.map(term => ({ updateOne: { filter: { session: '2026/2027', term }, update: { $setOnInsert: { session: '2026/2027', term, active: true, registrationOpens: new Date('2026-01-01T00:00:00.000Z'), registrationCloses: new Date('2027-12-31T23:59:59.999Z'), minimumSubjects: 6, maximumSubjects: 12, approvalRequired: true } }, upsert: true } }))),
    Subject.bulkWrite(subjectCatalog.map(item => {
      const code = `REG-${item.level.toUpperCase()}-${item.name.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32)}`;
      return { updateOne: { filter: { code, className: item.classes[0] }, update: { $setOnInsert: { name: item.name, code, className: item.classes[0], description: '', registrationEnabled: true, academicLevel: item.level, category: item.category, compulsory: item.compulsory, pathways: item.pathways, availableClasses: item.classes, teachers: [] } }, upsert: true } };
    }))
  ]).catch(error => { defaultsPromise = null; throw error; });
  return defaultsPromise;
}

const activeWindow = config => config && config.active !== false && (!config.registrationOpens || new Date() >= config.registrationOpens) && (!config.registrationCloses || new Date() <= config.registrationCloses);
const getSession = (session, term) => AcademicSession.findOne({ session, term, active: true });
const profileFor = user => resolveStudentProfile(user);

router.get('/configuration', authenticate, allowRoles('student', 'administrator'), async (req, res, next) => {
  try {
    await ensureDefaults();
    const [sessions, classes, subjectCategories, subjects, profile] = await Promise.all([
      AcademicSession.find().sort({ session: -1, term: 1 }), SchoolClass.find({ active: true }).sort({ name: 1 }), SubjectCategory.find({ active: true }).sort({ name: 1 }),
      Subject.find({ registrationEnabled: true }).sort({ academicLevel: 1, category: 1, name: 1 }), profileFor(req.user)
    ]);
    const studentClass = normalizeSecondaryClass(profile?.className);
    const studentLevel = academicLevelForClass(studentClass);
    res.json({ sessions, classes, categories: subjectCategories, subjects, studentClass, studentAcademicLevel: studentLevel, studentProfileLinked: Boolean(profile), student: profile ? { id: profile._id, firstName: profile.firstName, lastName: profile.lastName, admissionNumber: profile.admissionNumber, className: studentClass, academicLevel: studentLevel, academicSession: profile.academicSession, active: profile.active } : null });
  } catch (error) { next(error); }
});

router.get('/mine', authenticate, allowRoles('student'), async (req, res, next) => {
  try {
    if (!req.user.studentProfile) return res.json({ registration: null });
    const registration = await SubjectRegistration.findOne({ student: req.user.studentProfile }).sort({ updatedAt: -1 }).populate('subjects', 'name code category compulsory academicLevel').populate('academicSession', 'session term active minimumSubjects maximumSubjects registrationOpens registrationCloses approvalRequired');
    res.json({ registration });
  } catch (error) { next(error); }
});

router.post('/mine', authenticate, allowRoles('student'), [body('session').trim().notEmpty().isLength({ max: 20 }), body('term').isIn(terms), body('className').isIn(classNames), body('pathway').optional().isIn(['Science', 'Commercial', 'Arts', 'Technical/Vocational']), body('subjectIds').isArray({ min: 1, max: 20 }), body('subjectIds.*').isMongoId(), body('submit').optional().isBoolean()], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ message: 'Please check the submitted information.', errors: errors.array() });
    const student = await profileFor(req.user);
    if (!student || !student.active) return res.status(403).json({ message: 'A linked active student profile is required for registration.' });
    const className = normalizeSecondaryClass(student.className);
    if (!className || className !== req.body.className) return res.status(403).json({ message: 'You may register only for the class assigned to your student profile.' });
    const level = className.startsWith('JSS') ? 'junior' : 'senior';
    const sessionConfig = await getSession(req.body.session, req.body.term);
    if (!activeWindow(sessionConfig)) return res.status(409).json({ message: 'Registration is not open for the selected academic session and term.' });
    const subjectIds = [...new Set(req.body.subjectIds.map(String))];
    if (subjectIds.length !== req.body.subjectIds.length) return res.status(422).json({ message: 'Duplicate subjects are not allowed.' });
    const subjects = await Subject.find({ _id: { $in: subjectIds }, registrationEnabled: true });
    if (subjects.length !== subjectIds.length || subjects.some(subject => subject.academicLevel !== level || !subject.availableClasses.includes(className))) return res.status(422).json({ message: 'Select only subjects approved for your academic level and class.' });
    if (level === 'senior' && !['Science', 'Commercial', 'Arts', 'Technical/Vocational'].includes(req.body.pathway)) return res.status(422).json({ message: 'Choose your senior secondary academic pathway.' });
    if (level === 'senior' && subjects.some(subject => !subject.compulsory && subject.pathways.length && !subject.pathways.includes(req.body.pathway))) return res.status(422).json({ message: 'One or more selected subjects are outside your academic pathway.' });
    const compulsoryIds = subjects.filter(subject => subject.compulsory).map(subject => String(subject._id));
    const allowedSubjects = await Subject.find({ registrationEnabled: true, academicLevel: level, availableClasses: className, $or: [{ compulsory: true }, { pathways: { $size: 0 } }, { pathways: req.body.pathway || '__none__' }] });
    const requiredIds = allowedSubjects.filter(subject => subject.compulsory).map(subject => String(subject._id));
    if (requiredIds.some(id => !subjectIds.includes(id)) || compulsoryIds.length !== requiredIds.length) return res.status(422).json({ message: 'All compulsory subjects must be selected and cannot be removed.' });
    if (req.body.submit !== false && subjectIds.length < sessionConfig.minimumSubjects) return res.status(422).json({ message: `Choose at least ${sessionConfig.minimumSubjects} subjects before submitting.` });
    if (subjectIds.length > sessionConfig.maximumSubjects) return res.status(422).json({ message: `Choose no more than ${sessionConfig.maximumSubjects} subjects.` });
    const existing = await SubjectRegistration.findOne({ student: student._id, academicSession: sessionConfig._id });
    if (existing?.status === 'approved') return res.status(409).json({ message: 'An approved registration cannot be edited.' });
    if (existing && existing.status !== 'rejected' && !activeWindow(sessionConfig)) return res.status(409).json({ message: 'The registration deadline has passed.' });
    const status = req.body.submit === false ? 'pending_submission' : sessionConfig.approvalRequired ? 'submitted' : 'approved';
    const registration = await SubjectRegistration.findOneAndUpdate(
      { student: student._id, academicSession: sessionConfig._id },
      { $set: { student: student._id, className, academicSession: sessionConfig._id, term: req.body.term, academicLevel: level, pathway: level === 'senior' ? req.body.pathway : undefined, subjects: subjectIds, status, submittedAt: status === 'pending_submission' ? undefined : new Date() } },
      { upsert: true, new: true, runValidators: true }
    ).populate('subjects', 'name code category compulsory academicLevel').populate('academicSession', 'session term minimumSubjects maximumSubjects registrationCloses approvalRequired');
    await Activity.create({ actor: req.user._id, action: status === 'pending_submission' ? 'subject-registration.saved' : 'subject-registration.submitted', entity: 'SubjectRegistration', entityId: String(registration._id), metadata: { className, subjectCount: subjectIds.length } });
    res.status(201).json({ message: status === 'approved' ? 'Registration approved and saved.' : status === 'submitted' ? 'Registration submitted for administrative approval.' : 'Your subject selection was saved as a draft.', registration });
  } catch (error) { next(error); }
});

router.get('/registrations', authenticate, allowRoles('administrator'), async (req, res, next) => {
  try {
    await ensureDefaults();
    const registrations = await SubjectRegistration.find(req.query.status ? { status: req.query.status } : {}).populate('student', 'firstName lastName admissionNumber className').populate('subjects', 'name code category').populate('academicSession', 'session term').sort({ updatedAt: -1 }).limit(1000);
    res.json(registrations);
  } catch (error) { next(error); }
});

router.patch('/registrations/:id/decision', authenticate, allowRoles('administrator'), [param('id').isMongoId(), body('decision').isIn(['approved', 'rejected']), body('notes').optional().trim().isLength({ max: 500 })], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ message: 'Please check the submitted information.', errors: errors.array() });
    const registration = await SubjectRegistration.findById(req.params.id);
    if (!registration) return res.status(404).json({ message: 'Registration not found.' });
    if (registration.status !== 'submitted') return res.status(409).json({ message: 'Only submitted registrations can be approved or rejected.' });
    registration.status = req.body.decision;
    registration.reviewedAt = new Date();
    await registration.save();
    await RegistrationApproval.findOneAndUpdate({ registration: registration._id }, { $set: { reviewer: req.user._id, decision: req.body.decision, notes: req.body.notes || '' } }, { upsert: true, new: true, runValidators: true });
    await Activity.create({ actor: req.user._id, action: `subject-registration.${req.body.decision}`, entity: 'SubjectRegistration', entityId: String(registration._id) });
    res.json({ registration: await registration.populate(['student', 'subjects', 'academicSession']) });
  } catch (error) { next(error); }
});

router.post('/subjects', authenticate, allowRoles('administrator'), [body('name').trim().notEmpty().isLength({ max: 120 }), body('code').trim().notEmpty().isLength({ max: 40 }), body('academicLevel').isIn(['junior', 'senior']), body('category').isIn(categories), body('availableClasses').isArray({ min: 1, max: 6 }), body('availableClasses.*').isIn(classNames), body('pathways').optional().isArray({ max: 4 }), body('pathways.*').optional().isIn(['Science', 'Commercial', 'Arts', 'Technical/Vocational']), body('compulsory').isBoolean()], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ message: 'Please check the submitted information.', errors: errors.array() });
    if (req.body.availableClasses.some(name => name.startsWith('JSS') !== (req.body.academicLevel === 'junior'))) return res.status(422).json({ message: 'Classes must match the subject academic level.' });
    const subject = await Subject.create({ ...req.body, className: req.body.availableClasses[0], registrationEnabled: true, pathways: req.body.pathways || [] });
    await SubjectCategory.updateOne({ name: req.body.category }, { $setOnInsert: { name: req.body.category, active: true } }, { upsert: true });
    await Activity.create({ actor: req.user._id, action: 'subject-registration.subject-created', entity: 'Subject', entityId: String(subject._id) });
    res.status(201).json(subject);
  } catch (error) { next(error); }
});

router.patch('/subjects/:id', authenticate, allowRoles('administrator'), [param('id').isMongoId(), body('name').optional().trim().notEmpty().isLength({ max: 120 }), body('code').optional().trim().notEmpty().isLength({ max: 40 }), body('category').optional().isIn(categories), body('availableClasses').optional().isArray({ min: 1, max: 6 }), body('availableClasses.*').optional().isIn(classNames), body('pathways').optional().isArray({ max: 4 }), body('pathways.*').optional().isIn(['Science', 'Commercial', 'Arts', 'Technical/Vocational']), body('compulsory').optional().isBoolean(), body('registrationEnabled').optional().isBoolean()], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ message: 'Please check the submitted information.', errors: errors.array() });
    const subject = await Subject.findOne({ _id: req.params.id, registrationEnabled: true });
    if (!subject) return res.status(404).json({ message: 'Registration subject not found.' });
    const updates = Object.fromEntries(['name', 'code', 'category', 'availableClasses', 'pathways', 'compulsory', 'registrationEnabled'].filter(key => Object.hasOwn(req.body, key)).map(key => [key, req.body[key]]));
    if (updates.availableClasses?.some(name => name.startsWith('JSS') !== (subject.academicLevel === 'junior'))) return res.status(422).json({ message: 'Classes must match the subject academic level.' });
    if (updates.availableClasses) updates.className = updates.availableClasses[0];
    Object.assign(subject, updates);
    await subject.save();
    await Activity.create({ actor: req.user._id, action: 'subject-registration.subject-updated', entity: 'Subject', entityId: String(subject._id) });
    res.json(subject);
  } catch (error) { next(error); }
});

router.delete('/subjects/:id', authenticate, allowRoles('administrator'), [param('id').isMongoId()], async (req, res, next) => {
  try {
    const subject = await Subject.findOne({ _id: req.params.id, registrationEnabled: true });
    if (!subject) return res.status(404).json({ message: 'Registration subject not found.' });
    if (await SubjectRegistration.exists({ subjects: subject._id })) return res.status(409).json({ message: 'This subject is referenced by a registration record and cannot be deleted.' });
    await Subject.deleteOne({ _id: subject._id });
    await Activity.create({ actor: req.user._id, action: 'subject-registration.subject-deleted', entity: 'Subject', entityId: String(subject._id), metadata: { name: subject.name } });
    res.json({ message: 'Subject deleted.' });
  } catch (error) { next(error); }
});

router.patch('/sessions/:id', authenticate, allowRoles('administrator'), [param('id').isMongoId(), body('minimumSubjects').isInt({ min: 1, max: 20 }), body('maximumSubjects').isInt({ min: 1, max: 20 }), body('registrationOpens').isISO8601(), body('registrationCloses').isISO8601(), body('approvalRequired').isBoolean(), body('active').isBoolean()], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ message: 'Please check the submitted information.', errors: errors.array() });
    if (Number(req.body.minimumSubjects) > Number(req.body.maximumSubjects)) return res.status(422).json({ message: 'Minimum subject count cannot exceed maximum subject count.' });
    if (new Date(req.body.registrationOpens) > new Date(req.body.registrationCloses)) return res.status(422).json({ message: 'Registration opening date must be before closing date.' });
    const config = await AcademicSession.findByIdAndUpdate(req.params.id, { $set: { minimumSubjects: Number(req.body.minimumSubjects), maximumSubjects: Number(req.body.maximumSubjects), registrationOpens: new Date(req.body.registrationOpens), registrationCloses: new Date(req.body.registrationCloses), approvalRequired: req.body.approvalRequired, active: req.body.active } }, { new: true, runValidators: true });
    if (!config) return res.status(404).json({ message: 'Academic session term not found.' });
    await Activity.create({ actor: req.user._id, action: 'subject-registration.policy-updated', entity: 'AcademicSession', entityId: String(config._id) });
    res.json(config);
  } catch (error) { next(error); }
});

export default router;
