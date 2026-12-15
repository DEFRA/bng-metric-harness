import { describe, expect, it, vi } from "vitest";
import {
  childEnvFor,
  devOptions,
  optionLabel,
} from "../../scripts/dev-env.mjs";

const BASE = { PATH: "/bin", OIDC_CLIENT_ID: "ambient" };

describe("the environment npm run dev gives both apps", () => {
  it("is the ambient environment without --b2c", () => {
    const loadB2cEnv = vi.fn(() => ({ OIDC_CLIENT_ID: "from-file" }));
    expect(childEnvFor(devOptions(["all"]), BASE, loadB2cEnv)).toEqual(BASE);
    expect(loadB2cEnv).not.toHaveBeenCalled();
  });

  it("reads the B2C .env with --b2c, and the file wins over the ambient env", () => {
    const env = childEnvFor(devOptions(["--b2c"]), BASE, () => ({
      OIDC_CLIENT_ID: "from-file",
    }));
    expect(env).toEqual({ ...BASE, OIDC_CLIENT_ID: "from-file" });
  });

  it("names the options in force in the banner", () => {
    expect(optionLabel(devOptions([]))).toBe("");
    expect(optionLabel(devOptions(["--b2c"]))).toBe(" [B2C]");
  });
});
