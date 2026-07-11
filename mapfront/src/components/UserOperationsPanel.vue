<template>
  <section class="user-operation-panel">
    <div class="user-operation-title panel-view-title">Evidence Space Revision View</div>
    <div v-if="!rows || rows.length === 0" class="user-operation-empty">
      Click a strategy mini-rectangle in the river chart (same as selecting the card with the highlight border) to see its thumbnail map and evidence dots here. Deletes or rating changes appear in the strip below.
    </div>
    <div v-else class="user-operation-list">
      <div
        v-for="row in rows"
        :key="row.key"
        class="user-operation-row"
      >
        <div class="strategy-square" :title="row.toolName || ''">
          <svg
            v-if="row.thumbnailPoints && row.thumbnailPoints.length"
            width="100%"
            height="100%"
            viewBox="-5 -5 110 110"
          >
            <template v-for="(pt, i) in row.thumbnailPoints" :key="'tp-' + i">
              <rect
                v-if="pt.isPicture"
                v-bind="thumbSvgPictureGeom(pt, row)"
                :fill="getEvidenceActionColor(pt.action)"
                :opacity="getEvidenceActionDotOpacity(pt.action)"
                :stroke="thumbMapPointStroke(pt, row).color"
                :stroke-width="thumbMapPointStroke(pt, row).width"
              />
              <circle
                v-else
                :cx="thumbMapDisplayCoord(pt, row).x"
                :cy="thumbMapDisplayCoord(pt, row).y"
                :r="pt.action === 'UNKNOWN' ? 1 : 2.5"
                :fill="getEvidenceActionColor(pt.action)"
                :opacity="getEvidenceActionDotOpacity(pt.action)"
                :stroke="thumbMapPointStroke(pt, row).color"
                :stroke-width="thumbMapPointStroke(pt, row).width"
              />
            </template>
          </svg>
          <span v-else class="user-operation-fallback-label">{{ row.label }}</span>
        </div>
        <div
          class="row-content-right"
          :class="{ 'row-content-right--map-only': !showOperationStrip(row) }"
        >
          <div class="thumbnail-dots-area">
            <div
              class="user-ops-dot-grid"
              aria-label="左列 GROW KEEP PRUNE；右列 rerank 前池（未进当前缩略图）与质心近邻"
            >
              <div
                class="user-ops-dot-cell user-ops-dot-cell--grow user-ops-dot-cell--drop-target"
                @dragover.prevent
                @drop.prevent="onDropEvalAction(row, 'GROW')"
              >
                <div class="user-ops-dot-cell-scroll">
                  <div class="user-ops-dot-cell-inner">
                    <div
                      v-for="(pt, i) in thumbnailPointsBucket(row, 'GROW')"
                      :key="'g-' + i + '-' + (pt.id || i)"
                      class="interactive-dot"
                      :class="{
                        'interactive-dot--picture': pt.isPicture,
                        'interactive-dot--eval-changed': evidenceEvalChanged(row, pt.id),
                        'interactive-dot--overlap-dup': pt.overlapDup,
                      }"
                      :style="{
                        backgroundColor: getEvidenceActionColor(pt.action),
                        opacity: getEvidenceActionDotOpacity(pt.action),
                      }"
                      :title="pt.id"
                      draggable="true"
                      @dragstart.stop="onThumbDotDragStart(row, pt, $event)"
                      @dragend="onDotDragEnd"
                      @click="$emit('open-point-detail', pt.ctx, $event)"
                    ></div>
                  </div>
                </div>
              </div>
              <div
                class="user-ops-dot-cell user-ops-dot-cell--rerank-before"
                aria-label="rerank 前池中未出现在当前缩略图的点，经向量库按 id 激活后可点开正文"
              >
                <div class="user-ops-dot-cell-scroll">
                  <div class="user-ops-dot-cell-inner">
                    <div
                      v-for="(rid, i) in rerankOrphanIds(row)"
                      :key="'rb-' + i + '-' + rid"
                      class="interactive-dot interactive-dot--rerank-orphan"
                      :class="{
                        'interactive-dot--picture': rerankOrphanIsPicture(row, rid),
                        'interactive-dot--eval-changed': evidenceEvalChanged(row, rid),
                        'interactive-dot--rerank-loading':
                          rerankHydratedRag(row, rid) == null &&
                          !rerankOrphanMissing(row, rid) &&
                          rerankLoadingKey === row.key,
                        'interactive-dot--rerank-missing': rerankOrphanMissing(row, rid),
                      }"
                      :style="{
                        backgroundColor: rerankOrphanDotColor(row, rid),
                        opacity: rerankOrphanDotOpacity(row, rid),
                      }"
                      :title="rerankOrphanTitle(row, rid)"
                      :draggable="!!rerankHydratedRag(row, rid)"
                      @dragstart.stop="onRerankOrphanDragStart(row, rid, $event)"
                      @dragend="onDotDragEnd"
                      @click="onRerankOrphanClick(row, rid, $event)"
                    ></div>
                  </div>
                </div>
              </div>
              <div
                class="user-ops-dot-cell user-ops-dot-cell--keep user-ops-dot-cell--drop-target"
                @dragover.prevent
                @drop.prevent="onDropEvalAction(row, 'KEEP')"
              >
                <div class="user-ops-dot-cell-scroll">
                  <div class="user-ops-dot-cell-inner">
                    <div
                      v-for="(pt, i) in thumbnailPointsBucket(row, 'KEEP')"
                      :key="'k-' + i + '-' + (pt.id || i)"
                      class="interactive-dot"
                      :class="{
                        'interactive-dot--picture': pt.isPicture,
                        'interactive-dot--eval-changed': evidenceEvalChanged(row, pt.id),
                        'interactive-dot--overlap-dup': pt.overlapDup,
                      }"
                      :style="{
                        backgroundColor: getEvidenceActionColor(pt.action),
                        opacity: getEvidenceActionDotOpacity(pt.action),
                      }"
                      :title="pt.id"
                      draggable="true"
                      @dragstart.stop="onThumbDotDragStart(row, pt, $event)"
                      @dragend="onDotDragEnd"
                      @click="$emit('open-point-detail', pt.ctx, $event)"
                    ></div>
                  </div>
                </div>
              </div>
              <div
                class="user-ops-dot-cell user-ops-dot-cell--centroid user-ops-dot-cell--neighbors-span"
                aria-label="GROW 质心近邻"
              >
                <button
                  type="button"
                  class="user-ops-centroid-btn"
                  :disabled="
                    centroidLoadingKey === row.key ||
                    !rowCollectionName(row) ||
                    thumbnailPointsBucket(row, 'GROW').length === 0
                  "
                  :title="
                    !rowCollectionName(row)
                      ? '未配置向量库（无 JSON parameters 且无左栏库名）'
                      : thumbnailPointsBucket(row, 'GROW').length === 0
                        ? '无 GROW 点'
                        : `按 GROW 点嵌入质心在「${rowCollectionName(row)}」中检索 10 条近邻`
                  "
                  @click="fetchGrowCentroidNeighbors(row)"
                >
                  {{
                    centroidLoadingKey === row.key
                      ? '…'
                      : `Related Evidence (${row.centroidNeighborsGrow?.length || 0})`
                  }}
                </button>
                <div class="user-ops-dot-cell-scroll user-ops-dot-cell-scroll--centroid">
                  <div class="user-ops-dot-cell-inner">
                    <div
                      v-for="(nb, i) in centroidNeighborsVisible(row)"
                      :key="'cn-' + i + '-' + (nb.retrieval_result?.id || i)"
                      class="interactive-dot interactive-dot--centroid"
                      :class="{
                        'interactive-dot--picture': retrievalNeighborIsPicture(nb),
                        'interactive-dot--eval-changed': evidenceEvalChanged(
                          row,
                          nb.retrieval_result?.id
                        ),
                      }"
                      :style="{
                        backgroundColor: '#0ea5e9',
                        opacity: 0.92,
                      }"
                      :title="nb.retrieval_result?.id"
                      draggable="true"
                      @dragstart.stop="onCentroidDotDragStart(row, nb, $event)"
                      @dragend="onDotDragEnd"
                      @click="$emit('open-point-detail', neighborCtx(row, nb), $event)"
                    ></div>
                  </div>
                </div>
              </div>
              <div
                class="user-ops-dot-cell user-ops-dot-cell--prune user-ops-dot-cell--drop-target"
                @dragover.prevent
                @drop.prevent="onDropEvalAction(row, 'PRUNE')"
              >
                <div class="user-ops-dot-cell-scroll">
                  <div class="user-ops-dot-cell-inner">
                    <div
                      v-for="(pt, i) in thumbnailPointsBucket(row, 'PRUNE')"
                      :key="'p-' + i + '-' + (pt.id || i)"
                      class="interactive-dot"
                      :class="{
                        'interactive-dot--picture': pt.isPicture,
                        'interactive-dot--eval-changed': evidenceEvalChanged(row, pt.id),
                        'interactive-dot--overlap-dup': pt.overlapDup,
                      }"
                      :style="{
                        backgroundColor: getEvidenceActionColor(pt.action),
                        opacity: getEvidenceActionDotOpacity(pt.action),
                      }"
                      :title="pt.id"
                      draggable="true"
                      @dragstart.stop="onThumbDotDragStart(row, pt, $event)"
                      @dragend="onDotDragEnd"
                      @click="$emit('open-point-detail', pt.ctx, $event)"
                    ></div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="user-ops-param-block">
            <div class="user-ops-dual-range" role="group" aria-label="双端参数">
              <div
                class="user-ops-dual-range-track"
                @pointerdown.prevent="onDualRangeTrackPointerDown($event, row)"
              >
                <div class="user-ops-dual-range-fill" :style="dualRangeFillStyle(row)"></div>
                <button
                  type="button"
                  class="user-ops-dual-range-thumb"
                  :class="{ 'is-active': dualRangeDrag && dualRangeDrag.rowKey === row.key && dualRangeDrag.which === 'min' }"
                  :style="{ left: dualRangeState(row).min + '%' }"
                  aria-label="左端点"
                  @pointerdown.stop.prevent="startDualRangeDrag($event, row, 'min')"
                >
                  <span class="user-ops-dual-range-thumb-num">{{
                    Math.round(dualRangeState(row).min)
                  }}</span>
                </button>
                <button
                  type="button"
                  class="user-ops-dual-range-thumb user-ops-dual-range-thumb--max"
                  :class="{ 'is-active': dualRangeDrag && dualRangeDrag.rowKey === row.key && dualRangeDrag.which === 'max' }"
                  :style="{ left: dualRangeState(row).max + '%' }"
                  aria-label="右端点"
                  @pointerdown.stop.prevent="startDualRangeDrag($event, row, 'max')"
                >
                  <span class="user-ops-dual-range-thumb-num">{{
                    Math.round(dualRangeState(row).max)
                  }}</span>
                </button>
              </div>
            </div>
            <div class="user-ops-metric-labels" aria-label="指标维度">
              <span>association</span>
              <span>source diversity</span>
              <span>retrieval relevance</span>
            </div>
          </div>

          <div v-if="showOperationStrip(row)" class="operation-bars">
            <!-- <div
              v-for="op in row.operations"
              :key="op.key"
              class="operation-bar"
              :style="{ background: getEvidenceActionColor(op.after || op.action) }"
              :title="`${op.after || op.action} ${op.targetEvidenceId || ''}`"
            ></div> -->
            <button
              v-if="row.hasPending"
              type="button"
              class="operation-apply-btn"
              title="Apply pending changes"
              @click="$emit('apply-operations', row)"
            >
              Apply
            </button>
            <button
              v-if="row.hasPending"
              type="button"
              class="operation-cancel-btn"
              title="Cancel pending changes"
              @click="$emit('cancel-operations', row)"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script>
