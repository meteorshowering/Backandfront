/**
 * 证据分支评估色（与小地图 Footprint RAG / strategyCardEvalStatSegments 一致）。
 * UI 各处应 import 此处，勿在组件里另写一套 GROW|KEEP|PRUNE|UNKNOWN 色值。
 */
export const EVIDENCE_ACTION_HEX = Object.freeze({
  GROW: '#379b61',
  KEEP: '#eec316',
  PRUNE: '#dc3545',
  UNKNOWN: '#9AA3AD',
});

/** 与小地图一致的点填充不透明度（UNKNOWN 更淡） */
export const EVIDENCE_ACTION_DOT_OPACITY = Object.freeze({
  UNKNOWN: 0.45,
  NON_UNKNOWN: 0.92,
});

export function normalizeEvidenceBranchAction(raw) {
  const a = String(raw == null ? '' : raw).trim().toUpperCase();
  if (a === 'KEEP' || a === 'GROW' || a === 'PRUNE') return a;
  return 'UNKNOWN';
}

export function getEvidenceActionColor(raw) {
  const a = normalizeEvidenceBranchAction(raw);
  return EVIDENCE_ACTION_HEX[a];
}

export function getEvidenceActionDotOpacity(raw) {
  return normalizeEvidenceBranchAction(raw) === 'UNKNOWN'
    ? EVIDENCE_ACTION_DOT_OPACITY.UNKNOWN
    : EVIDENCE_ACTION_DOT_OPACITY.NON_UNKNOWN;
}
