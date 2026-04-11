import { doc, updateDoc, getDoc } from 'firebase/firestore';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import {
  db,
  auth,
  firebaseStorageBucket,
  firebaseAppId,
  firebaseProjectId,
} from '../FirebaseConfig';
import { upsertDegreePlayer } from './degreePlayers';

/** Matches @firebase/storage client requests (see NetworkRequest / makeRequest). */
const FIREBASE_STORAGE_VERSION = 'webjs/12.1.0';

/** Same chunk size as @firebase/storage RESUMABLE_UPLOAD_CHUNK_SIZE initial window. */
const RESUMABLE_CHUNK = 256 * 1024;

/** Common copy-paste mistake: letter "l" instead of digit "1" before "ea7". */
function fixProjectIdTypo(id) {
  if (typeof id !== 'string') return id;
  return id.replace(/university-super-league-dlea7/g, 'university-super-league-d1ea7');
}

/**
 * Default bucket IDs differ by when the project was provisioned (see Firebase Storage FAQs).
 * Uses the same project id string for all fallbacks (projectId typo l vs 1 would otherwise yield dlea7.appspot.com).
 */
function storageBucketCandidates() {
  const pid = fixProjectIdTypo(firebaseProjectId);
  const out = [];
  const add = (b) => {
    const s = typeof b === 'string' ? b.trim() : '';
    if (s && !out.includes(s)) out.push(s);
  };
  add(fixProjectIdTypo(firebaseStorageBucket));
  add(`${pid}.appspot.com`);
  add(`${pid}.firebasestorage.app`);
  return out;
}

function firebaseStorageHeaders(idToken) {
  const h = {
    Authorization: `Firebase ${idToken}`,
    'X-Firebase-Storage-Version': FIREBASE_STORAGE_VERSION,
  };
  if (firebaseAppId) {
    h['X-Firebase-GMPID'] = firebaseAppId;
  }
  return h;
}

/**
 * Public download URL from Storage object metadata (same pattern as SDK download URLs).
 */
function publicUrlFromUploadMetadata(bucket, objectPath, downloadTokens) {
  const enc = encodeURIComponent(objectPath);
  return `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o/${enc}?alt=media&token=${downloadTokens}`;
}

function parseErrorBody(bodyText) {
  try {
    const j = JSON.parse(bodyText);
    return j?.error?.message || j?.error || bodyText;
  } catch {
    return bodyText;
  }
}

function storageHttpError(status, bodyText, bucket, objectPath) {
  const msg = parseErrorBody(bodyText);

  if (status === 404) {
    return new Error(
      `Storage returned 404 (bucket or API path). Tried bucket: "${bucket}". Detail: ${msg}`,
    );
  }
  if (status === 403) {
    return new Error(
      `Storage denied (403): ${msg}. Check Storage rules allow authenticated writes under "${objectPath.split('/')[0]}/".`,
    );
  }
  if (status === 401) {
    return new Error(`Auth rejected for Storage (401): ${msg}. Log out and sign in again.`);
  }
  return new Error(`Storage upload failed (${status}): ${msg}`);
}

/**
 * Completes bytes upload after a successful resumable `start` (session URL + bucket for final URL).
 */
async function resumablePutBytes(sessionUrl, bucket, objectPath, bytes, contentType, idToken) {
  let offset = 0;
  let meta = null;

  while (offset < bytes.byteLength) {
    const end = Math.min(offset + RESUMABLE_CHUNK, bytes.byteLength);
    const chunk = bytes.subarray(offset, end);
    const remainingAfterChunk = bytes.byteLength - end;
    let command;
    if (chunk.byteLength === 0) {
      command = 'finalize';
    } else if (remainingAfterChunk === 0) {
      command = 'upload, finalize';
    } else {
      command = 'upload';
    }

    const putRes = await fetch(sessionUrl, {
      method: 'POST',
      headers: {
        ...firebaseStorageHeaders(idToken),
        'X-Goog-Upload-Command': command,
        'X-Goog-Upload-Offset': String(offset),
      },
      body: chunk,
    });

    const putText = await putRes.text();
    const uploadStatus =
      putRes.headers.get('X-Goog-Upload-Status') ||
      putRes.headers.get('x-goog-upload-status');

    if (!putRes.ok && putRes.status !== 308) {
      throw storageHttpError(putRes.status, putText, bucket, objectPath);
    }

    if (uploadStatus === 'final') {
      try {
        meta = JSON.parse(putText);
      } catch {
        throw new Error('Storage upload finished but response was not valid JSON.');
      }
      break;
    }

    if (uploadStatus === 'active') {
      offset += chunk.byteLength;
      continue;
    }

    if (putRes.status === 308 && command === 'upload') {
      offset += chunk.byteLength;
      continue;
    }

    throw new Error(
      `Unexpected resumable upload status (${uploadStatus || 'none'}, HTTP ${putRes.status}). Body: ${putText.slice(0, 200)}`,
    );
  }

  if (!meta) {
    throw new Error('Storage upload ended without object metadata.');
  }

  const raw = meta?.downloadTokens;
  const token =
    typeof raw === 'string' && raw.length > 0 ? raw.split(',')[0].trim() : null;
  if (!token) {
    throw new Error('Storage upload succeeded but no download token in metadata.');
  }
  return publicUrlFromUploadMetadata(bucket, objectPath, token);
}

/**
 * Firebase Storage resumable protocol — not GCS `uploadType=media`.
 * Auth: `Firebase` + ID token (see addAuthHeader_ in @firebase/storage).
 * Retries alternate default bucket names when the API returns 404 (wrong bucket id).
 */