import { getEvidenceActionColor, getEvidenceActionDotOpacity } from '../lib/evidenceActionPalette';

export default {
  name: 'UserOperationsPanel',
  props: {
    rows: {
      type: Array,
      default: () => [],
    },
    ragCollection: {
      type: String,
      default: '',
    },
  },
  emits: [
    'open-point-detail',
    'apply-operations',
    'cancel-operations',
    'centroid-neighbors-grow',
    'queue-point-eval-from-ctx',
    'param-range-change',
  ],
  data() {
    return {
      centroidLoadingKey: '',
      /** 按 row.key 拉取 rerank 前「未在缩略图」的 chunk 时的 loading */
      rerankLoadingKey: '',
      /** rowKey -> Record<evidenceId, rag 行（与 centroid 邻居同构）> */
      rerankHydratedByRow: {},
      /** rowKey -> Record<evidenceId, true> 库中无此 id */
      rerankMissingByRow: {},
      /** rowKey -> 已请求过的 orphan id 列表签名，避免重复打接口 */
      rerankLastSig: {},
      /** @type {{ rowKey: string, kind: 'thumb'|'centroid', pt?: any, nb?: any } | null} */
      userOpsDragPayload: null,
      /** rowKey -> { min, max } 百分比 0–100，min <= max */
      dualRangeByRowKey: {},
      /** @type {{ rowKey: string, row: object, which: 'min'|'max', track: HTMLElement, pointerId: number, thumbEl: HTMLElement | null } | null} */
      dualRangeDrag: null,
      /** 缩略 SVG：地图式放大坐标的上限（viewBox 固定，圆点半径不变） */
      thumbMapSpreadMax: 2.6,
    };
  },
  created() {
    this._dualRangeOnPointerMove = (e) => {
      const d = this.dualRangeDrag;
      if (!d || e.pointerId !== d.pointerId) return;
      const pct = this._dualRangePctFromPointer(e, d.track);
      this._dualRangeApplyDrag(d.row, d.which, pct);
    };
    this._dualRangeOnPointerUp = (e) => {
      const d = this.dualRangeDrag;
      if (!d || e.pointerId !== d.pointerId) return;
      try {
        if (d.thumbEl) d.thumbEl.releasePointerCapture(e.pointerId);
        else if (d.track) d.track.releasePointerCapture(e.pointerId);
      } catch (err) {
        void err;
      }
      window.removeEventListener('pointermove', this._dualRangeOnPointerMove);
      window.removeEventListener('pointerup', this._dualRangeOnPointerUp, true);
      window.removeEventListener('pointercancel', this._dualRangeOnPointerUp, true);
      this.dualRangeDrag = null;
    };
  },
  beforeUnmount() {
    if (this._dualRangeOnPointerMove) {
      window.removeEventListener('pointermove', this._dualRangeOnPointerMove);
      window.removeEventListener('pointerup', this._dualRangeOnPointerUp, true);
      window.removeEventListener('pointercancel', this._dualRangeOnPointerUp, true);
    }
  },
  watch: {
    rows: {
      deep: true,
      handler(val) {
        this.$nextTick(() => {
          (val || []).forEach((row) => this.fetchRerankHydration(row));
        });
      },
      immediate: true,
    },
  },
  methods: {
    getEvidenceActionColor,
    getEvidenceActionDotOpacity,
    showOperationStrip(row) {
      const n = row?.operations?.length ?? 0;
      return n > 0 || !!row?.hasPending;
    },
    thumbMapCentroid(points) {
      const list = Array.isArray(points) ? points : [];
      if (!list.length) return { cx: 50, cy: 50 };
      let sx = 0;
      let sy = 0;
      list.forEach((p) => {
        sx += Number(p?.x) || 0;
        sy += Number(p?.y) || 0;
      });
      const n = list.length;
      return { cx: sx / n, cy: sy / n };
    },
    _thumbMapMaxScaleOnAxis(center, delta, lo, hi) {
      if (Math.abs(delta) < 1e-9) return Infinity;
      if (delta > 0) return (hi - center) / delta;
      return (lo - center) / delta;
    },
    /**
     * 在固定 viewBox(0–100) 内，绕质心尽可能放大坐标（地图 zoom in），
     * 使点尽量散开且不被裁切；不改变点间相对关系，圆点半径仍为 SVG 单位 2.5。
     */
    thumbMapEffectiveSpread(row) {
      const pts = row?.thumbnailPoints || [];
      if (pts.length <= 1) return 1;
      const { cx, cy } = this.thumbMapCentroid(pts);
      const pad = 5.5;
      const lo = pad;
      const hi = 100 - pad;
      let sMax = Infinity;
      pts.forEach((p) => {
        const dx = (Number(p?.x) || 0) - cx;
        const dy = (Number(p?.y) || 0) - cy;
        sMax = Math.min(
          sMax,
          this._thumbMapMaxScaleOnAxis(cx, dx, lo, hi),
          this._thumbMapMaxScaleOnAxis(cy, dy, lo, hi),
        );
      });
      if (!Number.isFinite(sMax) || sMax < 1) return 1;
      const cap = Number(this.thumbMapSpreadMax) || 2.6;
      return Math.min(sMax, cap);
    },
    /** 仅用于左侧缩略 SVG：坐标绕质心放大，半径不变 */
    thumbMapDisplayCoord(pt, row) {
      const { cx, cy } = this.thumbMapCentroid(row?.thumbnailPoints);
      const s = this.thumbMapEffectiveSpread(row);
      const x = Number(pt?.x) || 0;
      const y = Number(pt?.y) || 0;
      return {
        x: cx + (x - cx) * s,
        y: cy + (y - cy) * s,
      };
    },
    /** 缩略 SVG：图片证据用正方形，边长 = 原圆直径（2r），与 circle 半径一致 */
    thumbSvgPictureGeom(pt, row) {
      const { x, y } = this.thumbMapDisplayCoord(pt, row);
      const r = pt?.action === 'UNKNOWN' ? 1 : 2.5;
      const s = 2 * r;
      return {
        x: x - r,
        y: y - r,
        width: s,
        height: s,
      };
    },
    /** GROW / KEEP / PRUNE；非三者并入 PRUNE 桶 */
    thumbnailDotBuckets(row) {
      const list = row?.thumbnailPoints;
      const empty = () => ({ GROW: [], KEEP: [], PRUNE: [], OTHER: [] });
      if (!Array.isArray(list) || !list.length) return empty();
      const norm = (a) => String(a == null ? '' : a).trim().toUpperCase();
      const b = empty();
      list.forEach((pt) => {
        const a = norm(pt?.action);
        if (a === 'GROW') b.GROW.push(pt);
        else if (a === 'KEEP') b.KEEP.push(pt);
        else if (a === 'PRUNE') b.PRUNE.push(pt);
        else b.OTHER.push(pt);
      });
      return {
        GROW: b.GROW,
        KEEP: b.KEEP,
        PRUNE: [...b.PRUNE, ...b.OTHER],
      };
    },
    thumbnailPointsBucket(row, kind) {
      const b = this.thumbnailDotBuckets(row);
      return b[kind] || [];
    },
    /** 操作条中出现的 target_evidence_id（含 delete / point 改评），与「after」流程重叠，需从 rerank 候选行排除 */
    operationTargetEvidenceIdSet(row) {
      const s = new Set();
      (row?.operations || []).forEach((op) => {
        const id = op?.targetEvidenceId;
        if (id != null && String(id).trim()) s.add(String(id).trim());
      });
      return s;
    },
    /** 当前缩略图内已有点的 id（用于找出「仅 rerank 池有、缩略图没有」的 chunk） */
    thumbIdSet(row) {
      const s = new Set();
      (row?.thumbnailPoints || []).forEach((pt) => {
        const id = pt?.id;
        if (id != null && String(id).trim()) s.add(String(id).trim());
      });
      return s;
    },
    /**
     * rerank_before_ids 中，不在当前 thumbnailPoints 里、且未被操作条 target 占用的 id（需经向量库激活后展示正文）。
     */
    rerankOrphanIds(row) {
      const rb = Array.isArray(row?.rerankBeforeIds) ? row.rerankBeforeIds : [];
      const inThumb = this.thumbIdSet(row);
      const opTargets = this.operationTargetEvidenceIdSet(row);
      const out = [];
      const seen = new Set();
      rb.forEach((raw) => {
        const id = String(raw || '').trim();
        if (!id || seen.has(id)) return;
        seen.add(id);
        if (opTargets.has(id)) return;
        if (inThumb.has(id)) return;
        out.push(id);
      });
      return out;
    },
    rerankHydratedRag(row, evidenceId) {
      const k = row?.key;
      if (!k) return null;
      const id = String(evidenceId || '').trim();
      const m = this.rerankHydratedByRow[k];
      return m && m[id] != null ? m[id] : null;
    },
    rerankOrphanMissing(row, evidenceId) {
      const k = row?.key;
      if (!k) return false;
      const id = String(evidenceId || '').trim();
      return !!(this.rerankMissingByRow[k] && this.rerankMissingByRow[k][id]);
    },
    rerankOrphanIsPicture(row, evidenceId) {
      return this.retrievalNeighborIsPicture(this.rerankHydratedRag(row, evidenceId));
    },
    /**
     * rerank-before 圆点展示的评估档位：后端激活条常为 evaluation:null，视作 UNKNOWN；
     * 有待应用拖拽改评时用 pending.after；否则用 rag.evaluation.branch_action。
     */
    rerankOrphanBranchAction(row, evidenceId) {
      const id = String(evidenceId == null ? '' : evidenceId).trim();
      if (!id) return 'UNKNOWN';
      const pend = row?.pendingByEvidenceId?.[id];
      if (pend?.after != null && String(pend.after).trim() !== '') {
        return String(pend.after).trim();
      }
      const rag = this.rerankHydratedRag(row, id);
      const ba = rag?.evaluation?.branch_action;
      if (ba != null && String(ba).trim() !== '') {
        return String(ba).trim();
      }
      return 'UNKNOWN';
    },
    rerankOrphanDotColor(row, evidenceId) {
      return this.getEvidenceActionColor(this.rerankOrphanBranchAction(row, evidenceId));
    },
    rerankOrphanDotOpacity(row, evidenceId) {
      return this.getEvidenceActionDotOpacity(this.rerankOrphanBranchAction(row, evidenceId));
    },
    rerankOrphanTitle(row, evidenceId) {
      const id = String(evidenceId || '').trim();
      if (this.rerankOrphanMissing(row, id)) return `${id}（库中无记录）`;
      if (this.rerankHydratedRag(row, id))
        return `${id}（rerank 前池｜档位 ${String(this.rerankOrphanBranchAction(row, id)).toUpperCase()}）`;
      if (!this.rowCollectionName(row)) return `${id}（未配置向量库）`;
      if (this.rerankLoadingKey === row.key) return `${id}（加载中…）`;
      return `${id}（点击重试加载）`;
    },
    onRerankOrphanClick(row, evidenceId, ev) {
      const id = String(evidenceId || '').trim();
      const rag = this.rerankHydratedRag(row, id);
      if (rag) {
        this.$emit('open-point-detail', this.neighborCtx(row, rag), ev);
        return;
      }
      if (this.rerankOrphanMissing(row, id)) {
        window.alert(`向量库中未找到该 chunk：${id}`);
        return;
      }
      if (!this.rowCollectionName(row)) {
        window.alert('未配置向量库（无实验 parameters.collection_name 且左栏库名为空），无法按 id 激活正文。');
        return;
      }
      if (this.rerankLoadingKey === row.key) return;
      this.rerankLastSig[row.key] = '';
      this.fetchRerankHydration(row);
    },
    onRerankOrphanDragStart(row, evidenceId, ev) {
      const rag = this.rerankHydratedRag(row, evidenceId);
      if (!rag || !row?.key) return;
      this.userOpsDragPayload = { rowKey: row.key, kind: 'centroid', nb: rag };
      try {
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData('text/plain', String(rag.retrieval_result?.id || evidenceId || ''));
      } catch (e) {
        /* ignore */
      }
    },
    async fetchRerankHydration(row) {
      const key = row?.key;
      const ids = this.rerankOrphanIds(row);
      const cn = this.rowCollectionName(row);
      if (!key) return;
      if (!ids.length) {
        this.rerankHydratedByRow[key] = {};
        this.rerankMissingByRow[key] = {};
        this.rerankLastSig[key] = '';
        return;
      }
      if (!cn) return;
      const sig = ids.join('\u0000');
      if (this.rerankLastSig[key] === sig) return;
      this.rerankLoadingKey = key;
      try {
        const res = await fetch('/api/rag-get-chunks-by-ids', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            collection_name: cn,
            experiment_source_path: row.experimentSourcePath || undefined,
            round_number: row.roundNumber,
            chunk_ids: ids,
          }),
        });
        let data = {};
        try {
          data = await res.json();
        } catch {
          data = {};
        }
        if (!res.ok) {
          const d = data?.detail;
          const msg = typeof d === 'string' ? d : Array.isArray(d) ? JSON.stringify(d) : res.statusText;
          throw new Error(msg || 'request failed');
        }
        this.rerankHydratedByRow[key] = { ...(data.rag_by_id || {}) };
        const miss = {};
        (data.missing_ids || []).forEach((mid) => {
          miss[String(mid || '').trim()] = true;
        });
        this.rerankMissingByRow[key] = miss;
        this.rerankLastSig[key] = sig;
      } catch (e) {
        console.warn('[UserOps] rerank orphan hydrate', e);
        this.rerankLastSig[key] = '';
      } finally {
        this.rerankLoadingKey = '';
      }
    },
    /** 与当前策略 round 对应的向量库：优先 row.collectionName（来自 experiment JSON parameters），否则左栏 ragCollection */
    rowCollectionName(row) {
      const fromRow = row && row.collectionName != null ? String(row.collectionName).trim() : '';
      if (fromRow) return fromRow;
      return String(this.ragCollection || '').trim();
    },
    neighborCtx(row, nb) {
      return {
        sessionId: row.sessionId,
        roundNumber: row.roundNumber,
        queryIndex: row.queryIndex,
        query: row.query,
        rag: nb,
      };
    },
    evidenceEvalChanged(row, evidenceId) {
      const id = String(evidenceId == null ? '' : evidenceId).trim();
      if (!id || !row) return false;
      const pend = row.pendingByEvidenceId;
      if (pend && Object.prototype.hasOwnProperty.call(pend, id)) return true;
      const u = row.userdoPointEvidenceIds;
      if (Array.isArray(u) && u.includes(id)) return true;
      return false;
    },
    /** 缩略 SVG 描边：与右侧表格 interactive-dot--eval-changed / overlap-dup 一致 */
    thumbMapPointStroke(pt, row) {
      const dup = !!pt?.overlapDup;
      const changed = this.evidenceEvalChanged(row, pt?.id);
      if (dup || changed) {
        return { color: '#000000', width: dup ? 0.55 : 0.5 };
      }
      return { color: 'rgba(40,50,60,0.35)', width: 0.2 };
    },
    /** 已在 G/K/P 列待应用改评、或已并入缩略图 evidence 集合的近邻，从质心列隐藏 */
    centroidNeighborsVisible(row) {
      const pend = row.pendingByEvidenceId || {};
      const inRag = new Set();
      const mergedIds = row?.visualMergeEvidenceIds;
      if (Array.isArray(mergedIds) && mergedIds.length) {
        mergedIds.forEach((id) => {
          const rid = String(id || '').trim();
          if (rid) inRag.add(rid);
        });
      } else {
        const rags = row.query?.rag_results;
        if (Array.isArray(rags)) {
          rags.forEach((r) => {
            const rid = String(r?.retrieval_result?.id || '').trim();
            if (rid) inRag.add(rid);
          });
        }
      }
      return (row.centroidNeighborsGrow || []).filter((nb) => {
        const id = String(nb?.retrieval_result?.id || '').trim();
        return (
          id &&
          !Object.prototype.hasOwnProperty.call(pend, id) &&
          !inRag.has(id)
        );
      });
    },
    onThumbDotDragStart(row, pt, ev) {
      if (!row?.key || !pt) return;
      this.userOpsDragPayload = { rowKey: row.key, kind: 'thumb', pt };
      try {
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData('text/plain', String(pt.id || ''));
      } catch (e) {
        /* ignore */
      }
    },
    onCentroidDotDragStart(row, nb, ev) {
      if (!row?.key || !nb) return;
      this.userOpsDragPayload = { rowKey: row.key, kind: 'centroid', nb };
      try {
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData(
          'text/plain',
          String(nb.retrieval_result?.id || '')
        );
      } catch (e) {
        /* ignore */
      }
    },
    onDotDragEnd() {
      this.userOpsDragPayload = null;
    },

    dualRangeState(row) {
      const k = row?.key;
      if (!k) return { min: 25, max: 75 };
      const cur = this.dualRangeByRowKey[k];
      if (!cur || typeof cur.min !== 'number' || typeof cur.max !== 'number') {
        return { min: 25, max: 75 };
      }
      let mn = Math.max(0, Math.min(100, cur.min));
      let mx = Math.max(0, Math.min(100, cur.max));
      if (mn > mx) {
        const t = mn;
        mn = mx;
        mx = t;
      }
      return { min: mn, max: mx };
    },
    dualRangeFillStyle(row) {
      const { min, max } = this.dualRangeState(row);
      return {
        left: `${min}%`,
        width: `${Math.max(0, max - min)}%`,
      };
    },
    _dualRangePctFromPointer(ev, track) {
      const r = track.getBoundingClientRect();
      if (r.width <= 0) return 0;
      const x = ev.clientX - r.left;
      return Math.max(0, Math.min(100, (x / r.width) * 100));
    },
    _dualRangeCommit(row, min, max) {
      const k = row?.key;
      if (!k) return;
      let mn = Math.max(0, Math.min(100, min));
      let mx = Math.max(0, Math.min(100, max));
      if (mn > mx) {
        const t = mn;
        mn = mx;
        mx = t;
      }
      this.dualRangeByRowKey = { ...this.dualRangeByRowKey, [k]: { min: mn, max: mx } };
      this.$emit('param-range-change', { rowKey: k, min: mn, max: mx, row });
    },
    _dualRangeApplyDrag(row, which, pct) {
      const { min, max } = this.dualRangeState(row);
      if (which === 'min') {
        this._dualRangeCommit(row, Math.min(pct, max), max);
      } else {
        this._dualRangeCommit(row, min, Math.max(pct, min));
      }
    },
    onDualRangeTrackPointerDown(ev, row) {
      if (this.dualRangeDrag) return;
      const track = ev.currentTarget;
      if (!(track instanceof HTMLElement)) return;
      const pct = this._dualRangePctFromPointer(ev, track);
      const { min, max } = this.dualRangeState(row);
      const dMin = Math.abs(pct - min);
      const dMax = Math.abs(pct - max);
      const which = dMin <= dMax ? 'min' : 'max';
      this._dualRangeApplyDrag(row, which, pct);
      try {
        track.setPointerCapture(ev.pointerId);
      } catch (err) {
        void err;
      }
      this.dualRangeDrag = {
        rowKey: row.key,
        row,
        which,
        track,
        pointerId: ev.pointerId,
        thumbEl: null,
      };
      window.addEventListener('pointermove', this._dualRangeOnPointerMove);
      window.addEventListener('pointerup', this._dualRangeOnPointerUp, true);
      window.addEventListener('pointercancel', this._dualRangeOnPointerUp, true);
    },
    startDualRangeDrag(ev, row, which) {
      if (this.dualRangeDrag) return;
      const thumbEl = ev.currentTarget;
      const track = thumbEl?.closest?.('.user-ops-dual-range-track');
      if (!(track instanceof HTMLElement)) return;
      try {
        thumbEl.setPointerCapture(ev.pointerId);
      } catch (err) {
        void err;
      }
      this.dualRangeDrag = {
        rowKey: row.key,
        row,
        which,
        track,
        pointerId: ev.pointerId,
        thumbEl,
      };
      window.addEventListener('pointermove', this._dualRangeOnPointerMove);
      window.addEventListener('pointerup', this._dualRangeOnPointerUp, true);
      window.addEventListener('pointercancel', this._dualRangeOnPointerUp, true);
    },
    onDropEvalAction(row, newAction) {
      const d = this.userOpsDragPayload;
      if (!d || !row || d.rowKey !== row.key) return;
      let ctx = null;
      if (d.kind === 'centroid' && d.nb) {
        ctx = this.neighborCtx(row, d.nb);
      } else if (d.kind === 'thumb' && d.pt?.ctx) {
        ctx = d.pt.ctx;
      }
      this.userOpsDragPayload = null;
      if (!ctx) return;
      this.$emit('queue-point-eval-from-ctx', { ctx, newAction });
    },
    retrievalNeighborIsPicture(nb) {
      const m = nb?.retrieval_result?.metadata || {};
      if (m.full_json) return true;
      if (m.save_path || m.savepath) return true;
      const t = String(m.type || m.content_type || '').toLowerCase();
      return t === 'picture' || t === 'figure' || t === 'image';
    },
    async fetchGrowCentroidNeighbors(row) {
      const key = row?.key;
      const collectionName = this.rowCollectionName(row);
      if (!key || !collectionName) return;
      const growPts = this.thumbnailPointsBucket(row, 'GROW');
      if (!growPts.length) return;
      this.centroidLoadingKey = key;
      try {
        const points = (row.thumbnailPoints || []).map((pt) => ({
          chunk_id: pt.id,
          action: pt.action || 'UNKNOWN',
        }));
        const res = await fetch('/api/rag-neighbors-from-centroid', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            collection_name: collectionName,
            experiment_source_path: row.experimentSourcePath || undefined,
            round_number: row.roundNumber,
            points,
            centroid_actions: ['GROW'],
            target_count: 20,
          }),
        });
        let data = {};
        try {
          data = await res.json();
        } catch {
          data = {};
        }
        if (!res.ok) {
          const d = data?.detail;
          const msg = typeof d === 'string' ? d : Array.isArray(d) ? JSON.stringify(d) : res.statusText;
          throw new Error(msg || 'request failed');
        }
        this.$emit('centroid-neighbors-grow', {
          rowKey: key,
          neighbors: data.rag_results || [],
        });
      } catch (e) {
        console.warn('[UserOps] centroid neighbors', e);
        window.alert(`质心近邻失败: ${e?.message || e}`);
      } finally {
        this.centroidLoadingKey = '';
      }
    },
  },
};
</script>

