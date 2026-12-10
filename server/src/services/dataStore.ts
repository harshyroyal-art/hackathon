import { randomUUID } from 'node:crypto';
import { getCapabilities, getFirestore, getGcsBucket } from '../config/cloud.js';
import {
  ClaimRecord,
  MatchRecord,
  NotificationRecord,
  Report,
} from '../types.js';
import { MATCH_DISCLAIMER } from '../agents/matchingAgent.js';

export interface DataStore {
  listReports(): Promise<Report[]>;
  getReport(id: string): Promise<Report | null>;
  saveReport(report: Report): Promise<void>;
  listMatches(): Promise<MatchRecord[]>;
  saveMatches(matches: MatchRecord[]): Promise<void>;
  listClaims(reportId?: string): Promise<ClaimRecord[]>;
  getClaim(id: string): Promise<ClaimRecord | null>;
  saveClaim(claim: ClaimRecord): Promise<void>;
  listNotifications(userId: string): Promise<NotificationRecord[]>;
  saveNotifications(notifications: NotificationRecord[]): Promise<void>;
  markNotificationRead(id: string, userId: string): Promise<boolean>;
  uploadImage(file: Express.Multer.File): Promise<string | undefined>;
}

function hoursAgoIso(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

function createSeedData(): {
  reports: Report[];
  matches: MatchRecord[];
  claims: ClaimRecord[];
  notifications: NotificationRecord[];
} {
  const reports: Report[] = [
    {
      id: 'rep_lost_airpods',
      type: 'lost',
      title: 'Apple AirPods Pro (2nd Gen) in White Case',
      category: 'Electronics',
      description:
        'Left my white AirPods Pro charging case on the 3rd floor quiet study tables. Has a small blue planet sticker on the back.',
      locationZone: 'Main Library',
      eventDateTime: hoursAgoIso(18),
      contactInfo: 'student.alex@campus-demo.edu (Demo)',
      reporterId: 'demo-student-a',
      reporterName: 'Alex Rivera (Demo)',
      status: 'matched',
      extractedTags: ['airpods', 'pro', 'white', 'case', 'sticker', 'planet', 'blue'],
      verificationQuestions: [
        'What sticker or engraving is on the back of the case?',
        'What Bluetooth device name appears when opened?',
      ],
      workflow: [
        {
          step: 'intake',
          label: 'Intake',
          status: 'completed',
          detail: 'Validated report and extracted 7 deterministic keywords.',
          updatedAt: hoursAgoIso(18),
        },
        {
          step: 'match_analysis',
          label: 'Match Analysis',
          status: 'completed',
          detail: 'Found 1 potential match (87% indicative).',
          updatedAt: hoursAgoIso(12),
        },
        {
          step: 'ownership_check',
          label: 'Ownership Check',
          status: 'pending',
          detail: 'Ready for owner claim submission.',
          updatedAt: hoursAgoIso(12),
        },
        {
          step: 'recovery',
          label: 'Recovery',
          status: 'pending',
          detail: 'Contact details stay private until claim approval.',
          updatedAt: hoursAgoIso(12),
        },
      ],
      createdAt: hoursAgoIso(18),
      updatedAt: hoursAgoIso(12),
    },
    {
      id: 'rep_found_airpods',
      type: 'found',
      title: 'White Wireless Earbuds Case with Sticker',
      category: 'Electronics',
      description:
        'Found a white Apple wireless earbuds case near the 3rd floor printer station in Main Library. Has a small sticker on the back.',
      locationZone: 'Main Library',
      eventDateTime: hoursAgoIso(12),
      contactInfo: 'finder.sam@campus-demo.edu (Demo)',
      reporterId: 'demo-student-b',
      reporterName: 'Samira Patel (Demo)',
      status: 'matched',
      extractedTags: ['white', 'wireless', 'earbuds', 'case', 'sticker', 'apple', 'library'],
      verificationQuestions: [
        'Describe the exact sticker on the back of the charging case.',
        'What is the paired device name?',
      ],
      workflow: [
        {
          step: 'intake',
          label: 'Intake',
          status: 'completed',
          detail: 'Validated report and extracted 7 deterministic keywords.',
          updatedAt: hoursAgoIso(12),
        },
        {
          step: 'match_analysis',
          label: 'Match Analysis',
          status: 'completed',
          detail: 'Matched with 1 lost report (87% indicative).',
          updatedAt: hoursAgoIso(12),
        },
        {
          step: 'ownership_check',
          label: 'Ownership Check',
          status: 'pending',
          detail: 'Awaiting claimant private verification detail.',
          updatedAt: hoursAgoIso(12),
        },
        {
          step: 'recovery',
          label: 'Recovery',
          status: 'pending',
          detail: 'Contact details protected until finder approves claim.',
          updatedAt: hoursAgoIso(12),
        },
      ],
      createdAt: hoursAgoIso(12),
      updatedAt: hoursAgoIso(12),
    },
    {
      id: 'rep_found_backpack',
      type: 'found',
      title: 'Navy Herschel Backpack with Laptop Sleeve',
      category: 'Bags & Backpacks',
      description:
        'Dark navy canvas backpack left under a booth in the Student Union dining area. Contains a padded laptop sleeve and spiral notebook.',
      locationZone: 'Student Union / Cafeteria',
      eventDateTime: hoursAgoIso(6),
      contactInfo: 'union.desk@campus-demo.edu (Demo)',
      reporterId: 'demo-student-b',
      reporterName: 'Samira Patel (Demo)',
      status: 'open',
      extractedTags: ['navy', 'herschel', 'backpack', 'canvas', 'laptop', 'notebook'],
      verificationQuestions: [
        'Name 2 specific items or course titles inside the backpack.',
        'Are there any pins or keychains on the front zipper?',
      ],
      workflow: [
        {
          step: 'intake',
          label: 'Intake',
          status: 'completed',
          detail: 'Validated report and extracted 6 deterministic keywords.',
          updatedAt: hoursAgoIso(6),
        },
        {
          step: 'match_analysis',
          label: 'Match Analysis',
          status: 'completed',
          detail: 'No matching lost reports yet; monitoring new submissions.',
          updatedAt: hoursAgoIso(6),
        },
        {
          step: 'ownership_check',
          label: 'Ownership Check',
          status: 'pending',
          detail: 'Awaiting a claim with private identifying details.',
          updatedAt: hoursAgoIso(6),
        },
        {
          step: 'recovery',
          label: 'Recovery',
          status: 'pending',
          detail: 'Contact details stay private until claim approval.',
          updatedAt: hoursAgoIso(6),
        },
      ],
      createdAt: hoursAgoIso(6),
      updatedAt: hoursAgoIso(6),
    },
    {
      id: 'rep_lost_calculator',
      type: 'lost',
      title: 'TI-84 Plus CE Graphing Calculator (Black)',
      category: 'Electronics',
      description:
        'Misplaced my black TI-84 Plus CE graphing calculator after Calculus II lecture in Room 204. Slide cover has initials A.R. scratched lightly.',
      locationZone: 'Science & Engineering Hall',
      eventDateTime: hoursAgoIso(28),
      contactInfo: 'student.alex@campus-demo.edu (Demo)',
      reporterId: 'demo-student-a',
      reporterName: 'Alex Rivera (Demo)',
      status: 'open',
      extractedTags: ['ti-84', 'plus', 'graphing', 'calculator', 'black', 'calculus'],
      verificationQuestions: [
        'What initials or markings are on the slide cover?',
        'What color is the calculator body or charging port?',
      ],
      workflow: [
        {
          step: 'intake',
          label: 'Intake',
          status: 'completed',
          detail: 'Validated report and extracted 6 deterministic keywords.',
          updatedAt: hoursAgoIso(28),
        },
        {
          step: 'match_analysis',
          label: 'Match Analysis',
          status: 'completed',
          detail: 'No matching found reports yet; monitoring new submissions.',
          updatedAt: hoursAgoIso(28),
        },
        {
          step: 'ownership_check',
          label: 'Ownership Check',
          status: 'pending',
          detail: 'Awaiting a matching found report or claim.',
          updatedAt: hoursAgoIso(28),
        },
        {
          step: 'recovery',
          label: 'Recovery',
          status: 'pending',
          detail: 'Contact details stay private until claim approval.',
          updatedAt: hoursAgoIso(28),
        },
      ],
      createdAt: hoursAgoIso(28),
      updatedAt: hoursAgoIso(28),
    },
  ];

  const matches: MatchRecord[] = [
    {
      id: 'match_seed_01',
      lostReportId: 'rep_lost_airpods',
      foundReportId: 'rep_found_airpods',
      score: 87,
      breakdown: {
        category: 25,
        text: 22,
        location: 20,
        timing: 20,
        aiSemantic: 0,
      },
      reasons: [
        'Same category (Electronics)',
        'Overlapping keywords: white, case, sticker',
        'Same campus zone (Main Library)',
        'Found 6h after reported loss',
      ],
      disclaimer: MATCH_DISCLAIMER,
      aiAssisted: false,
      createdAt: hoursAgoIso(12),
    },
  ];

  const notifications: NotificationRecord[] = [
    {
      id: 'notif_seed_01',
      userId: 'demo-student-a',
      type: 'match',
      title: 'Potential match (87% indicative)',
      message:
        'A found item "White Wireless Earbuds Case with Sticker" near Main Library may match your lost "Apple AirPods Pro (2nd Gen) in White Case".',
      relatedReportId: 'rep_found_airpods',
      read: false,
      createdAt: hoursAgoIso(12),
    },
    {
      id: 'notif_seed_02',
      userId: 'demo-student-b',
      type: 'match',
      title: 'Possible owner report (87% indicative)',
      message:
        'A lost report "Apple AirPods Pro (2nd Gen) in White Case" near Main Library may match the earbuds case you found.',
      relatedReportId: 'rep_lost_airpods',
      read: false,
      createdAt: hoursAgoIso(12),
    },
  ];

  return { reports, matches, claims: [], notifications };
}

class InMemoryDemoStore implements DataStore {
  private reports = new Map<string, Report>();
  private matches = new Map<string, MatchRecord>();
  private claims = new Map<string, ClaimRecord>();
  private notifications = new Map<string, NotificationRecord>();

  constructor() {
    const seed = createSeedData();
    seed.reports.forEach((r) => this.reports.set(r.id, r));
    seed.matches.forEach((m) => this.matches.set(m.id, m));
    seed.claims.forEach((c) => this.claims.set(c.id, c));
    seed.notifications.forEach((n) => this.notifications.set(n.id, n));
  }

  async listReports(): Promise<Report[]> {
    return Array.from(this.reports.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  }

  async getReport(id: string): Promise<Report | null> {
    return this.reports.get(id) || null;
  }

  async saveReport(report: Report): Promise<void> {
    this.reports.set(report.id, report);
  }

  async listMatches(): Promise<MatchRecord[]> {
    return Array.from(this.matches.values()).sort((a, b) => b.score - a.score);
  }

  async saveMatches(matches: MatchRecord[]): Promise<void> {
    for (const m of matches) {
      this.matches.set(m.id, m);
    }
  }

  async listClaims(reportId?: string): Promise<ClaimRecord[]> {
    const all = Array.from(this.claims.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    return reportId ? all.filter((c) => c.reportId === reportId) : all;
  }

  async getClaim(id: string): Promise<ClaimRecord | null> {
    return this.claims.get(id) || null;
  }

  async saveClaim(claim: ClaimRecord): Promise<void> {
    this.claims.set(claim.id, claim);
  }

  async listNotifications(userId: string): Promise<NotificationRecord[]> {
    return Array.from(this.notifications.values())
      .filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveNotifications(notifications: NotificationRecord[]): Promise<void> {
    for (const n of notifications) {
      this.notifications.set(n.id, n);
    }
  }

  async markNotificationRead(id: string, userId: string): Promise<boolean> {
    const existing = this.notifications.get(id);
    if (!existing || existing.userId !== userId) return false;
    this.notifications.set(id, { ...existing, read: true });
    return true;
  }

  async uploadImage(file: Express.Multer.File): Promise<string | undefined> {
    // In Demo Mode, avoid writing to ephemeral local disk; encode small preview as data URL
    const base64 = file.buffer.toString('base64');
    return `data:${file.mimetype};base64,${base64}`;
  }
}

class FirestoreStore implements DataStore {
  private get db() {
    const db = getFirestore();
    if (!db) throw new Error('Firestore is not initialized');
    return db;
  }

  async listReports(): Promise<Report[]> {
    const snap = await this.db.collection('reports').orderBy('createdAt', 'desc').limit(100).get();
    return snap.docs.map((d) => d.data() as Report);
  }

  async getReport(id: string): Promise<Report | null> {
    const doc = await this.db.collection('reports').doc(id).get();
    return doc.exists ? (doc.data() as Report) : null;
  }

  async saveReport(report: Report): Promise<void> {
    await this.db.collection('reports').doc(report.id).set(report);
  }

  async listMatches(): Promise<MatchRecord[]> {
    const snap = await this.db.collection('matches').orderBy('score', 'desc').limit(100).get();
    return snap.docs.map((d) => d.data() as MatchRecord);
  }

  async saveMatches(matches: MatchRecord[]): Promise<void> {
    const batch = this.db.batch();
    for (const m of matches) {
      batch.set(this.db.collection('matches').doc(m.id), m);
    }
    await batch.commit();
  }

  async listClaims(reportId?: string): Promise<ClaimRecord[]> {
    const ref = reportId
      ? this.db.collection('claims').where('reportId', '==', reportId)
      : this.db.collection('claims');
    const snap = await ref.get();
    return snap.docs
      .map((d) => d.data() as ClaimRecord)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getClaim(id: string): Promise<ClaimRecord | null> {
    const doc = await this.db.collection('claims').doc(id).get();
    return doc.exists ? (doc.data() as ClaimRecord) : null;
  }

  async saveClaim(claim: ClaimRecord): Promise<void> {
    await this.db.collection('claims').doc(claim.id).set(claim);
  }

  async listNotifications(userId: string): Promise<NotificationRecord[]> {
    const snap = await this.db
      .collection('notifications')
      .where('userId', '==', userId)
      .get();
    return snap.docs
      .map((d) => d.data() as NotificationRecord)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveNotifications(notifications: NotificationRecord[]): Promise<void> {
    if (notifications.length === 0) return;
    const batch = this.db.batch();
    for (const n of notifications) {
      batch.set(this.db.collection('notifications').doc(n.id), n);
    }
    await batch.commit();
  }

  async markNotificationRead(id: string, userId: string): Promise<boolean> {
    const ref = this.db.collection('notifications').doc(id);
    const doc = await ref.get();
    if (!doc.exists) return false;
    const data = doc.data() as NotificationRecord;
    if (data.userId !== userId) return false;
    await ref.update({ read: true });
    return true;
  }

  async uploadImage(file: Express.Multer.File): Promise<string | undefined> {
    const bucket = getGcsBucket();
    if (!bucket) return undefined;
    const ext = file.mimetype === 'image/png' ? 'png' : file.mimetype === 'image/webp' ? 'webp' : 'jpg';
    const objectName = `traceback-uploads/${randomUUID()}.${ext}`;
    const gcsFile = bucket.file(objectName);
    await gcsFile.save(file.buffer, {
      contentType: file.mimetype,
      resumable: false,
    });
    const [signedUrl] = await gcsFile.getSignedUrl({
      action: 'read',
      expires: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });
    return signedUrl;
  }
}

let cachedDemoStore: InMemoryDemoStore | null = null;
let cachedFirestoreStore: FirestoreStore | null = null;

export function getDataStore(): DataStore {
  const caps = getCapabilities();
  if (caps.mode === 'production' && caps.firestoreConfigured) {
    if (!cachedFirestoreStore) cachedFirestoreStore = new FirestoreStore();
    return cachedFirestoreStore;
  }
  if (!cachedDemoStore) cachedDemoStore = new InMemoryDemoStore();
  return cachedDemoStore;
}

export function createDemoStoreForTests(): DataStore {
  return new InMemoryDemoStore();
}
