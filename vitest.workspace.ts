import { defineWorkspace } from "vitest/config";

export default defineWorkspace([
  {
    test: {
      name: "simulation",
      root: "./packages/simulation",
      environment: "node",
      include: ["**/*.test.ts"],
    },
  },
  {
    test: {
      name: "protocol",
      root: "./packages/protocol",
      environment: "node",
      include: ["**/*.test.ts"],
    },
  },
  {
    test: {
      name: "levels",
      root: "./packages/levels",
      environment: "node",
      include: ["**/*.test.ts"],
    },
  },
  {
    test: {
      name: "server",
      root: "./apps/server",
      environment: "node",
      include: ["**/*.test.ts"],
    },
  },
]);