<style scoped>
.user-operation-panel {
  flex: 0 0 34%;
  min-height: 0;
  max-height: 100%;
  margin: 10px 12px 0 12px;
  padding: 10px 10px 8px;
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid rgba(191, 219, 254, 0.85);
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  box-shadow: 0 10px 22px rgba(15, 23, 42, 0.06);
  overflow: hidden;
  font-family: var(--font-sans);
}

.user-operation-title {
  flex: 0 0 auto;
  margin-bottom: 10px;
}

.user-operation-empty {
  font-size: 12px;
  color: #94a3b8;
  line-height: 1.45;
  padding: 2px 2px 4px;
}

.user-operation-fallback-label {
  font-size: 10px;
  font-weight: 700;
  color: #64748b;
  padding: 4px;
  text-align: center;
}

.user-operation-list {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
  padding-right: 4px;
}
.user-operation-list::-webkit-scrollbar {
  width: 10px;
}
.user-operation-list::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.35);
  border-radius: 999px;
  border: 3px solid transparent;
  background-clip: content-box;
}
.user-operation-list::-webkit-scrollbar-thumb:hover {
  background: rgba(148, 163, 184, 0.55);
  border: 3px solid transparent;
  background-clip: content-box;
}

.user-operation-row {
  display: flex;
  align-items: stretch;
  gap: 10px;
  box-sizing: border-box;
  padding: 2px 0;
  flex: 1 1 auto;
  min-height: 0;
  max-height: 100%;
}

