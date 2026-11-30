import { describe, expect, it } from "vitest";
import { calculatePreviewActions } from "../scripts/preview-environment-controller.mjs";

describe("preview environment controller", () => {
  const envLabel = "preview: deploy\nstaging: stage";

  it("deploys only environments whose labels are present on an open PR", () => {
    const result = calculatePreviewActions({
      envLabel,
      labels: ["deploy"],
      open: true,
    });

    expect(JSON.parse(result.labels_env)).toEqual({
      deploy: "preview",
      stage: "staging",
    });
    expect(JSON.parse(result.deploy_envs)).toEqual(["preview"]);
    expect(JSON.parse(result.destroy_envs)).toEqual(["staging"]);
  });

  it("destroys matching environments when a PR is closed", () => {
    const result = calculatePreviewActions({
      envLabel,
      labels: ["deploy"],
      open: false,
    });

    expect(JSON.parse(result.deploy_envs)).toEqual([]);
    expect(JSON.parse(result.destroy_envs)).toEqual(["preview"]);
  });

  it("rejects malformed labels and non-boolean lifecycle state", () => {
    expect(() =>
      calculatePreviewActions({ envLabel, labels: ["deploy", 1], open: true }),
    ).toThrow("labels must be a JSON array of strings");
    expect(() =>
      calculatePreviewActions({ envLabel, labels: [], open: "true" }),
    ).toThrow("open must be a boolean");
  });

  it("rejects ambiguous duplicate mappings", () => {
    expect(() =>
      calculatePreviewActions({
        envLabel: "preview: deploy\nstaging: deploy",
        labels: ["deploy"],
        open: true,
      }),
    ).toThrow("Duplicate preview label");
  });
});
