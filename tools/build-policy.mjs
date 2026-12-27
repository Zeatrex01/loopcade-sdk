// Shared by the local ZIP check, build API and Loopcade Kit. Keep browser and Node compatible.
export const MAX_WEB_FILES = 1000;
const credential = /(?:mg|lcs)_[a-f0-9]{64}|lcv_[a-f0-9]{32}|sb_secret_[a-z0-9_-]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/i;
const development = /^(?:\.env(?:\..*)?|\.git(?:hub|ignore)?|\.loopcade|\.npmrc|\.vscode|\.idea|node_modules|package(?:-lock)?\.json|tsconfig\.json|credentials\.json|service[-_]?account(?:[-_.].*)?\.json|.*-review\.json|.*\.(?:key|pem|p8|map))$/i;
const exported = /"format"\s*:\s*"(?:[a-z]+-(?:agent|plan|run)|loopcade-(?:improvement|budget|rules|checkpoints|perf|frames|selection))\/1"/;
const decoder = new TextDecoder();

export const textualBuildPath = path => /\.(?:html?|m?js|css|json|txt|svg|xml|csv|gltf|ldtk|tmx|tsx|atlas|fnt)$/i.test(path);

export function privateBuildPath(path) {
  return credential.test(path) || path.split(/[\\/]/).some(part => development.test(part)) ||
    /^tools\/(?:build-policy|review|budget|verify|rules|modules|select|shelf|perf)\.m?js$/i.test(path);
}

export function privateBuildContent(path, data) {
  if (!textualBuildPath(path)) return false;
  const body = typeof data === 'string' ? data : decoder.decode(data);
  return credential.test(body) || (/\.(?:json|txt)$/i.test(path) && exported.test(body));
}
