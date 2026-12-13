/* Public defaults: replace names with existing Gmail labels before running. */
const DEFAULT_CONFIG = {
  labels: {
    cars: "Cars", highschool: "High School", college: "College", work: "Work",
    orders: "Orders", payment: "Payments", security: "Account Security", random: "Miscellaneous"
  },
  schoolDomains: [], collegeDomains: [], workDomains: [],
  managerAddresses: [], personalAddresses: [], ownVehiclePatterns: [], ruleOverrides: [],
  limit: 30, maxRuntimeMs: 14000
};
function getConfig() {
  const extra = typeof getPrivateConfig === "function" ? getPrivateConfig() : {};
  return Object.assign({}, DEFAULT_CONFIG, extra, {
    labels: Object.assign({}, DEFAULT_CONFIG.labels, extra.labels || {})
  });
}
if (typeof module !== "undefined") module.exports = { getConfig, DEFAULT_CONFIG };
