/**
 * Deterministic preview-label controller shared by the composite action and tests.
 * This module only computes outputs; it never calls GitHub or deployment APIs.
 */
import { pathToFileURL } from "node:url";

export function calculatePreviewActions({ envLabel, labels, open }) {
  if (typeof envLabel !== "string") {
    throw new TypeError("env-label must be a string");
  }
  if (!Array.isArray(labels) || !labels.every((label) => typeof label === "string")) {
    throw new TypeError("labels must be a JSON array of strings");
  }
  if (typeof open !== "boolean") {
    throw new TypeError("open must be a boolean");
  }

  const entries = envLabel
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const separator = line.indexOf(":");
      if (separator <= 0) {
        throw new Error("Invalid env-label mapping: " + line);
      }
      const environment = line.slice(0, separator).trim();
      const label = line.slice(separator + 1).trim();
      if (!environment || !label) {
        throw new Error("environment names and labels must be non-empty strings");
      }
      return [environment, label];
    });

  const environments = new Set();
  const requiredLabels = new Set();
  for (const [environment, label] of entries) {
    if (environments.has(environment)) {
      throw new Error("Duplicate environment: " + environment);
    }
    if (requiredLabels.has(label)) {
      throw new Error("Duplicate preview label: " + label);
    }
    environments.add(environment);
    requiredLabels.add(label);
  }

  const labelsEnv = Object.fromEntries(
    entries.map(([environment, label]) => [label, environment]),
  );
  const deploy = open
    ? entries
        .filter(([, label]) => labels.includes(label))
        .map(([environment]) => environment)
    : [];
  const destroy = open
    ? entries
        .filter(([, label]) => !labels.includes(label))
        .map(([environment]) => environment)
    : entries
        .filter(([, label]) => labels.includes(label))
        .map(([environment]) => environment);

  return {
    labels_env: JSON.stringify(labelsEnv),
    deploy_envs: JSON.stringify(deploy),
    destroy_envs: JSON.stringify(destroy),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const fs = await import("node:fs");
  const rawOpen = process.env.PR_OPEN;
  if (!["true", "false"].includes(rawOpen)) {
    throw new Error("open must be true or false");
  }
  const outputs = calculatePreviewActions({
    envLabel: process.env.ENV_LABEL ?? "",
    labels: JSON.parse(process.env.PR_LABELS ?? "[]"),
    open: rawOpen === "true",
  });
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) {
    throw new Error("GITHUB_OUTPUT is required");
  }
  fs.appendFileSync(
    outputPath,
    Object.entries(outputs)
      .map(([key, value]) => `${key}=${value}`)
      .join("\n") + "\n",
  );
}
