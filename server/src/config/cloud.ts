import { GoogleGenAI } from '@google/genai';
import admin from 'firebase-admin';
import { SystemCapabilities } from '../types.js';

let initialized = false;
let firestoreDb: admin.firestore.Firestore | null = null;
let firebaseAuth: admin.auth.Auth | null = null;
let gcsBucket: ReturnType<admin.storage.Storage['bucket']> | null = null;
let geminiClient: GoogleGenAI | null = null;

function parseServiceAccount(): admin.ServiceAccount | undefined {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as admin.ServiceAccount;
  } catch {
    console.warn('[cloud] FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON; ignoring.');
    return undefined;
  }
}

export function initCloudServices(): void {
  if (initialized) return;
  initialized = true;

  const forceDemo = process.env.DEMO_MODE === 'true';
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const serviceAccount = parseServiceAccount();
  const gcsBucketName = process.env.GCS_BUCKET_NAME?.trim();

  if (!forceDemo && (projectId || serviceAccount || process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
    try {
      if (admin.apps.length === 0) {
        if (serviceAccount) {
          admin.initializeApp({
            credential: admin.credential.cert(serviceAccount),
            projectId: projectId || serviceAccount.projectId,
            storageBucket: gcsBucketName || undefined,
          });
        } else {
          admin.initializeApp({
            credential: admin.credential.applicationDefault(),
            projectId: projectId || undefined,
            storageBucket: gcsBucketName || undefined,
          });
        }
      }
      firestoreDb = admin.firestore();
      firebaseAuth = admin.auth();
      if (gcsBucketName) {
        gcsBucket = admin.storage().bucket(gcsBucketName);
      }
      console.info('[cloud] Firebase Admin initialized (Firestore & Auth active).');
    } catch (err) {
      console.warn(
        '[cloud] Firebase initialization failed; falling back to Demo Mode:',
        err instanceof Error ? err.message : 'Unknown error',
      );
      firestoreDb = null;
      firebaseAuth = null;
      gcsBucket = null;
    }
  } else {
    console.info('[cloud] Running in Demo Mode (in-memory store, no cloud credentials required).');
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    try {
      geminiClient = new GoogleGenAI({ apiKey: geminiKey });
      console.info('[cloud] Gemini API client configured.');
    } catch (err) {
      console.warn(
        '[cloud] Gemini API client failed to initialize:',
        err instanceof Error ? err.message : 'Unknown error',
      );
      geminiClient = null;
    }
  }
}

export function getFirestore(): admin.firestore.Firestore | null {
  return firestoreDb;
}

export function getFirebaseAuth(): admin.auth.Auth | null {
  return firebaseAuth;
}

export function getGcsBucket(): ReturnType<admin.storage.Storage['bucket']> | null {
  return gcsBucket;
}

export function getGeminiClient(): GoogleGenAI | null {
  return geminiClient;
}

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
}

export function getCapabilities(): SystemCapabilities {
  const isProd = Boolean(firestoreDb && firebaseAuth && process.env.DEMO_MODE !== 'true');
  return {
    mode: isProd ? 'production' : 'demo',
    geminiConfigured: Boolean(geminiClient),
    firestoreConfigured: Boolean(firestoreDb),
    firebaseAuthConfigured: Boolean(firebaseAuth),
    gcsConfigured: Boolean(gcsBucket),
  };
}
