/**
 * The environment `npm run dev` gives the frontend and backend.
 *
 * Split out of `dev.mjs` so the choices it makes can be tested without
 * starting either app.
 */

/** The dev options in `args`: `--b2c`. */
export function devOptions(args) {
  return {
    b2c: args.includes("--b2c"),
  };
}

/**
 * The environment both apps start with: the ambient one, then the B2C values
 * from the shared .env when `--b2c` is given (the file wins over the ambient
 * env). Nothing inherited is removed.
 *
 * @param {{ b2c: boolean }} options
 * @param {NodeJS.ProcessEnv} baseEnv
 * @param {() => Record<string, string>} loadB2cEnv  read only with --b2c
 */
export function childEnvFor(options, baseEnv, loadB2cEnv) {
  return { ...baseEnv, ...(options.b2c ? loadB2cEnv() : {}) };
}

/** A banner suffix naming the options in force, e.g. " [B2C]". */
export function optionLabel(options) {
  return options.b2c ? " [B2C]" : "";
}