.strategy-square {
  align-self: stretch;
  width: auto;
  height: auto;
  max-height: 100%;
  aspect-ratio: 1;
  flex-shrink: 0;
  border: 1px solid rgba(203, 213, 225, 0.95);
  border-radius: 8px;
  background: rgba(248, 250, 252, 0.9);
  color: #0f172a;
  font-size: 11px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.75);
}

.row-content-right {
  --uops-slider-block-h: 45px;
  --uops-op-bars-h: 28px;
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  min-width: 0;
  min-height: 0;
  gap: 6px;
  overflow: hidden;
}

.thumbnail-dots-area {
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* 2 列 × 3 行：高度随上方区域拉伸 */
.user-ops-dot-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr 1fr;
  width: 100%;
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
  box-sizing: border-box;
  border: 1px solid rgba(203, 213, 225, 0.92);
  background: rgba(226, 232, 240, 0.85);
  border-radius: 10px;
  gap: 1px;
  overflow: hidden;
}

.user-ops-dot-cell--grow {
  grid-column: 1;
  grid-row: 1;
}

.user-ops-dot-cell--rerank-before {
  grid-column: 2;
  grid-row: 1;
  background: rgba(248, 250, 252, 0.98);
  box-shadow: inset 0 0 0 1px rgba(148, 163, 184, 0.12);
}

