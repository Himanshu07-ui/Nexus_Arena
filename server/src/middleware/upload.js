import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAX_MB = Number(process.env.MAX_EVIDENCE_SIZE_MB || 5);
export const MAX_FILE_BYTES = MAX_MB * 1024 * 1024;

export function getEvidenceStorageDir() {
  const configured = process.env.EVIDENCE_STORAGE_DIR;
  const dir = configured
    ? path.resolve(__dirname, '../../', configured)
    : path.resolve(__dirname, '../../storage/private/evidence');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const ALLOWED_MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function hasValidImageSignature(buffer, mimeType) {
  if (!buffer || buffer.length < 12) return false;
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export const evidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_BYTES,
    files: 4,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TO_EXT[file.mimetype]) {
      return cb(new Error('Only JPG, JPEG, PNG, and WEBP image files are permitted.'));
    }
    cb(null, true);
  },
});

export function persistPrivateEvidenceFile(file) {
  const ext = ALLOWED_MIME_TO_EXT[file.mimetype];
  if (!ext || !hasValidImageSignature(file.buffer, file.mimetype)) {
    const err = new Error(
      `Invalid or corrupted image file "${file.originalname}". Only genuine JPG, PNG, or WEBP files are accepted.`
    );
    err.status = 400;
    throw err;
  }
  const dir = getEvidenceStorageDir();
  const storageKey = `${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(dir, storageKey);
  fs.writeFileSync(fullPath, file.buffer);
  return {
    storageKey,
    originalFilename: path.basename(file.originalname).slice(0, 120),
    mimeType: file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype,
    fileSize: file.size,
  };
}
