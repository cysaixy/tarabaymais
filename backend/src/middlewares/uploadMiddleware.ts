import { RequestHandler } from "express";
import multer from "multer";
import { ApiError } from "../utils/ApiError";
import { assertAllowedType, MAX_DOCUMENT_BYTES } from "../lib/knowledge/documentInput";

const storage = multer.memoryStorage();

export const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed"));
    }
  },
});

const documentUpload = multer({
  storage,
  defParamCharset: "utf8", // keeps ñ in file names readable
  limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1, fields: 10, fieldSize: 8 * 1024 },
  fileFilter: (_req, file, cb) => {
    try {
      assertAllowedType(file.originalname, file.mimetype);
      cb(null, true);
    } catch (error) {
      cb(error as Error);
    }
  },
}).single("file");

/** One knowledge-base document (PDF, DOCX, TXT or MD, up to 20 MB) in the "file" field. */
export const uploadDocument: RequestHandler = (req, res, next) => {
  documentUpload(req, res, (error: unknown) => {
    if (!(error instanceof multer.MulterError)) return next(error);
    if (error.code === "LIMIT_FILE_SIZE") {
      return next(
        new ApiError(413, "Masyadong malaki ang dokumento. Hanggang 20 MB lamang ang puwede.", {
          code: "FILE_TOO_LARGE",
        }),
      );
    }
    next(ApiError.badRequest("Hindi tama ang pagkakapadala ng dokumento.", { code: error.code }));
  });
};
