(function (global) {
  "use strict";

  const PT_TO_EMU = 12700;
  const PT_TO_TWIPS = 20;

  function emu(pt) {
    return Math.round(Number(pt || 0) * PT_TO_EMU);
  }

  function xmlEscape(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function rgbToHex(rgb) {
    if (!rgb || rgb.length < 3) return "000000";
    const r = Math.max(0, Math.min(255, Math.round(Number(rgb[0]) * 255)));
    const g = Math.max(0, Math.min(255, Math.round(Number(rgb[1]) * 255)));
    const b = Math.max(0, Math.min(255, Math.round(Number(rgb[2]) * 255)));
    return (
      r.toString(16).padStart(2, "0") +
      g.toString(16).padStart(2, "0") +
      b.toString(16).padStart(2, "0")
    ).toUpperCase();
  }

  function alphaTag(op) {
    if (op == null || op >= 0.995) return "";
    const val = Math.max(1000, Math.min(100000, Math.round(Number(op) * 100000)));
    return `<a:alpha val="${val}"/>`;
  }

  function dashXml(dashes, widthPt) {
    if (!Array.isArray(dashes) || dashes.length === 0) return "";
    const nums = dashes.map((x) => Number(x)).filter((v) => Number.isFinite(v) && v >= 0);
    if (!nums.length || nums.every((v) => v <= 0)) return "";
    const w = Math.max(0.5, Number(widthPt || 1.0));
    const arr = nums.length === 1 ? [nums[0], nums[0]] : nums;
    const pairs = [];
    for (let i = 0; i < arr.length - 1; i += 2) {
      const d = Math.max(50000, Math.min(2000000, Math.round((arr[i] / w) * 100000)));
      const sp = Math.max(50000, Math.min(2000000, Math.round((arr[i + 1] / w) * 100000)));
      pairs.push(`<a:ds d="${d}" sp="${sp}"/>`);
    }
    if (!pairs.length) return '<a:prstDash val="dash"/>';
    return `<a:custDash>${pairs.join("")}</a:custDash>`;
  }

  function makeSolidFillXml(rgb, op) {
    if (!rgb || op == null || op < 0.005) return "<a:noFill/>";
    return `<a:solidFill><a:srgbClr val="${rgbToHex(rgb)}">${alphaTag(op)}</a:srgbClr></a:solidFill>`;
  }

  function makeStrokeXml(rgb, op, widthPt, dashes, lineCap, lineJoin) {
    if (!rgb || op == null || op < 0.005) return "<a:ln><a:noFill/></a:ln>";
    const wEmu = Math.max(3175, emu(Math.max(0.25, Number(widthPt || 0.75))));
    let capVal = "flat";
    if (lineCap === 1 || lineCap === "round") capVal = "rnd";
    else if (lineCap === 2 || lineCap === "square") capVal = "sq";
    const joinXml =
      lineJoin === 1 || lineJoin === "round"
        ? "<a:round/>"
        : lineJoin === 2 || lineJoin === "bevel"
        ? "<a:bevel/>"
        : "<a:miter/>";
    const dXml = dashXml(dashes, widthPt || 0.75);
    return (
      `<a:ln w="${wEmu}" cap="${capVal}" cmpd="sng">` +
      `<a:solidFill><a:srgbClr val="${rgbToHex(rgb)}">${alphaTag(op)}</a:srgbClr></a:solidFill>` +
      `${dXml}${joinXml}` +
      `</a:ln>`
    );
  }

  function makePicAnchor({ docId, name, relId, xPt, yPt, wPt, hPt, relHeight, behindDoc = 1, rotDeg = 0 }) {
    const cx = Math.max(12700, emu(wPt));
    const cy = Math.max(12700, emu(hPt));
    const ox = emu(xPt);
    const oy = emu(yPt);
    let rotAttr = "";
    if (rotDeg && Math.abs(rotDeg) > 0.1) {
      const rot60k = Math.round((((-rotDeg % 360) + 360) % 360) * 60000);
      rotAttr = ` rot="${rot60k}"`;
    }
    return (
      `<w:r><w:drawing>` +
      `<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" ` +
      `relativeHeight="${relHeight}" behindDoc="${behindDoc}" locked="0" layoutInCell="1" allowOverlap="1">` +
      `<wp:simplePos x="0" y="0"/>` +
      `<wp:positionH relativeFrom="page"><wp:posOffset>${ox}</wp:posOffset></wp:positionH>` +
      `<wp:positionV relativeFrom="page"><wp:posOffset>${oy}</wp:posOffset></wp:positionV>` +
      `<wp:extent cx="${cx}" cy="${cy}"/>` +
      `<wp:effectExtent l="0" t="0" r="0" b="0"/>` +
      `<wp:wrapNone/>` +
      `<wp:docPr id="${docId}" name="${xmlEscape(name)}"/>` +
      `<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
      `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
      `<pic:pic>` +
      `<pic:nvPicPr><pic:cNvPr id="${docId}" name="${xmlEscape(name)}"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm${rotAttr}><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
      `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
      `</pic:pic>` +
      `</a:graphicData></a:graphic>` +
      `</wp:anchor></w:drawing></w:r>`
    );
  }

  function makeRectShapeAnchor({
    docId,
    name,
    xPt,
    yPt,
    wPt,
    hPt,
    relHeight,
    fillRgb = null,
    fillOp = 1.0,
    strokeRgb = null,
    strokeOp = 1.0,
    strokeW = 0.0,
    dashes = null,
    lineCap = null,
    lineJoin = null,
  }) {
    const cx = Math.max(1270, emu(wPt));
    const cy = Math.max(1270, emu(hPt));
    const ox = emu(xPt);
    const oy = emu(yPt);
    const fillXml = makeSolidFillXml(fillRgb, fillOp);
    const lnXml = makeStrokeXml(strokeRgb, strokeOp, strokeW, dashes, lineCap, lineJoin);
    return (
      `<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing>` +
      `<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" ` +
      `relativeHeight="${relHeight}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1">` +
      `<wp:simplePos x="0" y="0"/>` +
      `<wp:positionH relativeFrom="page"><wp:posOffset>${ox}</wp:posOffset></wp:positionH>` +
      `<wp:positionV relativeFrom="page"><wp:posOffset>${oy}</wp:posOffset></wp:positionV>` +
      `<wp:extent cx="${cx}" cy="${cy}"/>` +
      `<wp:effectExtent l="0" t="0" r="0" b="0"/>` +
      `<wp:wrapNone/>` +
      `<wp:docPr id="${docId}" name="${xmlEscape(name)}"/>` +
      `<wp:cNvGraphicFramePr/>` +
      `<a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">` +
      `<wps:wsp><wps:cNvSpPr/><wps:spPr>` +
      `<a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
      `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>` +
      `${fillXml}${lnXml}` +
      `</wps:spPr><wps:bodyPr/></wps:wsp>` +
      `</a:graphicData></a:graphic>` +
      `</wp:anchor></w:drawing></mc:Choice></mc:AlternateContent></w:r>`
    );
  }

  function makeLineShapeAnchor({
    docId,
    name,
    x1,
    y1,
    x2,
    y2,
    relHeight,
    strokeRgb = null,
    strokeOp = 1.0,
    strokeW = 0.75,
    dashes = null,
    lineCap = null,
    lineJoin = null,
  }) {
    if (!strokeRgb || strokeOp < 0.005) return "";
    const x0 = Math.min(x1, x2);
    const y0 = Math.min(y1, y2);
    let cx = Math.max(0, emu(Math.abs(x2 - x1)));
    const cy = Math.max(0, emu(Math.abs(y2 - y1)));
    if (cx === 0 && cy === 0) cx = 1270;
    const ox = emu(x0);
    const oy = emu(y0);
    const flipH = x2 < x1 ? ' flipH="1"' : "";
    const flipV = y2 < y1 ? ' flipV="1"' : "";
    const lnXml = makeStrokeXml(strokeRgb, strokeOp, strokeW, dashes, lineCap, lineJoin);
    return (
      `<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing>` +
      `<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" ` +
      `relativeHeight="${relHeight}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1">` +
      `<wp:simplePos x="0" y="0"/>` +
      `<wp:positionH relativeFrom="page"><wp:posOffset>${ox}</wp:posOffset></wp:positionH>` +
      `<wp:positionV relativeFrom="page"><wp:posOffset>${oy}</wp:posOffset></wp:positionV>` +
      `<wp:extent cx="${cx}" cy="${cy}"/>` +
      `<wp:effectExtent l="0" t="0" r="0" b="0"/>` +
      `<wp:wrapNone/>` +
      `<wp:docPr id="${docId}" name="${xmlEscape(name)}"/>` +
      `<wp:cNvGraphicFramePr/>` +
      `<a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">` +
      `<wps:wsp><wps:cNvSpPr/><wps:spPr>` +
      `<a:xfrm${flipH}${flipV}><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
      `<a:prstGeom prst="line"><a:avLst/></a:prstGeom>` +
      `<a:noFill/>${lnXml}` +
      `</wps:spPr><wps:bodyPr/></wps:wsp>` +
      `</a:graphicData></a:graphic>` +
      `</wp:anchor></w:drawing></mc:Choice></mc:AlternateContent></w:r>`
    );
  }

  function makeCustGeomShapeAnchor({
    docId,
    name,
    rect,
    ops,
    relHeight,
    fillRgb = null,
    fillOp = 1.0,
    strokeRgb = null,
    strokeOp = 1.0,
    strokeW = 0.0,
    dashes = null,
    lineCap = null,
    lineJoin = null,
    closePath = false,
  }) {
    const x0 = Number(rect.x0);
    const y0 = Number(rect.y0);
    const wPt = Math.max(0.1, Number(rect.x1) - x0);
    const hPt = Math.max(0.1, Number(rect.y1) - y0);
    const wEmu = Math.max(1270, emu(wPt));
    const hEmu = Math.max(1270, emu(hPt));

    const px = (vx) => Math.max(0, Math.min(wEmu, emu(vx - x0)));
    const py = (vy) => Math.max(0, Math.min(hEmu, emu(vy - y0)));

    const hasFill = Boolean(fillRgb && fillOp >= 0.005);
    const cmds = [];
    let cur = null;
    let subStart = null;

    const closeIfNeeded = () => {
      if (subStart !== null && (closePath || hasFill)) {
        cmds.push("<a:close/>");
      }
      subStart = null;
    };

    for (const it of ops) {
      if (it.op === "m") {
        closeIfNeeded();
        cmds.push(`<a:moveTo><a:pt x="${px(it.x)}" y="${py(it.y)}"/></a:moveTo>`);
        subStart = [it.x, it.y];
        cur = [it.x, it.y];
      } else if (it.op === "l") {
        if (cur === null || Math.abs(cur[0] - it.x1) > 0.08 || Math.abs(cur[1] - it.y1) > 0.08) {
          closeIfNeeded();
          cmds.push(`<a:moveTo><a:pt x="${px(it.x1)}" y="${py(it.y1)}"/></a:moveTo>`);
          subStart = [it.x1, it.y1];
        }
        cmds.push(`<a:lnTo><a:pt x="${px(it.x2)}" y="${py(it.y2)}"/></a:lnTo>`);
        cur = [it.x2, it.y2];
      } else if (it.op === "c") {
        if (cur === null || Math.abs(cur[0] - it.x1) > 0.08 || Math.abs(cur[1] - it.y1) > 0.08) {
          closeIfNeeded();
          cmds.push(`<a:moveTo><a:pt x="${px(it.x1)}" y="${py(it.y1)}"/></a:moveTo>`);
          subStart = [it.x1, it.y1];
        }
        cmds.push(
          `<a:cubicBezTo>` +
            `<a:pt x="${px(it.x2)}" y="${py(it.y2)}"/>` +
            `<a:pt x="${px(it.x3)}" y="${py(it.y3)}"/>` +
            `<a:pt x="${px(it.x4)}" y="${py(it.y4)}"/>` +
            `</a:cubicBezTo>`
        );
        cur = [it.x4, it.y4];
      } else if (it.op === "re") {
        closeIfNeeded();
        cmds.push(
          `<a:moveTo><a:pt x="${px(it.x0)}" y="${py(it.y0)}"/></a:moveTo>` +
            `<a:lnTo><a:pt x="${px(it.x1)}" y="${py(it.y0)}"/></a:lnTo>` +
            `<a:lnTo><a:pt x="${px(it.x1)}" y="${py(it.y1)}"/></a:lnTo>` +
            `<a:lnTo><a:pt x="${px(it.x0)}" y="${py(it.y1)}"/></a:lnTo>` +
            `<a:close/>`
        );
        cur = null;
        subStart = null;
      } else if (it.op === "z") {
        if (subStart !== null) {
          cmds.push("<a:close/>");
        }
        cur = subStart ? [...subStart] : null;
        subStart = null;
      }
    }

    if (
      subStart !== null &&
      (closePath ||
        hasFill ||
        (cur !== null && Math.abs(cur[0] - subStart[0]) <= 0.25 && Math.abs(cur[1] - subStart[1]) <= 0.25))
    ) {
      cmds.push("<a:close/>");
    }

    if (!cmds.length) return "";

    const fillXml = makeSolidFillXml(fillRgb, fillOp);
    const lnXml = makeStrokeXml(strokeRgb, strokeOp, strokeW, dashes, lineCap, lineJoin);
    const ox = emu(x0);
    const oy = emu(y0);
    return (
      `<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing>` +
      `<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" ` +
      `relativeHeight="${relHeight}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1">` +
      `<wp:simplePos x="0" y="0"/>` +
      `<wp:positionH relativeFrom="page"><wp:posOffset>${ox}</wp:posOffset></wp:positionH>` +
      `<wp:positionV relativeFrom="page"><wp:posOffset>${oy}</wp:posOffset></wp:positionV>` +
      `<wp:extent cx="${wEmu}" cy="${hEmu}"/>` +
      `<wp:effectExtent l="0" t="0" r="0" b="0"/>` +
      `<wp:wrapNone/>` +
      `<wp:docPr id="${docId}" name="${xmlEscape(name)}"/>` +
      `<wp:cNvGraphicFramePr/>` +
      `<a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">` +
      `<wps:wsp><wps:cNvSpPr/><wps:spPr>` +
      `<a:xfrm><a:off x="0" y="0"/><a:ext cx="${wEmu}" cy="${hEmu}"/></a:xfrm>` +
      `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/>` +
      `<a:pathLst><a:path w="${wEmu}" h="${hEmu}">${cmds.join("")}</a:path></a:pathLst></a:custGeom>` +
      `${fillXml}${lnXml}` +
      `</wps:spPr><wps:bodyPr/></wps:wsp>` +
      `</a:graphicData></a:graphic>` +
      `</wp:anchor></w:drawing></mc:Choice></mc:AlternateContent></w:r>`
    );
  }

  function makeTextboxAnchor({
    docId,
    name,
    xPt,
    yPt,
    wPt,
    hPt,
    relHeight,
    runs,
    lineSpacingTwips,
    align = "left",
    isRtl = false,
    rotDeg = 0,
  }) {
    const cx = Math.max(25400, emu(wPt));
    const cy = Math.max(25400, emu(hPt));
    const ox = emu(xPt);
    const oy = emu(yPt);

    let rotAttr = "";
    if (rotDeg && Math.abs(rotDeg) > 0.3) {
      const rot60k = Math.round((((-rotDeg % 360) + 360) % 360) * 60000);
      rotAttr = ` rot="${rot60k}"`;
    }

    // Strict pPr child order: bidi, spacing, jc
    const bidiPXml = isRtl ? "<w:bidi/>" : "";
    const spacingXml = `<w:spacing w:before="0" w:after="0" w:line="${Math.max(120, Math.round(lineSpacingTwips))}" w:lineRule="exact"/>`;
    const jcXml = `<w:jc w:val="${align}"/>`;
    const pPrXml = `<w:pPr>${bidiPXml}${spacingXml}${jcXml}</w:pPr>`;

    const runsXml = runs
      .map((r) => {
        const wf = xmlEscape(r.wordFont || "Arial");
        const szHalf = Math.max(8, Math.round((r.sizePt || 11) * 2));
        // Strict rPr order: rFonts, b, bCs, i, iCs, color, sz, szCs, rtl, lang
        const bXml = r.bold ? "<w:b/><w:bCs/>" : "";
        const iXml = r.italic ? "<w:i/><w:iCs/>" : "";
        const colHex = xmlEscape((r.colorHex || "000000").replace("#", "").toUpperCase());
        const rtlXml = r.isRtl ? "<w:rtl/>" : "";
        const langXml = r.isRtl ? '<w:lang w:bidi="ar-SA"/>' : "";
        const rPr =
          `<w:rPr>` +
          `<w:rFonts w:ascii="${wf}" w:hAnsi="${wf}" w:cs="${wf}"/>` +
          `${bXml}${iXml}` +
          `<w:color w:val="${colHex}"/>` +
          `<w:sz w:val="${szHalf}"/><w:szCs w:val="${szHalf}"/>` +
          `${rtlXml}${langXml}` +
          `</w:rPr>`;
        return `<w:r>${rPr}<w:t xml:space="preserve">${xmlEscape(r.text)}</w:t></w:r>`;
      })
      .join("");

    return (
      `<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing>` +
      `<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" ` +
      `relativeHeight="${relHeight}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">` +
      `<wp:simplePos x="0" y="0"/>` +
      `<wp:positionH relativeFrom="page"><wp:posOffset>${ox}</wp:posOffset></wp:positionH>` +
      `<wp:positionV relativeFrom="page"><wp:posOffset>${oy}</wp:posOffset></wp:positionV>` +
      `<wp:extent cx="${cx}" cy="${cy}"/>` +
      `<wp:effectExtent l="0" t="0" r="0" b="0"/>` +
      `<wp:wrapNone/>` +
      `<wp:docPr id="${docId}" name="${xmlEscape(name)}"/>` +
      `<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
      `<a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">` +
      `<wps:wsp><wps:cNvSpPr txBox="1"/>` +
      `<wps:spPr>` +
      `<a:xfrm${rotAttr}><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
      `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>` +
      `<a:noFill/><a:ln><a:noFill/></a:ln>` +
      `</wps:spPr>` +
      `<wps:txbx><w:txbxContent><w:p>${pPrXml}${runsXml}</w:p></w:txbxContent></wps:txbx>` +
      `<wps:bodyPr rot="0" spcFirstLastPara="0" vertOverflow="overflow" horzOverflow="overflow" ` +
      `vert="horz" wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" numCol="1" spcCol="0" ` +
      `rtlCol="0" fromWordArt="0" anchor="t" anchorCtr="0" forceAA="0" compatLnSinExt="1">` +
      `<a:noAutofit/>` +
      `</wps:bodyPr>` +
      `</wps:wsp></a:graphicData></a:graphic>` +
      `</wp:anchor></w:drawing></mc:Choice></mc:AlternateContent></w:r>`
    );
  }

  async function buildDocxBlob({ pages, mediaBlobs, docRels, title = "converted" }) {
    const bodyParts = [];
    for (let idx = 0; idx < pages.length; idx++) {
      const { pw, ph, anchorsXml } = pages[idx];
      const pno = idx + 1;
      let pbXml = pno > 1 ? "<w:pageBreakBefore/>" : "";
      const nextDiff =
        idx + 1 < pages.length &&
        (Math.abs(pages[idx + 1].pw - pw) > 0.5 || Math.abs(pages[idx + 1].ph - ph) > 0.5);
      let sectInP = "";
      if (nextDiff) {
        const wTw = Math.round(pw * PT_TO_TWIPS);
        const hTw = Math.round(ph * PT_TO_TWIPS);
        const orient = pw > ph ? ' w:orient="landscape"' : "";
        sectInP =
          `<w:sectPr>` +
          `<w:pgSz w:w="${wTw}" w:h="${hTw}"${orient}/>` +
          `<w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/>` +
          `</w:sectPr>`;
      }
      if (
        idx > 0 &&
        (Math.abs(pages[idx - 1].pw - pw) > 0.5 || Math.abs(pages[idx - 1].ph - ph) > 0.5)
      ) {
        pbXml = "";
      }
      bodyParts.push(
        `<w:p>` +
          `<w:pPr>${pbXml}<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>` +
          `<w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr>${sectInP}</w:pPr>` +
          `${anchorsXml}` +
          `</w:p>`
      );
    }

    const lastPage = pages[pages.length - 1] || { pw: 612, ph: 792 };
    const lastWTW = Math.round(lastPage.pw * PT_TO_TWIPS);
    const lastHTW = Math.round(lastPage.ph * PT_TO_TWIPS);
    const lastOrient = lastPage.pw > lastPage.ph ? ' w:orient="landscape"' : "";

    const documentXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:document ` +
      `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ` +
      `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ` +
      `xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ` +
      `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ` +
      `xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" ` +
      `xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" ` +
      `xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" ` +
      `xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" ` +
      `xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing" ` +
      `mc:Ignorable="w14 wp14">` +
      `<w:body>` +
      `${bodyParts.join("")}` +
      `<w:sectPr>` +
      `<w:pgSz w:w="${lastWTW}" w:h="${lastHTW}"${lastOrient}/>` +
      `<w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/>` +
      `</w:sectPr>` +
      `</w:body>` +
      `</w:document>`;

    const contentTypesXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Default Extension="png" ContentType="image/png"/>` +
      `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
      `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` +
      `<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>` +
      `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>` +
      `<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>` +
      `</Types>`;

    const rootRelsXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>` +
      `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/package/2006/relationships/extended-properties" Target="docProps/app.xml"/>` +
      `</Relationships>`;

    const coreXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ` +
      `xmlns:dc="http://purl.org/dc/elements/1.1/">` +
      `<dc:title>${xmlEscape(title)}</dc:title>` +
      `<dc:creator></dc:creator>` +
      `</cp:coreProperties>`;

    const appXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">` +
      `<Application>Microsoft Office Word</Application>` +
      `<Pages>${pages.length}</Pages>` +
      `</Properties>`;

    const stylesXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
      `<w:docDefaults>` +
      `<w:rPrDefault><w:rPr>` +
      `<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>` +
      `<w:sz w:val="24"/><w:szCs w:val="24"/>` +
      `</w:rPr></w:rPrDefault>` +
      `<w:pPrDefault><w:pPr>` +
      `<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>` +
      `</w:pPr></w:pPrDefault>` +
      `</w:docDefaults>` +
      `<w:style w:type="paragraph" w:default="1" w:styleId="Normal">` +
      `<w:name w:val="Normal"/>` +
      `</w:style>` +
      `</w:styles>`;

    const settingsXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
      `<w:compat>` +
      `<w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word/2013/wordml" w:val="15"/>` +
      `</w:compat>` +
      `</w:settings>`;

    const docRelsXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `${docRels.join("")}` +
      `</Relationships>`;

    const zip = new global.JSZip();
    zip.file("[Content_Types].xml", contentTypesXml);
    zip.file("_rels/.rels", rootRelsXml);
    zip.file("docProps/core.xml", coreXml);
    zip.file("docProps/app.xml", appXml);
    zip.file("word/document.xml", documentXml);
    zip.file("word/styles.xml", stylesXml);
    zip.file("word/settings.xml", settingsXml);
    zip.file("word/_rels/document.xml.rels", docRelsXml);
    for (const { path, bytes } of mediaBlobs) {
      zip.file(path, bytes);
    }

    return zip.generateAsync({
      type: "blob",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });
  }

  global.DocxXml = {
    PT_TO_EMU,
    PT_TO_TWIPS,
    emu,
    xmlEscape,
    rgbToHex,
    makePicAnchor,
    makeRectShapeAnchor,
    makeLineShapeAnchor,
    makeCustGeomShapeAnchor,
    makeTextboxAnchor,
    buildDocxBlob,
  };
})(window);