.user-ops-dot-cell--keep {
  grid-column: 1;
  grid-row: 2;
}

.user-ops-dot-cell--neighbors-span {
  grid-column: 2;
  grid-row: 2 / span 2;
  min-height: 0;
}

.user-ops-dot-cell--prune {
  grid-column: 1;
  grid-row: 3;
}

.user-ops-dot-cell {
  box-sizing: border-box;
  min-width: 0;
  min-height: 0;
  background: #ffffff;
  overflow: hidden;
}

.user-ops-dot-cell--placeholder {
  background: #f8fafc;
}

.interactive-dot--rerank-orphan {
  box-shadow: inset 0 0 0 0.2px rgba(71, 85, 105, 0.4);
}
.interactive-dot--rerank-loading {
  animation: uops-rerank-pulse 0.9s ease-in-out infinite;
}
.interactive-dot--rerank-missing {
  cursor: default;
}
@keyframes uops-rerank-pulse {
  0%,
  100% {
    opacity: 0.4;
    filter: saturate(0.85);
  }
  50% {
    opacity: 0.85;
    filter: saturate(1.05);
  }
}

.user-ops-dot-cell--drop-target {
  transition: background-color 0.15s ease, box-shadow 0.15s ease;
}
.user-ops-dot-cell--drop-target:hover {
  background: rgba(239, 246, 255, 0.92);
  box-shadow: inset 0 0 0 1px rgba(59, 130, 246, 0.35);
}

