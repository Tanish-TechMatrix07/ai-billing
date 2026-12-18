/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS bootstrap must set SWC flags before loading Next. */
// Windows Application Control can block the native SWC binding.
if (process.platform === "win32") {
  process.env.NEXT_TEST_WASM_DIR = require("node:path").dirname(require.resolve("@next/swc-wasm-nodejs"));
  process.env.NEXT_TEST_WASM = "1";
}
require("next/dist/bin/next");
