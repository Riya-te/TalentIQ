const authService = require("../services/auth.service");
const { sendSuccess, sendCreated } = require("../utils/apiResponse");
const {
    REFRESH_COOKIE_NAME,
    setRefreshCookie,
    clearRefreshCookie
} = require("../utils/tokens");

async function registerCandidate(req, res) {
    const { user, organization, accessToken, refresh } = await authService.registerCandidate(req.body);
    setRefreshCookie(res, refresh.token, refresh.maxAgeMs);

    return sendCreated(
        res,
        { user, organization, accessToken },
        "Candidate account registered successfully"
    );
}

async function registerRecruiter(req, res) {
    const { user, organization, accessToken, refresh } =
        await authService.registerRecruiterWithOrganization(req.body);
    setRefreshCookie(res, refresh.token, refresh.maxAgeMs);

    return sendCreated(
        res,
        { user, organization, accessToken },
        "Organization and admin account created successfully"
    );
}

async function acceptInvitation(req, res) {
    const { user, organization, accessToken, refresh } = await authService.acceptInvitation(req.body);
    setRefreshCookie(res, refresh.token, refresh.maxAgeMs);

    return sendCreated(
        res,
        { user, organization, accessToken },
        "Invitation accepted successfully"
    );
}

async function login(req, res) {
    const { user, organization, accessToken, refresh } = await authService.login(req.body);
    setRefreshCookie(res, refresh.token, refresh.maxAgeMs);

    return sendSuccess(res, {
        statusCode: 200,
        message: "Login successful",
        data: { user, organization, accessToken }
    });
}

async function refresh(req, res) {
    const rawRefreshToken =
        (req.cookies && req.cookies[REFRESH_COOKIE_NAME]) || req.body?.refreshToken;

    try {
        const result = await authService.refreshSession(rawRefreshToken);
        setRefreshCookie(res, result.refresh.token, result.refresh.maxAgeMs);

        return sendSuccess(res, {
            statusCode: 200,
            message: "Token refreshed",
            data: {
                user: result.user,
                organization: result.organization,
                accessToken: result.accessToken
            }
        });
    } catch (err) {
        clearRefreshCookie(res);
        throw err;
    }
}

async function logout(req, res) {
    const rawRefreshToken = req.cookies && req.cookies[REFRESH_COOKIE_NAME];
    await authService.logout({ rawRefreshToken });
    clearRefreshCookie(res);

    return sendSuccess(res, {
        statusCode: 200,
        message: "Logged out successfully"
    });
}

async function getMe(req, res) {
    const data = await authService.getMe(req.user, req.organization || null);
    return sendSuccess(res, {
        statusCode: 200,
        data
    });
}

async function updateProfile(req, res) {
    const user = await authService.updateProfile(req.user, req.body);
    return sendSuccess(res, {
        statusCode: 200,
        message: "Profile updated successfully",
        data: { user }
    });
}

async function changePassword(req, res) {
    const { user, accessToken, refresh } = await authService.changePassword(req.user, req.body);
    setRefreshCookie(res, refresh.token, refresh.maxAgeMs);

    return sendSuccess(res, {
        statusCode: 200,
        message: "Password changed successfully. Previous sessions have been revoked.",
        data: { user, accessToken }
    });
}

module.exports = {
    registerCandidate,
    registerRecruiter,
    acceptInvitation,
    login,
    refresh,
    logout,
    getMe,
    updateProfile,
    changePassword
};
