const express = require("express");
const candidateController = require("../controllers/candidate.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
    candidateIdParamSchema,
    updateCandidateProfileSchema
} = require("../validators/candidate.validator");

const router = express.Router();

router.use(authenticate);

// Candidate self-profile endpoints (must be declared BEFORE /:candidateId)
router.get("/me", authorize("candidate"), candidateController.getMyProfile);
router.patch(
    "/me",
    authorize("candidate"),
    validate({ body: updateCandidateProfileSchema }),
    candidateController.updateMyProfile
);

// Authorized recruiter / admin access only (scoped via org applications)
router.get(
    "/:candidateId",
    authorize("admin", "recruiter"),
    validate({ params: candidateIdParamSchema }),
    candidateController.getCandidateForRecruiter
);
router.get(
    "/:candidateId/profile",
    authorize("admin", "recruiter"),
    validate({ params: candidateIdParamSchema }),
    candidateController.getCandidateForRecruiter
);

module.exports = router;
