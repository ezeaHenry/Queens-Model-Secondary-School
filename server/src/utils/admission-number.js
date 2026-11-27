import { AdmissionCounter } from '../models/index.js';
import { Student } from '../models/index.js';

export async function generateAdmissionNumber(sessionOrYear, prefix = 'QMS') {
  const match = String(sessionOrYear || '').match(/20\d{2}/);
  const year = match?.[0] || String(new Date().getFullYear());
  for (;;) {
    let counter;
    try {
      counter = await AdmissionCounter.findOneAndUpdate(
        { year },
        { $inc: { sequence: 1 } },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
    } catch (error) {
      if (error.code === 11000) continue;
      throw error;
    }
    const normalizedPrefix = String(prefix || 'QMS').trim().replace(/[^A-Za-z0-9/]/g, '') || 'QMS';
    const admissionNumber = `${normalizedPrefix}/${year}/${String(counter.sequence).padStart(4, '0')}`;
    if (!(await Student.exists({ admissionNumber }))) return admissionNumber;
  }
}
