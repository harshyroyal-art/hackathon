export type ReportType = 'lost' | 'found';

export interface WorkflowStep {
  step: 'intake' | 'match_analysis' | 'ownership_check' | 'recovery';
  label: string;
  status: 'pending' | 'completed' | 'skipped' | 'failed';
  detail: string;
  updatedAt: string;
}

export interface PublicReport {
  id: string;
  type: ReportType;
  title: string;
  category: string;
  description: string;
  locationZone: string;
  eventDateTime: string;
  imageUrl?: string;
  imageSummary?: string;
  contactInfo?: string;
  canViewContact: boolean;
  isOwner: boolean;
  reporterId: string;
  reporterName: string;
  status: 'open' | 'matched' | 'claimed' | 'recovered';
  extractedTags: string[];
  verificationQuestions: string[];
  workflow: WorkflowStep[];
  createdAt: string;
  updatedAt: string;
}

export interface MatchRecord {
  id: string;
  lostReportId: string;
  foundReportId: string;
  score: number;
  breakdown: {
    category: number;
    text: number;
    location: number;
    timing: number;
    aiSemantic: number;
  };
  reasons: string[];
  disclaimer: string;
  aiAssisted: boolean;
  createdAt: string;
}

export interface ClaimItem {
  id: string;
  reportId: string;
  matchId?: string;
  claimantId: string;
  claimantName: string;
  identifyingDetail: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewerNote?: string;
  createdAt: string;
  updatedAt: string;
  reportTitle?: string;
  reportType?: ReportType;
  canReview?: boolean;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: 'match' | 'claim_submitted' | 'claim_approved' | 'claim_rejected';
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

export interface MetaResponse {
  categories: string[];
  campusZones: string[];
  capabilities: SystemCapabilities;
  currentUser: AuthUser | null;
  demoUsers: AuthUser[];
}
