/** @type {import('jest').Config} */
module.exports = {
    testEnvironment: "node",
    testMatch: ["**/tests/**/*.test.js"],
    clearMocks: true,
    restoreMocks: true,
    verbose: true,
    forceExit: false,
    collectCoverageFrom: [
        "src/**/*.js",
        "!src/server.js"
    ]
};
