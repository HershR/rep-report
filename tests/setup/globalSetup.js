/**
 * Pins the time zone for every test worker (they inherit this process's env),
 * so local-midnight and daylight-saving tests behave the same on every
 * machine and CI runner. America/New_York has DST transitions to test against.
 */
module.exports = function globalSetup() {
  process.env.TZ = "America/New_York";
};
