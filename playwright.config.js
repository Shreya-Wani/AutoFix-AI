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
  webServer: {
    command: "npm run preview -w client",
    url: "http://127.0.0.1:5188",
    reuseExistingServer: false,
  },
});
