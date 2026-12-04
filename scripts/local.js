"use strict";

const { spawn } = require("node:child_process");

const server = spawn("npx", ["vercel", "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
  shell: process.platform === "win32"
});

server.on("error", (error) => {
  console.error(`Could not start Vercel: ${error.message}`);
  process.exitCode = 1;
});
server.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
