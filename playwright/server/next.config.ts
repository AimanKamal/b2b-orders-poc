import config from "../../next.config";

// The managed server has its own generated project directory.
const serverConfig = {
  ...config,
  agentRules: false,
  experimental: { ...config.experimental, agentUpgrade: false, agentFeedback: false },
};

export default serverConfig;