.user-ops-dot-cell--centroid {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 2px 0 0;
  background: rgba(240, 249, 255, 0.9);
}

.user-ops-centroid-btn {
  flex: 0 0 auto;
  align-self: center;
  margin-bottom: 2px;
  padding: 1px 6px;
  font-size: 10px;
  font-weight: 700;
  color: #0369a1;
  background: #e0f2fe;
  border: 1px solid #7dd3fc;
  border-radius: 4px;
  cursor: pointer;
}

.user-ops-centroid-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.user-ops-dot-cell-scroll--centroid {
  flex: 1 1 auto;
  min-height: 0;
}

.user-ops-dot-cell-scroll {
  height: 100%;
  width: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.user-ops-dot-cell-scroll::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
}

.user-ops-dot-cell-inner {
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  align-items: flex-start;
  gap: 5px;
  padding: 4px;
  box-sizing: border-box;
  min-height: min-content;
}

.row-content-right--map-only .thumbnail-dots-area {
  flex: 1 1 auto;
  flex-basis: 0;
  min-height: 0;
}

/* 固定像素：父级分组容器无确定高度时，百分比 height 会塌成 0，圆点不可见 */
.interactive-dot {
  width: 10px;
  height: 10px;
  min-width: 10px;
  min-height: 10px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 0.2px rgba(15, 23, 42, 0.15);
  cursor: grab;
  flex-shrink: 0;
  transition: filter 0.2s, box-shadow 0.15s;
}

