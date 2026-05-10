import * as admin from 'firebase-admin';
import { env } from '../../config/env';
import { logger } from '../../config/logger';

let firebaseApp: admin.app.App | null = null;

export const initFirebase = (): void => {
  if (firebaseApp) return;

  try {
    firebaseApp = admin.initializeApp({
      credential: admin.credential.cert({
        projectId: env.FIREBASE_PROJECT_ID,
        privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
      }),
    });
    logger.info('✅ Firebase Admin SDK initialized');
  } catch (error) {
    logger.error('❌ Firebase initialization failed:', error);
    if (env.NODE_ENV === 'production') throw error;
    logger.warn('⚠️  Firebase disabled — running without Firebase in dev mode. Auth endpoints requiring Firebase will return 503.');
  }
};

export const verifyFirebaseToken = async (
  idToken: string
): Promise<admin.auth.DecodedIdToken> => {
  if (!firebaseApp) initFirebase();
  if (!firebaseApp) throw new Error('Firebase is not initialized (check FIREBASE_* env vars)');
  return admin.auth().verifyIdToken(idToken, true);
};

export const getFirebaseUser = async (
  uid: string
): Promise<admin.auth.UserRecord> => {
  if (!firebaseApp) initFirebase();
  if (!firebaseApp) throw new Error('Firebase is not initialized (check FIREBASE_* env vars)');
  return admin.auth().getUser(uid);
};

export const revokeFirebaseTokens = async (uid: string): Promise<void> => {
  if (!firebaseApp) initFirebase();
  if (!firebaseApp) throw new Error('Firebase is not initialized (check FIREBASE_* env vars)');
  await admin.auth().revokeRefreshTokens(uid);
};

export const createFirebaseCustomToken = async (
  uid: string,
  claims?: Record<string, unknown>
): Promise<string> => {
  if (!firebaseApp) initFirebase();
  if (!firebaseApp) throw new Error('Firebase is not initialized (check FIREBASE_* env vars)');
  return admin.auth().createCustomToken(uid, claims);
};
