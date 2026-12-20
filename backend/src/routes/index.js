const express = require("express");
const { sendSuccess } = require("../utils/apiResponse");
const authRoutes = require("./auth.routes");
const organizationRoutes = require("./organization.routes");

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

// Additional feature routers (jobs, candidates, applications, interviews, analytics, assistant)
// will be mounted here in Phases 3–8.

module.exports = router;
