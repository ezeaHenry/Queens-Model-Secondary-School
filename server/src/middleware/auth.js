import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
import { resolveStudentProfile } from '../utils/student-profile.js';

export const ADMIN_ROLES = ['super_admin', 'administrator'];
export const isAdminRole = role => ADMIN_ROLES.includes(role);

export async function authenticate(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ message: 'Authentication required.' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub);
    if (!user || !user.active) return res.status(401).json({ message: 'Account unavailable.' });
    if ((payload.ver ?? 0) !== (user.tokenVersion ?? 0)) return res.status(401).json({ message: 'Session expired or invalid.' });
    if (user.role === 'student') await resolveStudentProfile(user);
    req.user = user;
    next();
  } catch { return res.status(401).json({ message: 'Session expired or invalid.' }); }
}
export const allowRoles = (...roles) => (req, res, next) => {
  const allowed = roles.includes(req.user.role) || (roles.includes('administrator') && req.user.role === 'super_admin');
  return allowed ? next() : res.status(403).json({ message: 'You do not have permission to perform this action.' });
};
