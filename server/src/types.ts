export type ReportType = 'lost' | 'found';

export const ITEM_CATEGORIES = [
  'Electronics',
  'Bags & Backpacks',
  'IDs & Keys',
  'Books & Notes',
  'Bottles & Accessories',
  'Clothing',
  'Other',
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const CAMPUS_ZONES = [
  'Main Library',
  'Science & Engineering Hall',
  'Student Union / Cafeteria',
  'Sports & Recreation Center',
  'Lecture Hall Complex',
  'Dormitory / Residence Quad',
  'Transit Stop / Parking',
  'Outdoor Quad / Courtyard',
  'Other Campus Area',
] as const;

export type WorkflowStepName =
  | 'intake'
  | 'match_analysis'
  | 'ownership_check'
  | 'recovery';

export type WorkflowStepStatus = 'pending' | 'completed' | 'skipped' | 'failed';

export interface WorkflowStep {
  step: WorkflowStepName;
  label: string;
  status: WorkflowStepStatus;
  detail: string;
  updatedAt: string;
}

export type ReportStatus = 'open' | 'matched' | 'claimed' | 'recovered';

export interface Report {
  id: string;
  type: ReportType;
  title: string;
  category: ItemCategory;
  description: string;
  locationZone: string;
  eventDateTime: string; // ISO string
  imageUrl?: string;
  imageSummary?: string;
  contactInfo: string; // Private: only exposed to owner or approved claimant
  reporterId: string;
  reporterName: string;
  status: ReportStatus;
  extractedTags: string[];
  verificationQuestions: string[];
  workflow: WorkflowStep[];
  createdAt: string;
  updatedAt: string;
}

export type PublicReport = Omit<Report, 'contactInfo'> & {
  contactInfo?: string; // Included only when authorized
  canViewContact: boolean;
  isOwner: boolean;
};

export interface MatchBreakdown {
  category: number;
  text: number;
  location: number;
  timing: number;
  aiSemantic: number;
}

export interface MatchRecord {
  id: string;
  lostReportId: string;
  foundReportId: string;
  score: number; // 0-100 indicative only
  breakdown: MatchBreakdown;
  reasons: string[];
  disclaimer: string;
  aiAssisted: boolean;
  createdAt: string;
}

export type ClaimStatus = 'pending' | 'approved' | 'rejected';

export interface ClaimRecord {
  id: string;
  reportId: string;
  matchId?: string;
  claimantId: string;
  claimantName: string;
  identifyingDetail: string; // Private: visible only to claimant, report owner, or reviewer
  status: ClaimStatus;
  reviewerNote?: string;
  createdAt: string;
  updatedAt: string;
}

export type NotificationType =
  | 'match'
  | 'claim_submitted'
  | 'claim_approved'
  | 'claim_rejected';

export interface NotificationRecord {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedReportId?: string;
  relatedClaimId?: string;
  read: boolean;
  createdAt: string;
}

export interface AuthUser {
  uid: string;
  name: string;
  email?: string;
  role: 'user' | 'reviewer';
  isDemo: boolean;
}

export interface SystemCapabilities {
  mode: 'demo' | 'production';
  geminiConfigured: boolean;
  firestoreConfigured: boolean;
  firebaseAuthConfigured: boolean;
  gcsConfigured: boolean;
}