.interactive-dot--eval-changed {
  box-shadow:
    0 0 0 1px rgba(32, 32, 32, 0.92),
    inset 0 0 0 0.2px rgba(15, 23, 42, 0.15);
}

.interactive-dot--overlap-dup {
  box-shadow:
    0 0 0 2px #000000,
    inset 0 0 0 0.2px rgba(15, 23, 42, 0.15);
}

.interactive-dot--eval-changed.interactive-dot--overlap-dup {
  box-shadow:
    0 0 0 2px #000000,
    0 0 0 3px rgba(226, 66, 8, 0.92),
    inset 0 0 0 0.2px rgba(15, 23, 42, 0.15);
}

.interactive-dot:active {
  cursor: grabbing;
}

.interactive-dot--picture {
  border-radius: 2px;
}

.interactive-dot:hover {
  filter: brightness(1.15) drop-shadow(0 2px 4px rgba(0, 0, 0, 0.1));
}

.user-ops-param-block {
  flex: 0 0 var(--uops-slider-block-h);
  width: 100%;
  min-width: 0;
  height: var(--uops-slider-block-h);
  box-sizing: border-box;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}

.user-ops-metric-labels {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  margin-top: 0px;
  padding: 0 2px 2px;
  font-size: 9px;
  line-height: 1.25;
  font-weight: 600;
  color: #64748b;
  letter-spacing: 0.01em;
}

