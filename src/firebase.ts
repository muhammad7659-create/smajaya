import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export async function ensureAuthPersistence(): Promise<void> {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    try {
      await setPersistence(auth, browserSessionPersistence);
    } catch {
      await setPersistence(auth, inMemoryPersistence);
    }
  }
}

void ensureAuthPersistence();

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export function formatFirebaseAuthError(error: unknown): {
  code: string;
  message: string;
  isPopupIssue: boolean;
  isDomainIssue: boolean;
} {
  const errObj = error as { code?: string; message?: string } | null;
  const code = errObj?.code || '';
  const rawMessage = errObj?.message || (error instanceof Error ? error.message : String(error));

  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return {
      code,
      isPopupIssue: false,
      isDomainIssue: true,
      message: `Domain aplikasi (${host}) belum terdaftar di Authorized Domains Firebase Authentication. Tambahkan "${host}" di Firebase Console → Authentication → Settings → Authorized domains.`,
    };
  }

  if (code === 'auth/popup-blocked') {
    return {
      code,
      isPopupIssue: true,
      isDomainIssue: false,
      message:
        'Jendela popup login Google diblokir oleh peramban atau tampilan sematan. Izinkan popup untuk situs ini, gunakan tombol Login Mode Redirect di bawah, atau buka aplikasi di tab baru.',
    };
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code,
      isPopupIssue: true,
      isDomainIssue: false,
      message:
        'Jendela login Google ditutup sebelum proses masuk selesai. Silakan coba kembali atau buka aplikasi di tab baru.',
    };
  }

  if (code === 'auth/operation-not-allowed') {
    return {
      code,
      isPopupIssue: false,
      isDomainIssue: false,
      message:
        'Metode login Google belum diaktifkan di Firebase Console → Authentication → Sign-in method.',
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      code,
      isPopupIssue: false,
      isDomainIssue: false,
      message:
        'Koneksi jaringan ke layanan Google terganggu. Periksa sambungan internet Anda dan coba lagi.',
    };
  }

  return {
    code: code || 'auth/unknown',
    isPopupIssue: true,
    isDomainIssue: false,
    message: `Gagal masuk dengan akun Google (${code || 'error'}): ${rawMessage}`,
  };
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
