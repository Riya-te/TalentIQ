const express = require("express");
const authController = require("../controllers/auth.controller");
const authenticate = require("../middleware/authenticate");
const validate = require("../middleware/validate");
const csrfProtection = require("../middleware/csrfProtection");
const { createAuthLimiter } = require("../middleware/rateLimiter");
const {
    candidateRegisterSchema,
    recruiterRegisterSchema,
    acceptInvitationSchema,
    loginSchema,
    refreshSchema,
    changePasswordSchema,
    updateProfileSchema
} = require("../validators/auth.validator");

const router = express.Router();
const authLimiter = createAuthLimiter();

// Public registration & login
router.post(
    "/register/candidate",
    authLimiter,
    validate({ body: candidateRegisterSchema }),
    authController.registerCandidate
);
router.post(
    "/register/recruiter",
    authLimiter,
    validate({ body: recruiterRegisterSchema }),
    authController.registerRecruiter
);
router.post(
    "/accept-invitation",
    authLimiter,
    validate({ body: acceptInvitationSchema }),
    authController.acceptInvitation
);
router.post(
    "/login",
    authLimiter,
    validate({ body: loginSchema }),
    authController.login
);

// Cookie-based token lifecycle (CSRF-protected)
router.post(
    "/refresh",
    authLimiter,
    csrfProtection,
    validate({ body: refreshSchema }),
    authController.refresh
);
router.post(
    "/logout",
    csrfProtection,
    authController.logout
);

// Authenticated account management
router.get("/me", authenticate, authController.getMe);
router.patch(
    "/me",
    authenticate,
    validate({ body: updateProfileSchema }),
    authController.updateProfile
);
router.patch(
    "/change-password",
    authLimiter,
    authenticate,
    validate({ body: changePasswordSchema }),
    authController.changePassword
);

module.exports = router;
