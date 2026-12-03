(function (global) {
  "use strict";

  const CURATED_FONT_MAP = {
    TimesNewRomanPSMT: ["Times New Roman", false, false],
    "TimesNewRomanPS-BoldMT": ["Times New Roman", true, false],
    "TimesNewRomanPS-ItalicMT": ["Times New Roman", false, true],
    "TimesNewRomanPS-BoldItalicMT": ["Times New Roman", true, true],
    "Luckybones-Bold": ["Comic Sans MS", true, false],
    AdigianaToybox: ["Comic Sans MS", true, false],
    "Mommi-ExtraBold": ["Arial Rounded MT Bold", false, false],
    "Mommi-Regular": ["Century Gothic", false, false],
    "CanvaSans-Regular": ["Arial", false, false],
    "NotoSans-Regular": ["Arial", false, false],
    "MrDafoe-Regular": ["Brush Script MT", false, false],
    "CormorantGaramond-Bold": ["Garamond", true, false],
    "CormorantGaramond-BoldIt": ["Garamond", true, true],
    "CormorantGaramond-Regular": ["Garamond", false, false],
    "CormorantGaramond-Italic": ["Garamond", false, true],
    "Mommi-Medium": ["Century Gothic", false, false],
    "Mommi-Italic": ["Century Gothic", false, true],
    "Mommi-BoldItalic": ["Century Gothic", true, true],
    "Mango-Regular": ["Arial Rounded MT Bold", false, false],
    "NF-Lepetitcochon-Regular": ["Arial Rounded MT Bold", false, false],
    "lulu-Regular": ["Comic Sans MS", false, false],
    "RocaOne-Hv": ["Arial Rounded MT Bold", false, false],
    "TANHEADLINE-Regular": ["Times New Roman", true, false],
    CAGenerated: ["Arial", false, false],
  };

  function resolveWordFont(rawFontName, isBoldHint = false, isItalicHint = false) {
    const clean = String(rawFontName || "").includes("+")
      ? String(rawFontName).split("+", 2)[1]
      : String(rawFontName || "");
    if (CURATED_FONT_MAP[clean]) {
      const [wf, b, i] = CURATED_FONT_MAP[clean];
      return { wordFont: wf, bold: b, italic: i };
    }
    const lower = clean.toLowerCase();
    const bold = isBoldHint || /(bold|black|heavy|demi|semibold|extrabold)/.test(lower);
    const italic = isItalicHint || /(italic|oblique|slant)/.test(lower);
    let wordFont = "Arial";
    if (/(times|garamond|georgia|cambria|palatino|minion|serif|baskerville)/.test(lower)) {
      wordFont = "Times New Roman";
    } else if (/(courier|consolas|mono|code|typewriter)/.test(lower)) {
      wordFont = "Courier New";
    } else if (/(script|brush|dafoe|hand|pacifico|cursive|callig)/.test(lower)) {
      wordFont = "Brush Script MT";
    } else if (/(comic|toy|bubble|luck|chalk|marker)/.test(lower)) {
      wordFont = "Comic Sans MS";
    } else if (/(gothic|mommi)/.test(lower)) {
      wordFont = "Century Gothic";
    } else if (/(rounded|mango)/.test(lower)) {
      wordFont = "Arial Rounded MT Bold";
    }
    return { wordFont, bold, italic };
  }

  function matMul(m1, m2) {
    return [
      m1[0] * m2[0] + m1[2] * m2[1],
      m1[1] * m2[0] + m1[3] * m2[1],
      m1[0] * m2[2] + m1[2] * m2[3],
      m1[1] * m2[2] + m1[3] * m2[3],
      m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
      m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
    ];
  }

  function applyMat(m, x, y) {
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }

  function matScale(m) {
    return (Math.hypot(m[0], m[1]) + Math.hypot(m[2], m[3])) * 0.5;
  }

  function parseRgb(args) {
    if (!args || !args.length) return [0, 0, 0];
    const a0 = args[0];
    if (typeof a0 === "string") {
      const hex = a0.trim().replace("#", "");
      if (hex.length === 6) {
        return [
          parseInt(hex.slice(0, 2), 16) / 255,
          parseInt(hex.slice(2, 4), 16) / 255,
          parseInt(hex.slice(4, 6), 16) / 255,
        ];
      }
      if (hex.length === 3) {
        return [
          parseInt(hex[0] + hex[0], 16) / 255,
          parseInt(hex[1] + hex[1], 16) / 255,
          parseInt(hex[2] + hex[2], 16) / 255,
        ];
      }
      const m = a0.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
      if (m) return [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255];
    }
    const vals = args.length >= 3 ? args : a0 && a0.length >= 3 ? a0 : null;
    if (vals) {
      // PDF.js 3.x passes RGB as 0..255 bytes (e.g. [0, 0, 1] from CMYK black)
      const r = Number(vals[0]) / 255;
      const g = Number(vals[1]) / 255;
      const b = Number(vals[2]) / 255;
      return [Math.max(0, Math.min(1, r)), Math.max(0, Math.min(1, g)), Math.max(0, Math.min(1, b))];
    }
    return [0, 0, 0];
  }

  function parseGray(args) {
    let g = Number(args && args.length ? args[0] : 0);
    if (g > 1) g /= 255;
    g = Math.max(0, Math.min(1, g));
    return [g, g, g];
  }

  function parseCmyk(args) {
    if (!args || args.length < 4) return [0, 0, 0];
    const c = Number(args[0]);
    const m = Number(args[1]);
    const y = Number(args[2]);
    const k = Number(args[3]);
    return [
      Math.max(0, Math.min(1, (1 - c) * (1 - k))),
      Math.max(0, Math.min(1, (1 - m) * (1 - k))),
      Math.max(0, Math.min(1, (1 - y) * (1 - k))),
    ];
  }

  function rectIntersect(r1, r2) {
    const x0 = Math.max(r1.x0, r2.x0);
    const y0 = Math.max(r1.y0, r2.y0);
    const x1 = Math.min(r1.x1, r2.x1);
    const y1 = Math.min(r1.y1, r2.y1);
    if (x1 <= x0 || y1 <= y0) return null;
    return { x0, y0, x1, y1 };
  }

  function rectArea(r) {
    if (!r) return 0;
    return Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
  }

  function rectsOverlap(a, b, pad = 0) {
    return a.x0 - pad <= b.x1 && a.x1 + pad >= b.x0 && a.y0 - pad <= b.y1 && a.y1 + pad >= b.y0;
  }

  function rectUnion(a, b) {
    return {
      x0: Math.min(a.x0, b.x0),
      y0: Math.min(a.y0, b.y0),
      x1: Math.max(a.x1, b.x1),
      y1: Math.max(a.y1, b.y1),
    };
  }

  function opsBBox(ops) {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    const upd = (x, y) => {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    };
    for (const it of ops) {
      if (it.op === "m") {
        upd(it.x, it.y);
      } else if (it.op === "l") {
        upd(it.x1, it.y1);
        upd(it.x2, it.y2);
      } else if (it.op === "c") {
        upd(it.x1, it.y1);
        upd(it.x2, it.y2);
        upd(it.x3, it.y3);
        upd(it.x4, it.y4);
      } else if (it.op === "re") {
        upd(it.x0, it.y0);
        upd(it.x1, it.y1);
      }
    }
    if (!Number.isFinite(x0)) return null;
    return { x0, y0, x1, y1 };
  }

  function singleLineEndpoints(ops) {
    // Handles [m, l], [l], [m, l, z], [m, l, l_back], [l, l_back]
    if (ops.length === 1 && ops[0].op === "l") {
      return [ops[0].x1, ops[0].y1, ops[0].x2, ops[0].y2];
    }
    if (ops.length === 2 && ops[0].op === "m" && ops[1].op === "l") {
      return [ops[1].x1, ops[1].y1, ops[1].x2, ops[1].y2];
    }
    if (ops.length === 3 && ops[0].op === "m" && ops[1].op === "l" && ops[2].op === "z") {
      return [ops[1].x1, ops[1].y1, ops[1].x2, ops[1].y2];
    }
    if (
      ops.length === 3 &&
      ops[0].op === "m" &&
      ops[1].op === "l" &&
      ops[2].op === "l" &&
      Math.abs(ops[1].x1 - ops[2].x2) <= 0.05 &&
      Math.abs(ops[1].y1 - ops[2].y2) <= 0.05 &&
      Math.abs(ops[1].x2 - ops[2].x1) <= 0.05 &&
      Math.abs(ops[1].y2 - ops[2].y1) <= 0.05
    ) {
      return [ops[1].x1, ops[1].y1, ops[1].x2, ops[1].y2];
    }
    if (
      ops.length === 2 &&
      ops[0].op === "l" &&
      ops[1].op === "l" &&
      Math.abs(ops[0].x1 - ops[1].x2) <= 0.05 &&
      Math.abs(ops[0].y1 - ops[1].y2) <= 0.05 &&
      Math.abs(ops[0].x2 - ops[1].x1) <= 0.05 &&
      Math.abs(ops[0].y2 - ops[1].y1) <= 0.05
    ) {
      return [ops[0].x1, ops[0].y1, ops[0].x2, ops[0].y2];
    }
    return null;
  }

  function mergeCollinearSegments(items, gapTol) {
    if (!items.length) return [];
    const groups = new Map();
    for (const g of items) {
      const r = g.visRect;
      const w = r.x1 - r.x0;
      const h = r.y1 - r.y0;
      const isVert = h > w;
      const coord = isVert ? (r.x0 + r.x1) * 0.5 : (r.y0 + r.y1) * 0.5;
      const thick = isVert ? Math.max(0.35, w) : Math.max(0.35, h);
      const lo = isVert ? r.y0 : r.x0;
      const hi = isVert ? r.y1 : r.x1;
      const orient = isVert ? "V" : "H";
      const rgb = g.fillOp >= g.strokeOp ? g.fill : g.stroke;
      const op = Math.max(g.fillOp, g.strokeOp);
      const key = `${orient}_${global.DocxXml.rgbToHex(rgb)}_${Math.round(op * 25)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ coord, thick, lo, hi, seqno: g.seqno, rgb, op, orient });
    }

    const merged = [];
    for (const segs of groups.values()) {
      segs.sort((a, b) => a.coord - b.coord || a.lo - b.lo);
      const coordClusters = [];
      for (const seg of segs) {
        let placed = false;
        for (const cc of coordClusters) {
          if (Math.abs(seg.coord - cc[0].coord) <= 0.6 && Math.abs(seg.thick - cc[0].thick) <= 0.6) {
            cc.push(seg);
            placed = true;
            break;
          }
        }
        if (!placed) coordClusters.push([seg]);
      }

      for (const cc of coordClusters) {
        cc.sort((a, b) => a.lo - b.lo);
        let cur = { ...cc[0] };
        const flush = () => {
          const rect =
            cur.orient === "V"
              ? { x0: cur.coord - cur.thick * 0.5, y0: cur.lo, x1: cur.coord + cur.thick * 0.5, y1: cur.hi }
              : { x0: cur.lo, y0: cur.coord - cur.thick * 0.5, x1: cur.hi, y1: cur.coord + cur.thick * 0.5 };
          merged.push({ seqno: cur.seqno, rect, rgb: cur.rgb, op: cur.op });
        };
        for (let i = 1; i < cc.length; i++) {
          const s = cc[i];
          if (s.lo <= cur.hi + gapTol) {
            cur.hi = Math.max(cur.hi, s.hi);
            cur.seqno = Math.min(cur.seqno, s.seqno);
            cur.thick = Math.max(cur.thick, s.thick);
          } else {
            flush();
            cur = { ...s };
          }
        }
        flush();
      }
    }
    return merged;
  }

  function clusterRects(items, pad = 1.0, maxSeqGap = null) {
    const n = items.length;
    const visited = new Array(n).fill(false);
    const clusters = [];
    for (let i = 0; i < n; i++) {
      if (visited[i]) continue;
      const comp = [];
      const queue = [i];
      visited[i] = true;
      while (queue.length) {
        const u = queue.pop();
        comp.push(items[u]);
        for (let v = 0; v < n; v++) {
          if (!visited[v] && rectsOverlap(items[u].visRect, items[v].visRect, pad)) {
            if (maxSeqGap !== null && Math.abs(items[u].seqno - items[v].seqno) > maxSeqGap) {
              continue;
            }
            visited[v] = true;
            queue.push(v);
          }
        }
      }
      clusters.push(comp);
    }
    return clusters;
  }

  async function canvasToPngBytes(canvas) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const buf = await blob.arrayBuffer();
    return new Uint8Array(buf);
  }

  function traceOpsOnCanvas(ctx, ops, ox, oy) {
    ctx.beginPath();
    for (const it of ops) {
      if (it.op === "m") {
        ctx.moveTo(it.x - ox, it.y - oy);
      } else if (it.op === "l") {
        ctx.moveTo(it.x1 - ox, it.y1 - oy);
        ctx.lineTo(it.x2 - ox, it.y2 - oy);
      } else if (it.op === "c") {
        ctx.moveTo(it.x1 - ox, it.y1 - oy);
        ctx.bezierCurveTo(
          it.x2 - ox,
          it.y2 - oy,
          it.x3 - ox,
          it.y3 - oy,
          it.x4 - ox,
          it.y4 - oy
        );
      } else if (it.op === "re") {
        ctx.rect(it.x0 - ox, it.y0 - oy, it.x1 - it.x0, it.y1 - it.y0);
      } else if (it.op === "z") {
        ctx.closePath();
      }
    }
  }

  async function renderComplexClusterPng(clusterDraws, pageRect, dpi) {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const d of clusterDraws) {
      x0 = Math.min(x0, d.visRect.x0);
      y0 = Math.min(y0, d.visRect.y0);
      x1 = Math.max(x1, d.visRect.x1);
      y1 = Math.max(y1, d.visRect.y1);
    }
    const pad = 1.5;
    const clipR = {
      x0: Math.max(pageRect.x0, x0 - pad),
      y0: Math.max(pageRect.y0, y0 - pad),
      x1: Math.min(pageRect.x1, x1 + pad),
      y1: Math.min(pageRect.y1, y1 + pad),
    };
    const wPt = clipR.x1 - clipR.x0;
    const hPt = clipR.y1 - clipR.y0;
    if (wPt < 0.5 || hPt < 0.5) return null;

    const scale = dpi / 72;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(wPt * scale));
    canvas.height = Math.max(1, Math.round(hPt * scale));
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    const sorted = [...clusterDraws].sort((a, b) => a.seqno - b.seqno);
    for (const d of sorted) {
      ctx.save();
      ctx.beginPath();
      let cur = null;
      for (const it of d.ops) {
        if (it.op === "m") {
          ctx.moveTo(it.x - clipR.x0, it.y - clipR.y0);
          cur = [it.x, it.y];
        } else if (it.op === "l") {
          if (!cur || Math.abs(cur[0] - it.x1) > 0.05 || Math.abs(cur[1] - it.y1) > 0.05) {
            ctx.moveTo(it.x1 - clipR.x0, it.y1 - clipR.y0);
          }
          ctx.lineTo(it.x2 - clipR.x0, it.y2 - clipR.y0);
          cur = [it.x2, it.y2];
        } else if (it.op === "c") {
          if (!cur || Math.abs(cur[0] - it.x1) > 0.05 || Math.abs(cur[1] - it.y1) > 0.05) {
            ctx.moveTo(it.x1 - clipR.x0, it.y1 - clipR.y0);
          }
          ctx.bezierCurveTo(
            it.x2 - clipR.x0,
            it.y2 - clipR.y0,
            it.x3 - clipR.x0,
            it.y3 - clipR.y0,
            it.x4 - clipR.x0,
            it.y4 - clipR.y0
          );
          cur = [it.x4, it.y4];
        } else if (it.op === "re") {
          ctx.rect(it.x0 - clipR.x0, it.y0 - clipR.y0, it.x1 - it.x0, it.y1 - it.y0);
          cur = null;
        } else if (it.op === "z") {
          ctx.closePath();
        }
      }
      if (d.fill && d.fillOp >= 0.005) {
        const [r, g, b] = d.fill;
        ctx.fillStyle = `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${d.fillOp})`;
        ctx.fill(d.evenOdd ? "evenodd" : "nonzero");
      }
      if (d.stroke && d.strokeOp >= 0.005) {
        const [r, g, b] = d.stroke;
        ctx.strokeStyle = `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${d.strokeOp})`;
        ctx.lineWidth = Math.max(0.25, d.width || 0.75);
        ctx.stroke();
      }
      ctx.restore();
    }

    const bytes = await canvasToPngBytes(canvas);
    return { bbox: clipR, bytes };
  }

  function resolvePdfJsImageToCanvas(imgObj, maskRgb = null) {
    if (!imgObj) return null;
    if (typeof ImageBitmap !== "undefined" && imgObj instanceof ImageBitmap) {
      const c = document.createElement("canvas");
      c.width = imgObj.width;
      c.height = imgObj.height;
      c.getContext("2d").drawImage(imgObj, 0, 0);
      return c;
    }
    if (imgObj.bitmap) {
      const c = document.createElement("canvas");
      c.width = imgObj.bitmap.width || imgObj.width;
      c.height = imgObj.bitmap.height || imgObj.height;
      c.getContext("2d").drawImage(imgObj.bitmap, 0, 0);
      return c;
    }
    if (imgObj instanceof HTMLImageElement || imgObj instanceof HTMLCanvasElement) {
      const c = document.createElement("canvas");
      c.width = imgObj.width;
      c.height = imgObj.height;
      c.getContext("2d").drawImage(imgObj, 0, 0);
      return c;
    }
    if (imgObj.data && imgObj.width && imgObj.height) {
      const w = imgObj.width;
      const h = imgObj.height;
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      const out = ctx.createImageData(w, h);
      const dst = out.data;
      const src = imgObj.data;
      const n = w * h;
      if (src.length === n * 4) {
        dst.set(src);
      } else if (src.length === n * 3) {
        for (let i = 0, j = 0; i < n; i++, j += 4) {
          const s = i * 3;
          dst[j] = src[s];
          dst[j + 1] = src[s + 1];
          dst[j + 2] = src[s + 2];
          dst[j + 3] = 255;
        }
      } else if (src.length === n) {
        const mr = maskRgb ? Math.round(maskRgb[0] * 255) : 0;
        const mg = maskRgb ? Math.round(maskRgb[1] * 255) : 0;
        const mb = maskRgb ? Math.round(maskRgb[2] * 255) : 0;
        for (let i = 0, j = 0; i < n; i++, j += 4) {
          if (maskRgb) {
            dst[j] = mr;
            dst[j + 1] = mg;
            dst[j + 2] = mb;
            dst[j + 3] = src[i] > 127 ? 0 : 255;
          } else {
            dst[j] = src[i];
            dst[j + 1] = src[i];
            dst[j + 2] = src[i];
            dst[j + 3] = 255;
          }
        }
      } else {
        return null;
      }
      ctx.putImageData(out, 0, 0);
      return c;
    }
    return null;
  }

  async function processExtractedImage(srcCanvas, m, pageRect, fillAlpha, nonRectClip) {
    // Transform unit square corners
    const corners = [applyMat(m, 0, 0), applyMat(m, 1, 0), applyMat(m, 0, 1), applyMat(m, 1, 1)];
    const xs = corners.map((p) => p[0]);
    const ys = corners.map((p) => p[1]);
    const rawR = {
      x0: Math.min(...xs),
      y0: Math.min(...ys),
      x1: Math.max(...xs),
      y1: Math.max(...ys),
    };
    const visR = rectIntersect(rawR, pageRect);
    if (!visR || visR.x1 - visR.x0 < 0.5 || visR.y1 - visR.y0 < 0.5) return null;

    const rw = rawR.x1 - rawR.x0;
    const rh = rawR.y1 - rawR.y0;
    const isFlippedH = m[0] < -1e-4;
    const isFlippedV = m[3] > 1e-4; // normal PDF->y-down has m[3] < 0
    const isAxisAligned = Math.abs(m[1]) < 1e-3 && Math.abs(m[2]) < 1e-3;
    const rotDeg = isAxisAligned ? 0 : (Math.atan2(m[1], m[0]) * 180) / Math.PI;

    let work = document.createElement("canvas");
    work.width = srcCanvas.width;
    work.height = srcCanvas.height;
    const wctx = work.getContext("2d");
    wctx.save();
    wctx.globalAlpha = Math.max(0, Math.min(1, fillAlpha));
    if (isFlippedH || isFlippedV) {
      wctx.translate(isFlippedH ? work.width : 0, isFlippedV ? work.height : 0);
      wctx.scale(isFlippedH ? -1 : 1, isFlippedV ? -1 : 1);
    }
    wctx.drawImage(srcCanvas, 0, 0);
    wctx.restore();

    // Non-rectangular clip mask if applicable
    if (nonRectClip && nonRectClip.bbox) {
      const inter = rectIntersect(rawR, nonRectClip.bbox);
      const cArea = rectArea(nonRectClip.bbox);
      if (
        inter &&
        rectArea(inter) >= 0.65 * Math.max(1e-3, rectArea(visR)) &&
        cArea <= 1.35 * Math.max(1e-3, rectArea(rawR))
      ) {
        const masked = document.createElement("canvas");
        masked.width = work.width;
        masked.height = work.height;
        const mctx = masked.getContext("2d");
        mctx.save();
        mctx.scale(work.width / Math.max(0.1, rw), work.height / Math.max(0.1, rh));
        traceOpsOnCanvas(mctx, nonRectClip.ops, rawR.x0, rawR.y0);
        mctx.clip();
        mctx.drawImage(work, 0, 0, rw, rh);
        mctx.restore();
        work = masked;
      }
    }

    // Crop proportionally if image extends outside page bounds
    let outCanvas = work;
    if (
      isAxisAligned &&
      (rawR.x0 < pageRect.x0 - 0.5 ||
        rawR.y0 < pageRect.y0 - 0.5 ||
        rawR.x1 > pageRect.x1 + 0.5 ||
        rawR.y1 > pageRect.y1 + 0.5)
    ) {
      const cx0 = Math.max(0, Math.round(((visR.x0 - rawR.x0) * work.width) / rw));
      const cy0 = Math.max(0, Math.round(((visR.y0 - rawR.y0) * work.height) / rh));
      const cx1 = Math.min(work.width, Math.round(((visR.x1 - rawR.x0) * work.width) / rw));
      const cy1 = Math.min(work.height, Math.round(((visR.y1 - rawR.y0) * work.height) / rh));
      if (cx1 > cx0 && cy1 > cy0) {
        const cropped = document.createElement("canvas");
        cropped.width = cx1 - cx0;
        cropped.height = cy1 - cy0;
        cropped
          .getContext("2d")
          .drawImage(work, cx0, cy0, cx1 - cx0, cy1 - cy0, 0, 0, cx1 - cx0, cy1 - cy0);
        outCanvas = cropped;
      }
    }

    const bytes = await canvasToPngBytes(outCanvas);
    return {
      bbox: isAxisAligned ? visR : rawR,
      bytes,
      rotDeg,
    };
  }

  function srgbRelLum(rgb) {
    const ch = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    return 0.2126 * ch(rgb[0]) + 0.7152 * ch(rgb[1]) + 0.0722 * ch(rgb[2]);
  }

  function wcagContrast(c1, c2) {
    const l1 = srgbRelLum(c1);
    const l2 = srgbRelLum(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function sampleDecomposedBgRgb(xPt, yPt, wPt, hPt, baseBgRgb, filledDraws) {
    let rgb = [...baseBgRgb];
    const px = xPt + wPt * 0.5;
    const py = yPt - hPt * 0.35;
    for (const d of filledDraws) {
      if (!d.fill || d.fillOp < 0.05) continue;
      const r = d.visRect;
      if (px >= r.x0 && px <= r.x1 && py >= r.y0 && py <= r.y1) {
        const a = Math.max(0, Math.min(1, d.fillOp));
        rgb = [
          rgb[0] * (1 - a) + d.fill[0] * a,
          rgb[1] * (1 - a) + d.fill[1] * a,
          rgb[2] * (1 - a) + d.fill[2] * a,
        ];
      }
    }
    return rgb;
  }

  function ensureVisibleColor(rgb, bgRgb) {
    if (wcagContrast(rgb, bgRgb) >= 1.35) return rgb;
    return srgbRelLum(bgRgb) < 0.45 ? [1, 1, 1] : [0, 0, 0];
  }

  function extractConstructedOps(opsArr, coordsArr, ctm, cursor) {
    const OPS = global.pdfjsLib.OPS;
    const out = [];
    let ci = 0;
    let curX = cursor ? cursor.curX : 0;
    let curY = cursor ? cursor.curY : 0;
    let subStartX = cursor ? cursor.subStartX : 0;
    let subStartY = cursor ? cursor.subStartY : 0;

    for (let k = 0; k < opsArr.length; k++) {
      const code = opsArr[k];
      if (code === OPS.moveTo) {
        const [x, y] = applyMat(ctm, coordsArr[ci++], coordsArr[ci++]);
        out.push({ op: "m", x, y });
        curX = x;
        curY = y;
        subStartX = x;
        subStartY = y;
      } else if (code === OPS.lineTo) {
        const [x2, y2] = applyMat(ctm, coordsArr[ci++], coordsArr[ci++]);
        out.push({ op: "l", x1: curX, y1: curY, x2, y2 });
        curX = x2;
        curY = y2;
      } else if (code === OPS.curveTo) {
        const [x2, y2] = applyMat(ctm, coordsArr[ci++], coordsArr[ci++]);
        const [x3, y3] = applyMat(ctm, coordsArr[ci++], coordsArr[ci++]);
        const [x4, y4] = applyMat(ctm, coordsArr[ci++], coordsArr[ci++]);
        out.push({ op: "c", x1: curX, y1: curY, x2, y2, x3, y3, x4, y4 });
        curX = x4;
        curY = y4;
      } else if (code === OPS.curveTo2) {
        const [x2, y2] = applyMat(ctm, coordsArr[ci++], coordsArr[ci++]);
        const [x4, y4] = applyMat(ctm, coordsArr[ci++], coordsArr[ci++]);
        out.push({ op: "c", x1: curX, y1: curY, x2, y2, x3: x4, y3: y4, x4, y4 });
        curX = x4;
        curY = y4;
      } else if (code === OPS.curveTo3) {
        const [x2, y2] = applyMat(ctm, coordsArr[ci++], coordsArr[ci++]);
        const [x4, y4] = applyMat(ctm, coordsArr[ci++], coordsArr[ci++]);
        out.push({ op: "c", x1: curX, y1: curY, x2: curX, y2: curY, x3: x2, y3: y2, x4, y4 });
        curX = x4;
        curY = y4;
      } else if (code === OPS.closePath) {
        out.push({ op: "z" });
        curX = subStartX;
        curY = subStartY;
      } else if (code === OPS.rectangle) {
        const rx = coordsArr[ci++];
        const ry = coordsArr[ci++];
        const rw = coordsArr[ci++];
        const rh = coordsArr[ci++];
        const p0 = applyMat(ctm, rx, ry);
        const p1 = applyMat(ctm, rx + rw, ry);
        const p2 = applyMat(ctm, rx + rw, ry + rh);
        const p3 = applyMat(ctm, rx, ry + rh);
        const axisAligned = Math.abs(ctm[1]) < 1e-4 && Math.abs(ctm[2]) < 1e-4;
        if (axisAligned) {
          out.push({
            op: "re",
            x0: Math.min(p0[0], p2[0]),
            y0: Math.min(p0[1], p2[1]),
            x1: Math.max(p0[0], p2[0]),
            y1: Math.max(p0[1], p2[1]),
          });
        } else {
          out.push({ op: "m", x: p0[0], y: p0[1] });
          out.push({ op: "l", x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1] });
          out.push({ op: "l", x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1] });
          out.push({ op: "l", x1: p2[0], y1: p2[1], x2: p3[0], y2: p3[1] });
          out.push({ op: "z" });
        }
        curX = p0[0];
        curY = p0[1];
        subStartX = p0[0];
        subStartY = p0[1];
      }
    }
    if (cursor) {
      cursor.curX = curX;
      cursor.curY = curY;
      cursor.subStartX = subStartX;
      cursor.subStartY = subStartY;
    }
    return out;
  }

  let tesseractLoadPromise = null;
  function loadTesseract() {
    if (global.Tesseract) return Promise.resolve(global.Tesseract);
    if (tesseractLoadPromise) return tesseractLoadPromise;
    tesseractLoadPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
      s.onload = () => resolve(global.Tesseract);
      s.onerror = () => reject(new Error("Failed to load Tesseract.js for OCR"));
      document.head.appendChild(s);
    });
    return tesseractLoadPromise;
  }

  function mapOcrLang(tag) {
    const t = String(tag || "auto").toLowerCase();
    if (t === "ar-sa" || t === "ara") return "ara";
    if (t === "fr-fr" || t === "fra") return "fra";
    if (t === "en-us" || t === "eng") return "eng";
    return "eng+fra";
  }

  function eraseWordsOnCanvas(canvas, words) {
    if (!words || !words.length) return;
    const ctx = canvas.getContext("2d");
    const cw = canvas.width;
    const ch = canvas.height;
    const img = ctx.getImageData(0, 0, cw, ch);
    const data = img.data;
    for (const w of words) {
      const pad = 2;
      const x0 = Math.max(0, Math.floor(w.bbox.x0) - pad);
      const y0 = Math.max(0, Math.floor(w.bbox.y0) - pad);
      const x1 = Math.min(cw - 1, Math.ceil(w.bbox.x1) + pad);
      const y1 = Math.min(ch - 1, Math.ceil(w.bbox.y1) + pad);
      // Sample border pixels for median background fill
      const rs = [],
        gs = [],
        bs = [];
      for (let x = x0; x <= x1; x++) {
        for (const y of [Math.max(0, y0 - 1), Math.min(ch - 1, y1 + 1)]) {
          const idx = (y * cw + x) * 4;
          rs.push(data[idx]);
          gs.push(data[idx + 1]);
          bs.push(data[idx + 2]);
        }
      }
      rs.sort((a, b) => a - b);
      gs.sort((a, b) => a - b);
      bs.sort((a, b) => a - b);
      const mid = Math.floor(rs.length / 2);
      const mr = rs[mid] ?? 255;
      const mg = gs[mid] ?? 255;
      const mb = bs[mid] ?? 255;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const idx = (y * cw + x) * 4;
          data[idx] = mr;
          data[idx + 1] = mg;
          data[idx + 2] = mb;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  async function convertPdfArrayBuffer(
    arrayBuffer,
    { dpi = 300, ocrMode = "auto", ocrLang = "auto", title = "converted", onProgress, shouldCancel }
  ) {
    const pdfjsLib = global.pdfjsLib;
    if (!pdfjsLib) throw new Error("PDF.js library not loaded");

    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
    const pdfDoc = await loadingTask.promise;
    const numPages = pdfDoc.numPages;

    let docId = 0;
    let relId = 2; // rId1 styles, rId2 settings
    const nextDocId = () => ++docId;
    const nextRelId = () => `rId${++relId}`;

    const pages = [];
    const mediaBlobs = [];
    const docRels = [
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>',
    ];

    let totalPics = 0;
    let totalShapes = 0;
    let totalTextboxes = 0;
    const ocrPages = [];

    for (let pageNo = 1; pageNo <= numPages; pageNo++) {
      if (shouldCancel && shouldCancel()) {
        throw new Error("Conversion cancelled by user.");
      }
      if (onProgress) {
        onProgress(pageNo, numPages, `Processing page ${pageNo}/${numPages}...`);
      }

      const page = await pdfDoc.getPage(pageNo);
      const viewport = page.getViewport({ scale: 1.0 });
      const pw = viewport.width;
      const ph = viewport.height;
      const pageRect = { x0: 0, y0: 0, x1: pw, y1: ph };
      const vpTransform = viewport.transform;

      // Render in-memory reference canvas to resolve page objects and provide contrast/OCR buffer
      const refScale = 1.5;
      const refViewport = page.getViewport({ scale: refScale });
      const refCanvas = document.createElement("canvas");
      refCanvas.width = Math.max(1, Math.round(refViewport.width));
      refCanvas.height = Math.max(1, Math.round(refViewport.height));
      const bgCtx = refCanvas.getContext("2d");
      await page.render({ canvasContext: bgCtx, viewport: refViewport }).promise;

      const opList = await page.getOperatorList();
      const OPS = pdfjsLib.OPS;

      const makeInitialState = () => ({
        ctm: [...vpTransform],
        fillRgb: [0, 0, 0],
        strokeRgb: [0, 0, 0],
        fillAlpha: 1.0,
        strokeAlpha: 1.0,
        lineWidth: 1.0,
        lineCap: 0,
        lineJoin: 0,
        dashArray: null,
        clipRect: { ...pageRect },
        nonRectClip: null,
        textRenderingMode: 0,
        textLeading: 0,
        textMatrix: [1, 0, 0, 1, 0, 0],
        textLineMatrix: [1, 0, 0, 1, 0, 0],
        fontSize: 12,
        fontName: "",
      });

      const cloneState = (s) => ({
        ctm: [...s.ctm],
        fillRgb: [...s.fillRgb],
        strokeRgb: [...s.strokeRgb],
        fillAlpha: s.fillAlpha,
        strokeAlpha: s.strokeAlpha,
        lineWidth: s.lineWidth,
        lineCap: s.lineCap,
        lineJoin: s.lineJoin,
        dashArray: s.dashArray ? [...s.dashArray] : null,
        clipRect: s.clipRect ? { ...s.clipRect } : null,
        nonRectClip: s.nonRectClip,
        textRenderingMode: s.textRenderingMode,
        textLeading: s.textLeading,
        textMatrix: [...s.textMatrix],
        textLineMatrix: [...s.textLineMatrix],
        fontSize: s.fontSize,
        fontName: s.fontName,
      });

      let state = makeInitialState();
      const stateStack = [];
      let currentPathOps = [];
      const pathCursor = { curX: 0, curY: 0, subStartX: 0, subStartY: 0 };
      let seqCounter = 0;

      let hasCustomPageBg = false;
      let pageBgRgb = [1, 1, 1];
      let pageBgSeq = -10;
      const gridSegs = [];
      const hairlineSegs = [];
      const nativeDraws = [];
      const complexDraws = [];
      const rasterItems = [];
      const textHints = [];

      const flushPaint = (doFill, doStroke, evenOdd, closePath) => {
        if (!currentPathOps.length) return;
        const ops = currentPathOps;
        currentPathOps = [];
        const seqno = seqCounter++;
        const fop = doFill ? state.fillAlpha : 0.0;
        const sop = doStroke ? state.strokeAlpha : 0.0;
        if (fop < 0.005 && sop < 0.005) return;

        const rawR = opsBBox(ops);
        if (!rawR) return;
        const rawW = rawR.x1 - rawR.x0;
        const rawH = rawR.y1 - rawR.y0;
        const clipR = state.clipRect || pageRect;

        let visR = null;
        const isAxisLine = (rawW < 0.1 && rawH >= 0.1) || (rawH < 0.1 && rawW >= 0.1);
        if (isAxisLine) {
          const expanded = { x0: rawR.x0 - 0.5, y0: rawR.y0 - 0.5, x1: rawR.x1 + 0.5, y1: rawR.y1 + 0.5 };
          if (!rectsOverlap(expanded, clipR, 0)) return;
          visR = {
            x0: Math.max(clipR.x0, rawR.x0),
            y0: Math.max(clipR.y0, rawR.y0),
            x1: Math.min(clipR.x1, rawR.x1),
            y1: Math.min(clipR.y1, rawR.y1),
          };
          if (visR.x1 < visR.x0 || visR.y1 < visR.y0 || (visR.x1 - visR.x0 < 0.1 && visR.y1 - visR.y0 < 0.1)) {
            return;
          }
        } else {
          visR = rectIntersect(rawR, clipR);
          if (!visR || (visR.x1 - visR.x0 < 0.1 && visR.y1 - visR.y0 < 0.1)) return;
        }

        const vw = visR.x1 - visR.x0;
        const vh = visR.y1 - visR.y0;

        // Full-page background fill
        if (vw >= pw * 0.95 && vh >= ph * 0.95 && fop >= 0.95 && sop < 0.005 && seqno <= 6) {
          const fr = state.fillRgb;
          if (!(fr[0] >= 0.985 && fr[1] >= 0.985 && fr[2] >= 0.985)) {
            hasCustomPageBg = true;
            pageBgRgb = [...fr];
            pageBgSeq = Math.min(pageBgSeq, seqno);
          }
          return;
        }

        // Substitute non-rectangular clip geometry when filled 're' covers the clip
        let finalOps = ops;
        let finalVisR = visR;
        if (
          doFill &&
          !doStroke &&
          ops.length === 1 &&
          ops[0].op === "re" &&
          state.nonRectClip &&
          state.nonRectClip.bbox
        ) {
          const cBbox = state.nonRectClip.bbox;
          const inter = rectIntersect(rawR, cBbox);
          if (inter && rectArea(inter) >= 0.92 * Math.max(1e-3, rectArea(cBbox))) {
            finalOps = state.nonRectClip.ops;
            finalVisR = rectIntersect(cBbox, clipR) || visR;
          }
        }

        const scale = Math.max(0.01, matScale(state.ctm));
        const dashesScaled = state.dashArray ? state.dashArray.map((v) => v * scale) : null;
        const rec = {
          seqno,
          ops: finalOps,
          rect: rawR,
          visRect: finalVisR,
          fill: fop >= 0.005 ? [...state.fillRgb] : null,
          fillOp: fop,
          stroke: sop >= 0.005 ? [...state.strokeRgb] : null,
          strokeOp: sop,
          width: Math.max(0.25, state.lineWidth * scale),
          dashes: dashesScaled,
          lineCap: state.lineCap,
          lineJoin: state.lineJoin,
          closePath: Boolean(closePath),
          evenOdd: Boolean(evenOdd),
        };

        const minDim = Math.min(finalVisR.x1 - finalVisR.x0, finalVisR.y1 - finalVisR.y0);
        const maxDim = Math.max(finalVisR.x1 - finalVisR.x0, finalVisR.y1 - finalVisR.y0);

        if (
          finalOps.length === 1 &&
          (finalOps[0].op === "re" || finalOps[0].op === "l") &&
          minDim <= 1.5 &&
          maxDim >= 8.0 &&
          Math.max(fop, sop) <= 0.35
        ) {
          gridSegs.push(rec);
        } else if (
          finalOps.length === 1 &&
          finalOps[0].op === "re" &&
          rec.fill !== null &&
          rec.stroke === null &&
          minDim <= 3.5 &&
          maxDim >= 4.0 &&
          maxDim >= 3.0 * Math.max(0.1, minDim)
        ) {
          hairlineSegs.push(rec);
        } else if (finalOps.length > 400) {
          complexDraws.push(rec);
        } else {
          nativeDraws.push(rec);
        }
      };

      const fnArr = opList.fnArray;
      const argsArr = opList.argsArray;

      for (let i = 0; i < fnArr.length; i++) {
        const fn = fnArr[i];
        const args = argsArr[i];

        if (fn === OPS.save) {
          stateStack.push(cloneState(state));
        } else if (fn === OPS.restore) {
          if (stateStack.length) state = stateStack.pop();
        } else if (fn === OPS.transform) {
          state.ctm = matMul(state.ctm, args);
        } else if (fn === OPS.paintFormXObjectBegin) {
          stateStack.push(cloneState(state));
          if (args && args[0]) {
            state.ctm = matMul(state.ctm, args[0]);
          }
          if (args && args[1]) {
            const b = args[1];
            const p0 = applyMat(state.ctm, b[0], b[1]);
            const p1 = applyMat(state.ctm, b[2], b[3]);
            const fRect = {
              x0: Math.min(p0[0], p1[0]),
              y0: Math.min(p0[1], p1[1]),
              x1: Math.max(p0[0], p1[0]),
              y1: Math.max(p0[1], p1[1]),
            };
            state.clipRect = state.clipRect ? rectIntersect(state.clipRect, fRect) || fRect : fRect;
          }
        } else if (fn === OPS.paintFormXObjectEnd) {
          if (stateStack.length) state = stateStack.pop();
        } else if (fn === OPS.beginGroup) {
          stateStack.push(cloneState(state));
          if (args && args[0] && args[0].matrix) {
            state.ctm = matMul(state.ctm, args[0].matrix);
          }
        } else if (fn === OPS.endGroup) {
          if (stateStack.length) state = stateStack.pop();
        } else if (fn === OPS.setGState && args && Array.isArray(args[0])) {
          for (const [k, v] of args[0]) {
            if (k === "ca") state.fillAlpha *= Number(v);
            else if (k === "CA") state.strokeAlpha *= Number(v);
            else if (k === "LW") state.lineWidth = Number(v);
            else if (k === "LC") state.lineCap = v;
            else if (k === "LJ") state.lineJoin = v;
            else if (k === "D" && Array.isArray(v)) state.dashArray = v[0];
          }
        } else if (fn === OPS.setLineWidth) {
          state.lineWidth = Number(args[0]);
        } else if (fn === OPS.setLineCap) {
          state.lineCap = args[0];
        } else if (fn === OPS.setLineJoin) {
          state.lineJoin = args[0];
        } else if (fn === OPS.setDash) {
          state.dashArray = Array.isArray(args[0]) ? args[0] : null;
        } else if (fn === OPS.setFillRGBColor) {
          state.fillRgb = parseRgb(args);
        } else if (fn === OPS.setStrokeRGBColor) {
          state.strokeRgb = parseRgb(args);
        } else if (fn === OPS.setFillGray) {
          state.fillRgb = parseGray(args);
        } else if (fn === OPS.setStrokeGray) {
          state.strokeRgb = parseGray(args);
        } else if (fn === OPS.setFillCMYKColor) {
          state.fillRgb = parseCmyk(args);
        } else if (fn === OPS.setStrokeCMYKColor) {
          state.strokeRgb = parseCmyk(args);
        } else if (fn === OPS.constructPath) {
          const moreOps = extractConstructedOps(args[0] || [], args[1] || [], state.ctm, pathCursor);
          for (const opItem of moreOps) currentPathOps.push(opItem);
        } else if (fn === OPS.clip || fn === OPS.eoClip) {
          const cb = opsBBox(currentPathOps);
          if (cb) {
            state.clipRect = state.clipRect ? rectIntersect(state.clipRect, cb) || cb : cb;
            const isSimpleRe = currentPathOps.length === 1 && currentPathOps[0].op === "re";
            if (!isSimpleRe && currentPathOps.length <= 200) {
              state.nonRectClip = { bbox: cb, ops: currentPathOps };
            }
          }
        } else if (fn === OPS.endPath) {
          currentPathOps = [];
        } else if (fn === OPS.fill) {
          flushPaint(true, false, false, false);
        } else if (fn === OPS.eoFill) {
          flushPaint(true, false, true, false);
        } else if (fn === OPS.stroke) {
          flushPaint(false, true, false, false);
        } else if (fn === OPS.closeStroke) {
          flushPaint(false, true, false, true);
        } else if (fn === OPS.fillStroke) {
          flushPaint(true, true, false, false);
        } else if (fn === OPS.eoFillStroke) {
          flushPaint(true, true, true, false);
        } else if (fn === OPS.closeFillStroke) {
          flushPaint(true, true, false, true);
        } else if (fn === OPS.closeEOFillStroke) {
          flushPaint(true, true, true, true);
        } else if (
          fn === OPS.paintImageXObject ||
          fn === OPS.paintInlineImageXObject ||
          fn === OPS.paintImageMaskXObject ||
          fn === OPS.paintJpegXObject
        ) {
          const seqno = seqCounter++;
          let rawImg = null;
          let maskRgb = null;
          if (fn === OPS.paintInlineImageXObject) {
            rawImg = args[0];
          } else if (fn === OPS.paintImageMaskXObject) {
            rawImg = args[0];
            maskRgb = state.fillRgb;
          } else {
            const objId = args[0];
            if (page.objs.has(objId)) rawImg = page.objs.get(objId);
            else if (page.commonObjs.has(objId)) rawImg = page.commonObjs.get(objId);
          }
          const srcCanvas = resolvePdfJsImageToCanvas(rawImg, maskRgb);
          if (srcCanvas) {
            rasterItems.push({
              seqno,
              srcCanvas,
              m: [...state.ctm],
              fillAlpha: state.fillAlpha,
              nonRectClip: state.nonRectClip,
            });
          }
        } else if (fn === OPS.beginText) {
          state.textMatrix = [1, 0, 0, 1, 0, 0];
          state.textLineMatrix = [1, 0, 0, 1, 0, 0];
        } else if (fn === OPS.setFont) {
          state.fontName = args[0] || "";
          state.fontSize = Number(args[1] || 12);
        } else if (fn === OPS.setTextRenderingMode) {
          state.textRenderingMode = Number(args[0] || 0);
        } else if (fn === OPS.setLeading) {
          state.textLeading = Number(args[0] || 0);
        } else if (fn === OPS.setTextMatrix) {
          state.textMatrix = [...args];
          state.textLineMatrix = [...args];
        } else if (fn === OPS.moveText) {
          state.textLineMatrix = matMul(state.textLineMatrix, [1, 0, 0, 1, args[0], args[1]]);
          state.textMatrix = [...state.textLineMatrix];
        } else if (fn === OPS.setLeadingMoveText) {
          state.textLeading = -Number(args[1] || 0);
          state.textLineMatrix = matMul(state.textLineMatrix, [1, 0, 0, 1, args[0], args[1]]);
          state.textMatrix = [...state.textLineMatrix];
        } else if (fn === OPS.nextLine) {
          state.textLineMatrix = matMul(state.textLineMatrix, [1, 0, 0, 1, 0, -state.textLeading]);
          state.textMatrix = [...state.textLineMatrix];
        } else if (fn === OPS.showText || fn === OPS.showSpacedText) {
          const seqno = seqCounter++;
          const tm = matMul(state.ctm, state.textMatrix);
          let txt = "";
          let adv = 0;
          if (args && Array.isArray(args[0])) {
            for (const g of args[0]) {
              if (typeof g === "number") {
                adv -= (g / 1000) * state.fontSize;
              } else if (g && typeof g === "object") {
                if (g.unicode) txt += g.unicode;
                if (typeof g.width === "number") adv += (g.width / 1000) * state.fontSize;
              }
            }
          }
          textHints.push({
            seqno,
            x: tm[4],
            y: tm[5],
            text: txt.trim(),
            colorRgb: [...state.fillRgb],
            colorHex: global.DocxXml.rgbToHex(state.fillRgb),
            alpha: state.fillAlpha,
            invisible: state.textRenderingMode === 3 || state.fillAlpha < 0.01,
          });
          if (adv !== 0) {
            state.textMatrix = matMul(state.textMatrix, [1, 0, 0, 1, adv, 0]);
          }
        }
      }

      // Extract native text via getTextContent
      const textContent = await page.getTextContent({ includeMarkedContent: false });
      const baseBgRgb = hasCustomPageBg ? pageBgRgb : [1, 1, 1];
      const filledDraws = [...nativeDraws, ...complexDraws].filter((d) => d.fill !== null);
      filledDraws.sort((a, b) => a.seqno - b.seqno);

      const rawItems = [];
      for (const it of textContent.items || []) {
        if (!it.str || !it.str.trim()) continue;
        const m = matMul(vpTransform, it.transform);
        const sizePt = Math.hypot(m[0], m[1]) || Math.hypot(m[2], m[3]) || it.height || 11;
        const angleRad = Math.atan2(m[1], m[0]);
        const fontMeta = page.commonObjs.has(it.fontName) ? page.commonObjs.get(it.fontName) : null;
        const realFontName = (fontMeta && fontMeta.name) || it.fontName || "";
        const styleInfo = resolveWordFont(realFontName);

        // Match nearest visible textHint (prefer matching text & higher seqno on ties)
        const itemTrim = it.str.trim();
        let bestHint = null;
        let bestScore = Infinity;
        for (const h of textHints) {
          if (h.invisible) continue;
          const dist = Math.hypot(h.x - m[4], h.y - m[5]);
          if (dist > Math.max(40, sizePt * 4)) continue;
          const txtMatch = h.text && (h.text === itemTrim || h.text.includes(itemTrim) || itemTrim.includes(h.text));
          const penalty = txtMatch ? 0 : 12;
          const score = dist + penalty - h.seqno * 1e-4;
          if (score < bestScore) {
            bestScore = score;
            bestHint = h;
          }
        }
        let rgb = bestHint ? bestHint.colorRgb : [0, 0, 0];
        const bgRgb = sampleDecomposedBgRgb(m[4], m[5], it.width || sizePt, sizePt, baseBgRgb, filledDraws);
        rgb = ensureVisibleColor(rgb, bgRgb);

        rawItems.push({
          text: it.str,
          x: m[4],
          y: m[5], // baseline y-down
          w: Math.max(1, it.width || it.str.length * sizePt * 0.5),
          sizePt,
          angleDeg: (angleRad * 180) / Math.PI,
          wordFont: styleInfo.wordFont,
          bold: styleInfo.bold,
          italic: styleInfo.italic,
          colorHex: global.DocxXml.rgbToHex(rgb),
        });
      }

      // Group native text items into lines by angle + baseline perp
      const angleBuckets = new Map();
      for (const it of rawItems) {
        const bKey = Math.round(it.angleDeg * 2); // 0.5 deg buckets
        if (!angleBuckets.has(bKey)) angleBuckets.set(bKey, []);
        angleBuckets.get(bKey).push(it);
      }

      const nativeLines = [];
      for (const bucketItems of angleBuckets.values()) {
        const rad = (bucketItems[0].angleDeg * Math.PI) / 180;
        const cosA = Math.cos(rad);
        const sinA = Math.sin(rad);
        const projected = bucketItems.map((it) => ({
          ...it,
          along: it.x * cosA + it.y * sinA,
          perp: -it.x * sinA + it.y * cosA,
        }));
        projected.sort((a, b) => a.perp - b.perp || a.along - b.along);

        const rowClusters = [];
        for (const it of projected) {
          const tol = Math.max(1.5, 0.28 * it.sizePt);
          let matched = null;
          for (const rc of rowClusters) {
            if (Math.abs(it.perp - rc.perpMean) <= tol) {
              matched = rc;
              break;
            }
          }
          if (matched) {
            matched.items.push(it);
            matched.perpMean =
              matched.items.reduce((acc, x) => acc + x.perp, 0) / matched.items.length;
          } else {
            rowClusters.push({ perpMean: it.perp, items: [it] });
          }
        }

        for (const rc of rowClusters) {
          rc.items.sort((a, b) => a.along - b.along);
          // Split segments on large horizontal gaps
          let seg = [rc.items[0]];
          const segments = [];
          for (let i = 1; i < rc.items.length; i++) {
            const prev = rc.items[i - 1];
            const cur = rc.items[i];
            const gap = cur.along - (prev.along + prev.w);
            const avgSz = (prev.sizePt + cur.sizePt) * 0.5;
            if (gap > Math.max(8, 0.65 * avgSz)) {
              segments.push(seg);
              seg = [cur];
            } else {
              if (gap > Math.max(1.2, 0.16 * avgSz) && !prev.text.endsWith(" ") && !cur.text.startsWith(" ")) {
                seg.push({ ...prev, text: " ", w: gap, x: prev.x + prev.w, colorHex: cur.colorHex });
              }
              seg.push(cur);
            }
          }
          segments.push(seg);

          for (const sItems of segments) {
            const fullTxt = sItems.map((x) => x.text).join("");
            if (!fullTxt.trim()) continue;
            const maxSz = Math.max(...sItems.map((x) => x.sizePt));
            const totalW =
              sItems[sItems.length - 1].along + sItems[sItems.length - 1].w - sItems[0].along;
            const x0 = sItems[0].x;
            const yBaseline = sItems[0].y;
            const isRtl = /[\u0600-\u06FF]/.test(fullTxt);

            // Merge adjacent runs with same styling
            const runs = [];
            for (const x of sItems) {
              const last = runs[runs.length - 1];
              if (
                last &&
                last.wordFont === x.wordFont &&
                last.bold === x.bold &&
                last.italic === x.italic &&
                Math.abs(last.sizePt - x.sizePt) < 0.25 &&
                last.colorHex === x.colorHex
              ) {
                last.text += x.text;
              } else {
                runs.push({
                  text: x.text,
                  wordFont: x.wordFont,
                  bold: x.bold,
                  italic: x.italic,
                  sizePt: x.sizePt,
                  colorHex: x.colorHex,
                  isRtl,
                });
              }
            }
            nativeLines.push({
              xPt: Math.max(0, x0 - 1.0),
              yPt: yBaseline - maxSz * 0.92,
              wPt: Math.max(18, totalW * 1.15 + 8),
              hPt: Math.max(10, maxSz * 1.38),
              lineSpacingTwips: Math.round(maxSz * 1.18 * global.DocxXml.PT_TO_TWIPS),
              rotDeg: Math.abs(sItems[0].angleDeg) > 0.5 ? sItems[0].angleDeg : 0,
              isRtl,
              runs,
            });
          }
        }
      }

      // Check OCR need
      const isImageOnly = nativeLines.length === 0;
      const needOcr = (isImageOnly && ocrMode !== "off") || ocrMode === "force";
      const ocrBoxes = [];

      // Convert rasterItems into rendered PNG items
      const renderedRasters = [];
      for (const rItem of rasterItems) {
        const res = await processExtractedImage(
          rItem.srcCanvas,
          rItem.m,
          pageRect,
          rItem.fillAlpha,
          rItem.nonRectClip
        );
        if (res) {
          renderedRasters.push({ seqno: rItem.seqno, ...res, srcCanvas: rItem.srcCanvas });
        }
      }

      if (needOcr) {
        if (onProgress) {
          onProgress(pageNo, numPages, `Running browser OCR on page ${pageNo}/${numPages}...`);
        }
        const Tesseract = await loadTesseract();
        const langArg = mapOcrLang(ocrLang);

        // If a single raster covers >50% of page, OCR it directly; otherwise OCR refCanvas
        const pageArea = pw * ph;
        let coverIdx = -1;
        for (let ri = 0; ri < renderedRasters.length; ri++) {
          if (rectArea(renderedRasters[ri].bbox) > 0.5 * pageArea) {
            coverIdx = ri;
            break;
          }
        }

        if (coverIdx >= 0) {
          const target = renderedRasters[coverIdx];
          const ocrRes = await Tesseract.recognize(target.srcCanvas, langArg);
          const words = (ocrRes && ocrRes.data && ocrRes.data.words) || [];
          const lines = (ocrRes && ocrRes.data && ocrRes.data.lines) || [];
          if (lines.length) {
            ocrPages.push(pageNo);
            eraseWordsOnCanvas(target.srcCanvas, words);
            target.bytes = await canvasToPngBytes(target.srcCanvas);
            const sx = (target.bbox.x1 - target.bbox.x0) / target.srcCanvas.width;
            const sy = (target.bbox.y1 - target.bbox.y0) / target.srcCanvas.height;
            for (const ln of lines) {
              const txt = (ln.text || "").trim();
              if (!txt) continue;
              const isRtl = /[\u0600-\u06FF]/.test(txt);
              const lh = Math.max(8, (ln.bbox.y1 - ln.bbox.y0) * sy);
              const lw = Math.max(18, (ln.bbox.x1 - ln.bbox.x0) * sx * 1.15 + 8);
              const sz = Math.max(7, lh * 0.85);
              ocrBoxes.push({
                xPt: target.bbox.x0 + ln.bbox.x0 * sx,
                yPt: target.bbox.y0 + ln.bbox.y0 * sy,
                wPt: lw,
                hPt: lh * 1.3,
                lineSpacingTwips: Math.round(sz * 1.18 * global.DocxXml.PT_TO_TWIPS),
                rotDeg: 0,
                isRtl,
                runs: [
                  {
                    text: txt,
                    wordFont: isRtl ? "Dubai" : "Arial",
                    bold: false,
                    italic: false,
                    sizePt: sz,
                    colorHex: "000000",
                    isRtl,
                  },
                ],
              });
            }
          }
        } else {
          const ocrRes = await Tesseract.recognize(refCanvas, langArg);
          const words = (ocrRes && ocrRes.data && ocrRes.data.words) || [];
          const lines = (ocrRes && ocrRes.data && ocrRes.data.lines) || [];
          if (lines.length) {
            ocrPages.push(pageNo);
            eraseWordsOnCanvas(refCanvas, words);
            const cleanedBytes = await canvasToPngBytes(refCanvas);
            renderedRasters.unshift({
              seqno: -5,
              bbox: { ...pageRect },
              bytes: cleanedBytes,
              rotDeg: 0,
            });
            const sx = pw / refCanvas.width;
            const sy = ph / refCanvas.height;
            for (const ln of lines) {
              const txt = (ln.text || "").trim();
              if (!txt) continue;
              const isRtl = /[\u0600-\u06FF]/.test(txt);
              const lh = Math.max(8, (ln.bbox.y1 - ln.bbox.y0) * sy);
              const lw = Math.max(18, (ln.bbox.x1 - ln.bbox.x0) * sx * 1.15 + 8);
              const sz = Math.max(7, lh * 0.85);
              ocrBoxes.push({
                xPt: ln.bbox.x0 * sx,
                yPt: ln.bbox.y0 * sy,
                wPt: lw,
                hPt: lh * 1.3,
                lineSpacingTwips: Math.round(sz * 1.18 * global.DocxXml.PT_TO_TWIPS),
                rotDeg: 0,
                isRtl,
                runs: [
                  {
                    text: txt,
                    wordFont: isRtl ? "Dubai" : "Arial",
                    bold: false,
                    italic: false,
                    sizePt: sz,
                    colorHex: "000000",
                    isRtl,
                  },
                ],
              });
            }
          }
        }
      }

      // Render complexDraws clusters onto isolated transparent PNGs
      const isLargeBg = (d) => {
        const vr = d.visRect;
        const w = vr.x1 - vr.x0;
        const h = vr.y1 - vr.y0;
        return (w >= pw * 0.55 && h >= ph * 0.55) || rectArea(vr) >= 0.35 * pw * ph;
      };

      const complexImages = [];
      if (complexDraws.length) {
        const large = complexDraws.filter(isLargeBg).map((d) => [d]);
        const small = complexDraws.filter((d) => !isLargeBg(d));
        const clusters = [...large, ...clusterRects(small, 1.0, 25)];
        for (const cl of clusters) {
          const out = await renderComplexClusterPng(cl, pageRect, dpi);
          if (out) {
            complexImages.push({
              seqno: Math.min(...cl.map((d) => d.seqno)),
              bbox: out.bbox,
              bytes: out.bytes,
              rotDeg: 0,
              tag: `art_p${String(pageNo).padStart(3, "0")}`,
            });
          }
        }
      }

      // Merge grid lines & split hairlines
      const mergedGrids = mergeCollinearSegments(gridSegs, 4.0);
      const mergedHairlines = mergeCollinearSegments(hairlineSegs, 1.5);

      // Build unified Z-ordered scene (all behindDoc="1")
      const scene = [];
      if (hasCustomPageBg) {
        scene.push({ seqno: pageBgSeq, kind: "page_bg", payload: pageBgRgb });
      }
      for (const mg of mergedGrids) scene.push({ seqno: mg.seqno, kind: "grid_line", payload: mg });
      for (const mh of mergedHairlines) scene.push({ seqno: mh.seqno, kind: "hairline", payload: mh });
      for (const nd of nativeDraws) scene.push({ seqno: nd.seqno, kind: "vec_shape", payload: nd });
      for (const rr of renderedRasters) {
        scene.push({
          seqno: rr.seqno,
          kind: "image",
          payload: { bbox: rr.bbox, bytes: rr.bytes, rotDeg: rr.rotDeg || 0, tag: `pic_p${String(pageNo).padStart(3, "0")}` },
        });
      }
      for (const ci of complexImages) {
        scene.push({ seqno: ci.seqno, kind: "image", payload: ci });
      }
      scene.sort((a, b) => a.seqno - b.seqno);

      const anchors = [];
      let pageShapes = 0;
      let pagePics = 0;

      for (let zi = 0; zi < scene.length; zi++) {
        const relHeight = 251658240 + zi * 64;
        const { kind, payload } = scene[zi];
        if (kind === "page_bg") {
          anchors.push(
            global.DocxXml.makeRectShapeAnchor({
              docId: nextDocId(),
              name: `page_bg_p${String(pageNo).padStart(3, "0")}`,
              xPt: 0,
              yPt: 0,
              wPt: pw,
              hPt: ph,
              relHeight,
              fillRgb: payload,
              fillOp: 1.0,
            })
          );
          pageShapes++;
        } else if (kind === "grid_line" || kind === "hairline") {
          const r = payload.rect;
          anchors.push(
            global.DocxXml.makeRectShapeAnchor({
              docId: nextDocId(),
              name: `${kind === "grid_line" ? "grid" : "line"}_p${String(pageNo).padStart(3, "0")}_${pageShapes}`,
              xPt: r.x0,
              yPt: r.y0,
              wPt: r.x1 - r.x0,
              hPt: r.y1 - r.y0,
              relHeight,
              fillRgb: payload.rgb,
              fillOp: payload.op,
            })
          );
          pageShapes++;
        } else if (kind === "vec_shape") {
          const nd = payload;
          const vr = nd.visRect;
          const linePts = nd.fill === null ? singleLineEndpoints(nd.ops) : null;
          let xml = "";
          if (linePts) {
            xml = global.DocxXml.makeLineShapeAnchor({
              docId: nextDocId(),
              name: `vec_line_p${String(pageNo).padStart(3, "0")}_${pageShapes}`,
              x1: linePts[0],
              y1: linePts[1],
              x2: linePts[2],
              y2: linePts[3],
              relHeight,
              strokeRgb: nd.stroke,
              strokeOp: nd.strokeOp,
              strokeW: nd.width,
              dashes: nd.dashes,
              lineCap: nd.lineCap,
              lineJoin: nd.lineJoin,
            });
          } else if (
            nd.ops[0] &&
            nd.ops[0].op === "re" &&
            (nd.ops.length === 1 || (nd.ops.length === 2 && nd.ops[1].op === "z"))
          ) {
            xml = global.DocxXml.makeRectShapeAnchor({
              docId: nextDocId(),
              name: `rect_p${String(pageNo).padStart(3, "0")}_${pageShapes}`,
              xPt: vr.x0,
              yPt: vr.y0,
              wPt: vr.x1 - vr.x0,
              hPt: vr.y1 - vr.y0,
              relHeight,
              fillRgb: nd.fill,
              fillOp: nd.fillOp,
              strokeRgb: nd.stroke,
              strokeOp: nd.strokeOp,
              strokeW: nd.width,
              dashes: nd.dashes,
              lineCap: nd.lineCap,
              lineJoin: nd.lineJoin,
            });
          } else {
            const rr = nd.rect;
            const frameR =
              rr.x0 >= -50 && rr.y0 >= -50 && rr.x1 <= pw + 50 && rr.y1 <= ph + 50 ? rr : vr;
            xml = global.DocxXml.makeCustGeomShapeAnchor({
              docId: nextDocId(),
              name: `shape_p${String(pageNo).padStart(3, "0")}_${pageShapes}`,
              rect: frameR,
              ops: nd.ops,
              relHeight,
              fillRgb: nd.fill,
              fillOp: nd.fillOp,
              strokeRgb: nd.stroke,
              strokeOp: nd.strokeOp,
              strokeW: nd.width,
              dashes: nd.dashes,
              lineCap: nd.lineCap,
              lineJoin: nd.lineJoin,
              closePath: nd.closePath,
            });
          }
          if (xml) {
            anchors.push(xml);
            pageShapes++;
          }
        } else if (kind === "image") {
          pagePics++;
          const fname = `${payload.tag}_${pagePics}.png`;
          const rid = nextRelId();
          mediaBlobs.push({ path: `word/media/${fname}`, bytes: payload.bytes });
          docRels.push(
            `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${fname}"/>`
          );
          const bb = payload.bbox;
          anchors.push(
            global.DocxXml.makePicAnchor({
              docId: nextDocId(),
              name: `${payload.tag}_${pagePics}`,
              relId: rid,
              xPt: bb.x0,
              yPt: bb.y0,
              wPt: bb.x1 - bb.x0,
              hPt: bb.y1 - bb.y0,
              relHeight,
              behindDoc: 1,
              rotDeg: payload.rotDeg || 0,
            })
          );
        }
      }

      totalPics += pagePics;
      totalShapes += pageShapes;

      // Textboxes strictly on top (behindDoc="0", relativeHeight >= 503316480)
      const allLines = [...nativeLines, ...ocrBoxes];
      for (let ti = 0; ti < allLines.length; ti++) {
        const ln = allLines[ti];
        anchors.push(
          global.DocxXml.makeTextboxAnchor({
            docId: nextDocId(),
            name: `tb_p${String(pageNo).padStart(3, "0")}_${ti + 1}`,
            xPt: ln.xPt,
            yPt: ln.yPt,
            wPt: ln.wPt,
            hPt: ln.hPt,
            relHeight: 503316480 + ti * 1024,
            runs: ln.runs,
            lineSpacingTwips: ln.lineSpacingTwips,
            align: "left",
            isRtl: ln.isRtl,
            rotDeg: ln.rotDeg,
          })
        );
        totalTextboxes++;
      }

      pages.push({ pw, ph, anchorsXml: anchors.join("") });
      page.cleanup();
    }

    if (onProgress) {
      onProgress(numPages, numPages, "Packaging .docx...");
    }

    const blob = await global.DocxXml.buildDocxBlob({ pages, mediaBlobs, docRels, title });
    return {
      blob,
      pages: numPages,
      pictures: totalPics,
      shapes: totalShapes,
      textboxes: totalTextboxes,
      ocr_pages: ocrPages,
      size_bytes: blob.size,
    };
  }

  global.PdfDecompose = {
    convertPdfArrayBuffer,
  };
})(window);
