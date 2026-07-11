/**
 * Interactive Report：从 LLM 返回的正文里抽取 [chunk; …]，并在 iterations 里匹配 rag 重建要点 items。
 */
import { buildInteractiveReportItemFromRag } from '../store/interactiveReportItem';

/** 括号内多条引用：`;`、`；`、`,`、`，` 均可分隔（与 EnhancedRiverChart 同步 hypothesis 解析一致） */
export function splitCitationInnerTokens(inner) {
  return String(inner ?? '')
    .split(/[;,\uff1b\uff0c]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export function extractChunkIdsFromResponseText(text) {
  const re = /\[([^\]]+)\]/g;
  const seen = [];
  const set = new Set();
  let m;
  while ((m = re.exec(text || '')) !== null) {
    splitCitationInnerTokens(m[1]).forEach((id) => {
      if (!set.has(id)) {
        set.add(id);
        seen.push(id);
      }
    });
  }
  return seen;
}

export function collectRagFromIterations(iterations) {
  const allResults = [];
  (iterations || []).forEach((r) => {
    (r.query_results || []).forEach((qr) => {
      (qr.rag_results || []).forEach((rag) => {
        allResults.push(rag);
      });
    });
  });
  return allResults;
}

/**
 * @param {object} getters Vuex getters（与 extractRelativePath 等一致）
 * @param {string} responseText LLM 小节正文
 * @param {Array} iterations ExperimentResult.iterations
 * @param {function(string): object|null} [mapPointForId]
 */
export function rebuildInteractiveReportItemsFromResponse(getters, responseText, iterations, mapPointForId) {
  const chunkIds = extractChunkIdsFromResponseText(responseText);
  const allResults = collectRagFromIterations(iterations);
  const items = [];
  chunkIds.forEach((cid) => {
    const matchedRag = allResults.find((rag) => {
      const ret = rag.retrieval_result || {};
      return (
        ret.id === cid ||
        ret.chunk_id === cid ||
        rag.chunk_id === cid ||
        (ret.metadata && ret.metadata.chunk_id === cid)
      );
    });
    if (matchedRag) {
      const rr = matchedRag.retrieval_result || {};
      const ragForBuild = { ...rr, evaluation: matchedRag.evaluation || null };
      const item = buildInteractiveReportItemFromRag(getters, ragForBuild, {
        mapPointForId: mapPointForId || null,
      });
      if (item) items.push(item);
    } else {
      items.push({
        id: cid,
        title: `Cited: ${cid}`,
        type: 'text',
        branch_action: 'UNKNOWN',
      });
    }
  });
  return items;
}

/**
 * 从 hypothesis assigned_plan_ids（round_R_track_T）收集该策略下 rag，生成要点 items。
 */
export function rebuildInteractiveReportItemsFromAssignedPlans(getters, iterations, assignedPlanIds, mapPointForId) {
  const planIds = Array.isArray(assignedPlanIds) ? assignedPlanIds : [];
  if (!planIds.length) return [];
  const items = [];
  const seen = new Set();
  planIds.forEach((pid) => {
    const m = /^round_(\d+)_track_(\d+)$/i.exec(String(pid || '').trim());
    if (!m) return;
    const rn = parseInt(m[1], 10);
    const qi = parseInt(m[2], 10);
    if (!Number.isFinite(rn) || !Number.isFinite(qi)) return;
    const round = (iterations || []).find((r) => r && r.round_number === rn);
    const query = round?.query_results?.[qi];
    if (!query) return;
    (query.rag_results || []).forEach((rag) => {
      const ret = rag?.retrieval_result || {};
      const id = String(ret.id || ret.chunk_id || rag.chunk_id || '').trim();
      if (!id || seen.has(id)) return;
      seen.add(id);
      const ragForBuild = { ...ret, evaluation: rag.evaluation || null };
      const item = buildInteractiveReportItemFromRag(getters, ragForBuild, {
        mapPointForId: mapPointForId || null,
      });
      if (item) items.push(item);
    });
  });
  return items;
}

/**
 * 解析版块可用于 LLM 重写的证据 items：已有要点 → 正文引用 → assigned_plan_ids。
 */
export function resolveInteractiveReportRewriteItems(getters, section, iterations, mapPointForId) {
  const existing = Array.isArray(section?.items) ? section.items.filter((it) => it && it.id) : [];
  if (existing.length) return existing;
  const text = String(section?.text || '').trim();
  if (text) {
    const fromText = rebuildInteractiveReportItemsFromResponse(getters, text, iterations, mapPointForId);
    if (fromText.length) return fromText;
  }
  return rebuildInteractiveReportItemsFromAssignedPlans(
    getters,
    iterations,
    section?.assignedPlanIds,
    mapPointForId,
  );
}
