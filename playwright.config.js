const { defineConfig } = require("@playwright/test");
const { existsSync } = require("node:fs");
const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
module.exports = defineConfig({
  testDir: "tests",
  testMatch: "*.spec.js",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5188",
    channel: existsSync(edge) ? "msedge" : undefined,
  },
  webServer: [
    {
      command: "node server/index.js",
      env: {
        PORT: "4199",
        AUTOFIX_AGENT: "off",
        AUTOFIX_USAGE_URI: "mongodb://127.0.0.1:27017/autofix_phase4_test",
        AUTOFIX_MAX_HOURLY_RUNS: "5",
        AUTOFIX_MAX_DAILY_RUNS: "10",
        MONGODB_URI: "mongodb://127.0.0.1:27017/autofix_phase4_test",
      },
      url: "http://127.0.0.1:4199/api/health",
      reuseExistingServer: false,
    },
    {
      env: { TEST_API: "http://127.0.0.1:4199" },
      command: "npm run preview -w client",
      url: "http://127.0.0.1:5188",
      reuseExistingServer: false,
    },
  ],
});
