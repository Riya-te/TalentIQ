const express = require("express");
const resumeController = require("../controllers/resume.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const { uploadSingleResume } = require("../middleware/upload.middleware");
const { resumeIdParamSchema } = require("../validators/candidate.validator");

const router = express.Router();

router.use(authenticate);

// Candidate upload & current resume metadata (declare /me BEFORE /:resumeId)
router.post(
    "/",
    authorize("candidate"),
    uploadSingleResume,
    resumeController.uploadResume
);
router.get("/me", authorize("candidate"), resumeController.getMyResume);

// Authorized metadata & download (owner candidate OR authorized org recruiter/admin)
router.get(
    "/:resumeId",
    validate({ params: resumeIdParamSchema }),
    resumeController.getResumeMetadata
);
router.get(
    "/:resumeId/download",
    validate({ params: resumeIdParamSchema }),
    resumeController.downloadResume
);

// Candidate delete own unreferenced resume
router.delete(
    "/:resumeId",
    authorize("candidate"),
    validate({ params: resumeIdParamSchema }),
    resumeController.deleteResume
);

module.exports = router;
