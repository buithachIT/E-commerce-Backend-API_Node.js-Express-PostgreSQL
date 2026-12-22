/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: "node",
  testMatch: ["**/tests/**/*.test.js"],
  clearMocks: true,
  verbose: true,
  // Count untested files too, so the coverage number is honest
  collectCoverageFrom: ["src/{auth,core,helpers,services,models}/**/*.js"],
};
