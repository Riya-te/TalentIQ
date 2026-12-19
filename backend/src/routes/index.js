const express = require("express");
const { sendSuccess } = require("../utils/apiResponse");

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

// Feature routers (auth, jobs, candidates, applications, interviews, analytics)
// will be mounted here in Phases 2–4.

module.exports = router;
