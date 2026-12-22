const express = require("express");
const studyPlannerController = require("../controllers/studyPlanner.controller");
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const validate = require("../middleware/validate");
const {
    createTopicSchema,
    updateTopicSchema,
    topicIdParamSchema,
    listTopicsQuerySchema
} = require("../validators/studyPlanner.validator");

const router = express.Router();

// All Study Planner endpoints require an authenticated candidate account.
// No Gemini / LLM calls are made by any route in this router.
router.use(authenticate, authorize("candidate"));

router.get(
    "/topics",
    validate({ query: listTopicsQuerySchema }),
    studyPlannerController.listTopics
);

router.post(
    "/topics",
    validate({ body: createTopicSchema }),
    studyPlannerController.createTopic
);

router.patch(
    "/topics/:topicId",
    validate({ params: topicIdParamSchema, body: updateTopicSchema }),
    studyPlannerController.updateTopic
);

router.delete(
    "/topics/:topicId",
    validate({ params: topicIdParamSchema }),
    studyPlannerController.deleteTopic
);

module.exports = router;
