const { canonicalizeSkill } = require("../data/targetRoles");

function uniqueCanonicalSkills(list = []) {
    const seen = new Set();
    const out = [];
    for (const raw of list) {
        const canonical = canonicalizeSkill(raw);
        if (!canonical) continue;
        const key = canonical.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(canonical);
    }
    return out;
}

/**
 * Compares resume-extracted skills (plus optional candidate profile skills)
 * against a target role's required and preferred skills.
 *
 * Explicitly distinguishes "not found in resume" from a confirmed knowledge gap.
 */
function computeSkillGapAnalysis({
    extractedSkills = [],
    profileSkills = [],
    requiredSkills = [],
    preferredSkills = [],
    roleTitle = "Target Role"
}) {
    const resumeList = uniqueCanonicalSkills(extractedSkills);
    const profileList = uniqueCanonicalSkills(profileSkills);
    const resumeSet = new Set(resumeList.map((s) => s.toLowerCase()));
    const profileSet = new Set(profileList.map((s) => s.toLowerCase()));

    const required = uniqueCanonicalSkills(requiredSkills);
    const preferredRaw = uniqueCanonicalSkills(preferredSkills);
    const requiredSet = new Set(required.map((s) => s.toLowerCase()));
    const preferred = preferredRaw.filter((s) => !requiredSet.has(s.toLowerCase()));

    const matchedSkills = [];
    const missingRequiredSkills = [];
    const missingPreferredSkills = [];
    const potentialKnowledgeGaps = [];
    const learningPriorities = [];

    for (const skill of required) {
        const key = skill.toLowerCase();
        const inResume = resumeSet.has(key);
        const inProfile = profileSet.has(key);

        if (inResume || inProfile) {
            const evidenceSource = inResume && inProfile ? "both" : inResume ? "parsed_resume" : "candidate_profile";
            const sourceDesc =
                evidenceSource === "both"
                    ? "both your uploaded resume and your TalentIQ profile"
                    : evidenceSource === "parsed_resume"
                        ? "your uploaded resume text"
                        : "your saved TalentIQ profile (consider highlighting it on your resume too)";

            matchedSkills.push({
                skill,
                type: "required",
                evidenceStatus: "found_in_resume",
                evidenceSource,
                explanation: `${skill} is a required skill for ${roleTitle} and was matched from ${sourceDesc}.`
            });
        } else {
            const explanation = `${skill} is listed as a required skill for ${roleTitle}, but it was not found in your resume or profile. This does not mean you lack this skill—verify whether you have experience to add, or review fundamentals to close any gap.`;
            const learningObjective = `Build practical fluency in ${skill} and demonstrate it in a project or resume bullet relevant to ${roleTitle}.`;

            missingRequiredSkills.push({
                skill,
                type: "required",
                priority: "high",
                evidenceStatus: "not_found_in_resume",
                explanation,
                learningObjective
            });

            potentialKnowledgeGaps.push(
                `${skill} (required for ${roleTitle} — not found in resume)`
            );

            learningPriorities.push({
                skill,
                priority: "high",
                reason: `Required core skill for ${roleTitle} with no evidence detected in the current resume.`
            });
        }
    }

    for (const skill of preferred) {
        const key = skill.toLowerCase();
        const inResume = resumeSet.has(key);
        const inProfile = profileSet.has(key);

        if (inResume || inProfile) {
            const evidenceSource = inResume && inProfile ? "both" : inResume ? "parsed_resume" : "candidate_profile";
            matchedSkills.push({
                skill,
                type: "preferred",
                evidenceStatus: "found_in_resume",
                evidenceSource,
                explanation: `${skill} is a preferred skill for ${roleTitle} and strengthens your resume evidence.`
            });
        } else {
            const explanation = `${skill} is a preferred (nice-to-have) skill for ${roleTitle}, and it was not found in your resume. If you already know ${skill}, add concrete evidence; otherwise treat it as a secondary upskilling topic.`;
            const learningObjective = `Learn core ${skill} concepts and understand how it supports production ${roleTitle} workflows.`;

            missingPreferredSkills.push({
                skill,
                type: "preferred",
                priority: "medium",
                evidenceStatus: "not_found_in_resume",
                explanation,
                learningObjective
            });

            potentialKnowledgeGaps.push(
                `${skill} (preferred for ${roleTitle} — not found in resume)`
            );

            learningPriorities.push({
                skill,
                priority: "medium",
                reason: `Preferred skill that can differentiate your application for ${roleTitle}.`
            });
        }
    }

    const reqMatched = matchedSkills.filter((m) => m.type === "required").length;
    const prefMatched = matchedSkills.filter((m) => m.type === "preferred").length;
    const reqPct = required.length > 0 ? Math.round((reqMatched / required.length) * 100) : 100;
    const prefPct = preferred.length > 0 ? Math.round((prefMatched / preferred.length) * 100) : 100;

    let matchScore;
    if (required.length > 0 && preferred.length > 0) {
        matchScore = Math.round(reqPct * 0.75 + prefPct * 0.25);
    } else if (required.length > 0) {
        matchScore = reqPct;
    } else if (preferred.length > 0) {
        matchScore = prefPct;
    } else {
        matchScore = 0;
    }

    const summaryNote =
        "This score measures resume-evidence overlap against listed role skills (75% required, 25% preferred). " +
        "A skill marked \"not found in resume\" does NOT confirm you do not know it—it only indicates no matching evidence was detected in the uploaded file or profile.";

    return {
        matchScore,
        requiredCoverage: {
            matched: reqMatched,
            total: required.length,
            percentage: reqPct
        },
        preferredCoverage: {
            matched: prefMatched,
            total: preferred.length,
            percentage: prefPct
        },
        matchedSkills,
        missingRequiredSkills,
        missingPreferredSkills,
        potentialKnowledgeGaps,
        learningPriorities,
        summaryNote
    };
}

module.exports = {
    computeSkillGapAnalysis,
    uniqueCanonicalSkills
};
