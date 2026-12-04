import multer from 'multer';
import env from '../config/env.js';
import { AppError } from '../utils/apiResponse.js';

const MAX_BYTES = env.MAX_UPLOAD_MB * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_BYTES,
    files: 1
  }
});

export function handleEvidenceUpload(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) {
      return next();
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError(`File exceeds maximum allowed size of ${env.MAX_UPLOAD_MB} MB`, {
            statusCode: 413,
            code: 'FILE_TOO_LARGE'
          })
        );
      }
      return next(
        new AppError(`Upload error: ${err.message}`, {
          statusCode: 400,
          code: 'UPLOAD_ERROR'
        })
      );
    }

    return next(err);
  });
}