.user-ops-metric-labels span {
  flex: 1 1 0;
  min-width: 0;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.user-ops-dual-range {
  flex: 0 0 auto;
  width: 100%;
  padding: 12px 0 0;
  box-sizing: border-box;
}

.user-ops-dual-range-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 2px;
  gap: 8px;
}

.user-ops-dual-range-title {
  font-size: 10px;
  font-weight: 700;
  color: #64748b;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.user-ops-dual-range-readout {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  color: #0f172a;
}

.user-ops-dual-range-track {
  --uodr-track-h: 4px;
  position: relative;
  height: 20px;
  display: block;
  touch-action: none;
  cursor: pointer;
}

.user-ops-dual-range-track::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: var(--uodr-track-h);
  margin-top: calc(var(--uodr-track-h) / -2);
  border-radius: 999px;
  background: linear-gradient(90deg, #e2e8f0, #cbd5e1);
  box-shadow: inset 0 0 0 1px rgba(148, 163, 184, 0.35);
  pointer-events: none;
}

.user-ops-dual-range-fill {
  position: absolute;
  top: 50%;
  height: var(--uodr-track-h);
  margin-top: calc(var(--uodr-track-h) / -2);
  border-radius: 999px;
  pointer-events: none;
  z-index: 0;
}

.user-ops-dual-range-thumb {
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 12px;
  height: 12px;
  padding: 0;
  border: 2px solid #fff;
  border-radius: 50%;
  background: #0ea5e9;
  box-shadow: 0 1px 4px rgba(15, 23, 42, 0.28);
  cursor: grab;
  z-index: 2;
  touch-action: none;
  transition: transform 0.12s ease, box-shadow 0.12s ease;
  overflow: visible;
}

.user-ops-dual-range-thumb-num {
  position: absolute;
  left: 50%;
  bottom: 100%;
  transform: translateX(-50%);
  margin-bottom: 4px;
  padding: 1px 4px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.92);
  color: #ffffff;
  font-size: 9px;
  font-weight: 800;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  pointer-events: none;
  user-select: none;
}

.user-ops-dual-range-thumb:focus-visible {
  outline: none;
  box-shadow: 0 0 0 3px rgba(14, 165, 233, 0.35);
}

.user-ops-dual-range-thumb:hover {
  transform: translate(-50%, -50%) scale(1.08);
}

.user-ops-dual-range-thumb:active,
.user-ops-dual-range-thumb.is-active {
  cursor: grabbing;
  transform: translate(-50%, -50%) scale(1.12);
  background: #0369a1;
}

.user-ops-dual-range-thumb--max {
  background: #0ea5e9;
}

.user-ops-dual-range-thumb--max:active,
.user-ops-dual-range-thumb--max.is-active {
  background: #0ea5e9;
}

.operation-bars {
  flex: 0 0 var(--uops-op-bars-h);
  width: 100%;
  height: var(--uops-op-bars-h);
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  overflow: visible;
}

.operation-bar {
  height: 100%;
  aspect-ratio: 1;
  border-radius: 3px;
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.12);
  flex-shrink: 0;
}

.operation-apply-btn {
  height: var(--uops-op-bars-h);
  box-sizing: border-box;
  padding: 0 14px;
  border-radius: 3px;
  background: #3b82f6;
  color: white;
  border: none;
  font-size: 11px;
  font-weight: bold;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 1px 3px rgba(59, 130, 246, 0.3);
}
.operation-cancel-btn {
  height: var(--uops-op-bars-h);
  box-sizing: border-box;
  padding: 0 14px;
  border-radius: 3px;
  background: #ee8b8b;
  color: white;
  border: none;
  font-size: 11px;
  font-weight: bold;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 1px 3px rgba(234, 88, 12, 0.3);
}
.operation-apply-btn:hover {
  background: #2563eb;
}
</style>
