"use strict";

const FencePlanner = (() => {
  const columns = 20;
  const rows = 12;
  const cell = 40;
  const margin = 20;
  const gridWidth = columns * cell;
  const gridHeight = rows * cell;
  const fenceColor = "#254634";
  const gateColor = "#965519";
  const sampleRuns = [
    [2, 9, 5, 8, "fence"],
    [5, 8, 7, 8, "fence"],
    [7, 8, 9, 7, "fence"],
    [9, 7, 11, 7, "gate"],
    [11, 7, 14, 7, "fence"]
  ];

  function samePoint(first, second) {
    return first.x === second.x && first.y === second.y;
  }

  function validPoint(point) {
    return point && Number.isInteger(point.x) && Number.isInteger(point.y) &&
      point.x >= 0 && point.x <= columns && point.y >= 0 && point.y <= rows;
  }

  function drawGrid(context, left, top, background) {
    context.fillStyle = "#f8faf6";
    context.fillRect(left, top, gridWidth, gridHeight);
    if (background) {
      const scale = Math.min(gridWidth / background.naturalWidth, gridHeight / background.naturalHeight);
      const width = background.naturalWidth * scale;
      const height = background.naturalHeight * scale;
      context.drawImage(background, left + (gridWidth - width) / 2, top + (gridHeight - height) / 2, width, height);
    }
    context.save();
    if (background) context.globalAlpha = 0.35;
    for (let x = 0; x <= columns; x += 1) {
      const position = left + x * cell + 0.5;
      context.lineWidth = x % 5 === 0 ? 2 : 1;
      context.strokeStyle = x % 5 === 0 ? "#b8c9b9" : "#dce5db";
      context.beginPath();
      context.moveTo(position, top);
      context.lineTo(position, top + gridHeight);
      context.stroke();
    }
    for (let y = 0; y <= rows; y += 1) {
      const position = top + y * cell + 0.5;
      context.lineWidth = y % 5 === 0 ? 2 : 1;
      context.strokeStyle = y % 5 === 0 ? "#b8c9b9" : "#dce5db";
      context.beginPath();
      context.moveTo(left, position);
      context.lineTo(left + gridWidth, position);
      context.stroke();
    }
    context.restore();
  }

  function drawRun(context, fromX, fromY, toX, toY, kind, {preview = false, outline = false} = {}) {
    context.save();
    const color = kind === "gate" ? gateColor : fenceColor;
    context.lineCap = "round";
    if (kind === "gate" || preview) context.setLineDash([11, outline ? 12 : 10]);
    if (preview) context.globalAlpha = 0.6;
    context.beginPath();
    context.moveTo(fromX, fromY);
    context.lineTo(toX, toY);
    if (outline) {
      context.strokeStyle = "#fff";
      context.lineWidth = 10;
      context.stroke();
    }
    context.strokeStyle = color;
    context.lineWidth = 6;
    context.stroke();
    for (const [x, y] of [[fromX, fromY], [toX, toY]]) {
      if (outline) {
        context.fillStyle = "#fff";
        context.beginPath();
        context.arc(x, y, 7, 0, 2 * Math.PI);
        context.fill();
      }
      context.fillStyle = color;
      context.beginPath();
      context.arc(x, y, 5, 0, 2 * Math.PI);
      context.fill();
    }
    context.restore();
  }

  function drawMarker(context, x, y, isAnchor) {
    context.fillStyle = isAnchor ? "#e5ad55" : "#ffffff";
    context.strokeStyle = isAnchor ? gateColor : fenceColor;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(x, y, isAnchor ? 10 : 8, 0, 2 * Math.PI);
    context.fill();
    context.stroke();
  }

  return class FencePlanner {
    #canvas;
    #segments = [];
    #history = [];
    #background = null;

    constructor(canvas) {
      this.#canvas = canvas;
      canvas.width = gridWidth + 2 * margin;
      canvas.height = gridHeight + 2 * margin;
    }

    get columns() {
      return columns;
    }

    get rows() {
      return rows;
    }

    get segments() {
      return this.#segments.map(({start, end, kind}) => ({start: {...start}, end: {...end}, kind}));
    }

    get counts() {
      const counts = {fence: 0, gate: 0};
      for (const segment of this.#segments) counts[segment.kind] += 1;
      return counts;
    }

    get canUndo() {
      return this.#history.length > 0;
    }

    setBackground(image) {
      this.#background = image;
    }

    pointAt(clientX, clientY) {
      const bounds = this.#canvas.getBoundingClientRect();
      const x = (clientX - bounds.left) * this.#canvas.width / bounds.width;
      const y = (clientY - bounds.top) * this.#canvas.height / bounds.height;
      return {
        x: Math.max(0, Math.min(columns, Math.round((x - margin) / cell))),
        y: Math.max(0, Math.min(rows, Math.round((y - margin) / cell)))
      };
    }

    add(start, end, kind) {
      if (!validPoint(start) || !validPoint(end) || samePoint(start, end)) return false;
      if (kind !== "fence" && kind !== "gate") return false;
      const duplicate = this.#segments.some(segment => segment.kind === kind &&
        ((samePoint(start, segment.start) && samePoint(end, segment.end)) ||
          (samePoint(end, segment.start) && samePoint(start, segment.end))));
      if (duplicate) return false;
      this.#segments.push({start: {...start}, end: {...end}, kind});
      this.#history.push(null);
      return true;
    }

    undo() {
      if (!this.canUndo) return false;
      const previousSegments = this.#history.pop();
      if (previousSegments) this.#segments = previousSegments;
      else this.#segments.pop();
      return true;
    }

    loadSample() {
      this.#history.push(this.#segments);
      this.#segments = sampleRuns.map(([fromX, fromY, toX, toY, kind]) => ({
        start: {x: fromX, y: fromY},
        end: {x: toX, y: toY},
        kind
      }));
      return true;
    }

    clear() {
      if (!this.#segments.length) return false;
      this.#history.push(this.#segments);
      this.#segments = [];
      return true;
    }

    #drawBoard(context, left, top) {
      drawGrid(context, left, top, this.#background);
      const outline = Boolean(this.#background);
      for (const {start, end, kind} of this.#segments) {
        drawRun(context, left + start.x * cell, top + start.y * cell,
          left + end.x * cell, top + end.y * cell, kind, {outline});
      }
    }

    render({cursor, anchor, kind = "fence"} = {}) {
      const context = this.#canvas.getContext("2d");
      context.fillStyle = "#f1f4ee";
      context.fillRect(0, 0, this.#canvas.width, this.#canvas.height);
      this.#drawBoard(context, margin, margin);
      if (anchor && cursor && !samePoint(anchor, cursor)) {
        drawRun(context, margin + anchor.x * cell, margin + anchor.y * cell,
          margin + cursor.x * cell, margin + cursor.y * cell, kind,
          {preview: true, outline: Boolean(this.#background)});
      }
      if (cursor) drawMarker(context, margin + cursor.x * cell, margin + cursor.y * cell, false);
      if (anchor) drawMarker(context, margin + anchor.x * cell, margin + anchor.y * cell, true);
    }

    exportPng({reference} = {}) {
      if (!this.#segments.length) return Promise.reject(new Error("Draw at least one segment."));
      const canvas = document.createElement("canvas");
      const left = 38;
      const top = 100;
      const legendY = top + gridHeight + 35;
      canvas.width = gridWidth + 2 * left;
      canvas.height = legendY + 34;
      const context = canvas.getContext("2d", {alpha: false});
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = fenceColor;
      context.font = "700 13px system-ui, sans-serif";
      context.fillText("MJ FENCE ME · QUOTE DEMO", left, 33);
      context.font = "800 30px system-ui, sans-serif";
      context.fillText("Fence layout", left, 71);
      context.font = "500 14px system-ui, sans-serif";
      context.textAlign = "right";
      if (reference) context.fillText("Reference: " + reference, canvas.width - left, 33);
      context.fillText("Concept sketch · Not to scale", canvas.width - left, 69);
      context.textAlign = "left";
      this.#drawBoard(context, left, top);

      const {fence, gate} = this.counts;
      context.fillStyle = fenceColor;
      context.font = "650 16px system-ui, sans-serif";
      drawRun(context, left + 5, legendY, left + 27, legendY, "fence");
      context.fillText("Fence runs: " + fence, left + 39, legendY + 6);
      drawRun(context, left + 170, legendY, left + 192, legendY, "gate");
      context.fillText("Gates: " + gate, left + 204, legendY + 6);

      return new Promise((resolve, reject) => {
        canvas.toBlob(blob => {
          if (blob) resolve(blob);
          else reject(new Error("The browser could not export the drawing."));
        }, "image/png");
      });
    }
  };
})();
