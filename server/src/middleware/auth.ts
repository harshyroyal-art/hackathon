import { NextFunction, Request, Response } from 'express';
import { getCapabilities, getFirebaseAuth } from '../config/cloud.js';
import { AuthUser, ClaimRecord, Report } from '../types.js';

export const DEMO_USERS: Record<string, AuthUser> = {
  'demo-student-a': {
    uid: 'demo-student-a',
    name: 'Alex Rivera (Demo)',
    email: 'student.alex@campus-demo.edu',
    role: 'user',
    isDemo: true,
  },
  'demo-student-b': {
    uid: 'demo-student-b',
    name: 'Samira Patel (Demo)',
    email: 'finder.sam@campus-demo.edu',
    role: 'user',
    isDemo: true,
  },
  'demo-reviewer': {
    uid: 'demo-reviewer',
    name: 'Campus Lost & Found Desk (Demo)',
    email: 'desk@campus-demo.edu',
    role: 'reviewer',
    isDemo: true,
  },
};

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function attachOptionalUser(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const caps = getCapabilities();

  if (caps.mode === 'demo') {
    const demoHeader = req.header('x-demo-user')?.trim() || 'demo-student-a';
    req.user = DEMO_USERS[demoHeader] || DEMO_USERS['demo-student-a'];
    next();
    return;
  }

  const authHeader = req.header('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.slice(7).trim();
  const firebaseAuth = getFirebaseAuth();
  if (!firebaseAuth || !token) {
    next();
    return;
  }

  try {
    const decoded = await firebaseAuth.verifyIdToken(token);
    req.user = {
      uid: decoded.uid,
      name: decoded.name || decoded.email || 'Campus User',
      email: decoded.email,
      role: decoded.reviewer === true ? 'reviewer' : 'user',
      isDemo: false,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  next();
}

export function canViewReportContact(
  report: Report,
  user: AuthUser | undefined,
  claimsForReport: ClaimRecord[],
): boolean {
  if (!user) return false;
  if (report.reporterId === user.uid || user.role === 'reviewer') return true;
  return claimsForReport.some(
    (c) => c.claimantId === user.uid && c.status === 'approved',
  );
}

export function canReviewClaim(report: Report, user: AuthUser | undefined): boolean {
  if (!user) return false;
  return report.reporterId === user.uid || user.role === 'reviewer';
}
