import config from "../../next.config";

// The managed server has its own generated project directory.
const serverConfig = {
  ...config,
  // Keep the Next.js toolbar out of the application keyboard tab order.
  devIndicators: false as const,
  agentRules: false,
  experimental: { ...config.experimental, agentUpgrade: false, agentFeedback: false },
};

export default serverConfig;
