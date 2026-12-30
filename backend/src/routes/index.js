const express = require("express");
const { sendSuccess } = require("../utils/apiResponse");
const authRoutes = require("./auth.routes");
const organizationRoutes = require("./organization.routes");
const jobRoutes = require("./job.routes");
const candidateRoutes = require("./candidate.routes");
const resumeRoutes = require("./resume.routes");
const applicationRoutes = require("./application.routes");
const intelligenceRoutes = require("./intelligence.routes");
const chatRoutes = require("./chat.routes");
const studyPlannerRoutes = require("./studyPlanner.routes");
const recruiterIntelligenceRoutes = require("./recruiterIntelligence.routes");
const notificationRoutes = require("./notification.routes");
const paymentRoutes = require("./payment.routes");
const superAdminRoutes = require("./superAdmin.routes");
const assessmentRoutes = require("./assessment.routes");
const orgAssessmentRoutes = require("./orgAssessment.routes");
const recruiterAssessmentRoutes = require("./recruiterAssessment.routes");
const interviewRoutes = require("./interview.routes");
const reportsController = require("../controllers/reports.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");

const router = express.Router();

router.get("/", (_req, res) => {
    return sendSuccess(res, {
        statusCode: 200,
        message: "TalentIQ API v1",
        data: {
            version: "v1"
        }
    });
});

router.use("/auth", authRoutes);
router.use("/organization", organizationRoutes);
router.use("/jobs", jobRoutes);
router.use("/candidates", candidateRoutes);
router.use("/resumes", resumeRoutes);
router.use("/applications", applicationRoutes);
router.use("/intelligence", intelligenceRoutes);
router.use("/chat", chatRoutes);
router.use("/study-planner", studyPlannerRoutes);
router.use("/recruiter/intelligence", recruiterIntelligenceRoutes);
router.use("/notifications", notificationRoutes);
router.use("/payments", paymentRoutes);
router.use("/assessments", assessmentRoutes);
router.use("/organization/assessments", orgAssessmentRoutes);
router.use("/recruiter/assessments", recruiterAssessmentRoutes);
router.get("/recruiter/reports", authenticate, authorize("recruiter", "admin"), reportsController.getRecruiterReport);
router.use("/interviews", interviewRoutes);
router.use("/super-admin", superAdminRoutes);

// Additional feature routers (interviews, analytics, assistant)
// will be mounted here in Phases 4–8.

module.exports = router;