async function uploadBytesFirebaseResumable(objectPath, bytes, contentType) {
  const user = auth.currentUser;
  if (!user) throw new Error('Not signed in');

  const idToken = await user.getIdToken();
  const candidates = storageBucketCandidates();
  const notFoundDetails = [];

  for (const bucket of candidates) {
    const startUrl = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?name=${encodeURIComponent(objectPath)}`;

    const startBody = JSON.stringify({
      name: objectPath,
      size: bytes.byteLength,
      contentType,
    });

    const startRes = await fetch(startUrl, {
      method: 'POST',
      headers: {
        ...firebaseStorageHeaders(idToken),
        'Content-Type': 'application/json; charset=utf-8',
        'X-Goog-Upload-Protocol': 'resumable',
        'X-Goog-Upload-Command': 'start',
        'X-Goog-Upload-Header-Content-Length': String(bytes.byteLength),
        'X-Goog-Upload-Header-Content-Type': contentType,
      },
      body: startBody,
    });

    const startText = await startRes.text();

    if (!startRes.ok) {
      if (startRes.status === 404) {
        notFoundDetails.push(`"${bucket}": ${parseErrorBody(startText)}`);
        continue;
      }
      throw storageHttpError(startRes.status, startText, bucket, objectPath);
    }

    const sessionUrl =
      startRes.headers.get('X-Goog-Upload-URL') ||
      startRes.headers.get('x-goog-upload-url');
    if (!sessionUrl) {
      throw new Error('Storage resumable start did not return X-Goog-Upload-URL.');
    }

    return resumablePutBytes(sessionUrl, bucket, objectPath, bytes, contentType, idToken);
  }

  throw new Error(
    `Firebase Storage returned 404 for every bucket ID tried (${candidates.join(', ')}). ` +
      `Server said: ${notFoundDetails.join(' | ')}. ` +
      `That almost always means no default bucket exists yet (not a wrong character in the app — project id should be ${fixProjectIdTypo(firebaseProjectId)}). ` +
      `Fix: (1) Firebase Console → Build → Storage → Get started — finish the wizard (region, rules) until the Files tab works. ` +
      `(2) Google Cloud Console → Cloud Storage → Buckets — confirm you see a bucket; its name should match storageBucket in FirebaseConfig.js. ` +
      `(3) If the bucket name differs, copy it from Project settings → Your apps → storageBucket. ` +
      `Blaze plan may be required for default bucket creation on some accounts.`,
  );
}

/** Decode base64 to bytes without Blob. */
function base64ToUint8Array(b64) {
  const clean = String(b64).replace(/\s/g, '');
  if (typeof globalThis.atob !== 'function') {
    throw new Error('Base64 decode is not available in this runtime.');
  }
  const binary = globalThis.atob(clean);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Logs the exact error for Metro / device logs (message, code, stack, raw object).
 * Does not change upload behavior; safe to call from UI catch blocks.
 *
 * @param {unknown} err
 * @param {Record<string, unknown>} [meta]
 */
export function logPlayerPhotoUploadFailure(err, meta = {}) {
  const snapshot = {
    ...meta,
    errorMessage: err && typeof err === 'object' && 'message' in err ? err.message : undefined,
    errorName: err && typeof err === 'object' && 'name' in err ? err.name : undefined,
    errorCode: err && typeof err === 'object' && 'code' in err ? err.code : undefined,
    stack: err && typeof err === 'object' && 'stack' in err ? err.stack : undefined,
    asString: String(err),
  };
  console.error('[playerPhotoUpload] FAILED', snapshot);
  console.error('[playerPhotoUpload] FAILED raw error:', err);
}

/**
 * Uploads an image to Storage and saves `photoURL` on the player document.
 *
 * @param {string} playerId Firestore Players doc id
 * @param {string} localUri Image URI from expo-image-picker
 * @param {{ fixFrontCameraMirror?: boolean }} [options]
 */
export async function uploadPlayerProfilePhoto(playerId, localUri, options = {}) {
  try {
    if (!playerId || !localUri) {
      throw new Error('Missing player or image');
    }
    if (!auth.currentUser) {
      throw new Error('You must be signed in to upload photos. Log in again and retry.');
    }

    let uriToUpload = localUri;

    if (options.fixFrontCameraMirror) {
      const manipulated = await ImageManipulator.manipulateAsync(
        localUri,
        [{ flip: ImageManipulator.FlipType.Horizontal }],
        { compress: 0.88, format: ImageManipulator.SaveFormat.JPEG },
      );
      uriToUpload = manipulated.uri;
    } else {
      const normalized = await ImageManipulator.manipulateAsync(
        localUri,
        [],
        { compress: 0.88, format: ImageManipulator.SaveFormat.JPEG },
      );
      uriToUpload = normalized.uri;
    }

    const base64 = await FileSystem.readAsStringAsync(uriToUpload, {
      encoding: 'base64',
    });

    if (!base64 || base64.length < 50) {
      throw new Error('Could not read image data. Try another photo.');
    }

    const objectPath = `players/${playerId}/profile.jpg`;
    const bytes = base64ToUint8Array(base64);

    const photoURL = await uploadBytesFirebaseResumable(objectPath, bytes, 'image/jpeg');

    await updateDoc(doc(db, 'Players', playerId), {
      photoURL,
      photoUpdatedAt: new Date().toISOString(),
    });

    const snap = await getDoc(doc(db, 'Players', playerId));
    if (snap.exists()) {
      await upsertDegreePlayer(playerId, { id: playerId, ...snap.data() });
    }

    return photoURL;
  } catch (err) {
    logPlayerPhotoUploadFailure(err, {
      step: 'uploadPlayerProfilePhoto',
      playerId,
      fixFrontCameraMirror: !!options.fixFrontCameraMirror,
    });
    throw err;
  }
}
