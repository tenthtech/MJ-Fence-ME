"use strict";

const form = document.querySelector("#quote-form");
const stages = [...form.querySelectorAll("[data-stage]")];
const progress = [...document.querySelectorAll("[data-go]")];
const receipt = document.querySelector("#receipt");
const reference = document.querySelector("#reference-id");
const announcer = document.querySelector("#announcer");
const attachmentFeedback = document.querySelector("#attachment-feedback");
const sampleAttachments = document.querySelector("#sample-attachments");
const submitButton = document.querySelector("#submit-request");
const submitStatus = document.querySelector("#submit-status");
const submitError = document.querySelector("#submit-error");
const localNotice = document.querySelector("#local-notice");

const demoProject = {
  full_name: "Jamie Morgan",
  phone: "(207) 555-0142",
  email: "jamie.morgan@example.com",
  location: "Wells, ME 04090",
  material: "Cedar",
  height: "6 ft",
  length_ft: "148",
  gates: "One walk gate",
  notes: "Screen the rear and side of the backyard for privacy around the patio. Add a 4 ft walk gate on the side run for access from the driveway."
};

const slots = [...form.querySelectorAll("[data-slot]")].map((element, index) => ({
  element,
  input: element.querySelector("input"),
  picker: element.querySelector(".drop-zone"),
  card: element.querySelector(".file-card"),
  label: ["Planner export", "Yard photo 1", "Yard photo 2"][index],
  sample: ["sample-fence-layout.png", "sample-yard-1.jpg", "sample-yard-2.jpg"][index],
  allowsPdf: index === 0,
  file: null,
  url: null
}));

const projectFields = [...stages[0].querySelectorAll("input, select, textarea")];
const bundledPhotos = new WeakSet();
const maxFileSize = 2_000_000;
const maxCombinedSize = 5_000_000;

function submissionEndpoint() {
  const configured = document.querySelector('meta[name="quote-endpoint"]').content.trim();
  if (configured) {
    try {
      const url = new URL(configured, location.href);
      return /^https?:$/.test(url.protocol) && url.origin === location.origin ? url.href : null;
    } catch {
      return null;
    }
  }
  // Netlify removes data-netlify from the deployed HTML after detecting the form.
  // A raw static copy should stay in preview, even on a remote static host.
  return /^https?:$/.test(location.protocol) && !form.hasAttribute("data-netlify") ? "/" : null;
}

const endpoint = submissionEndpoint();
let stage = 1;
let furthestStage = 1;
let attachmentsBusy = false;
let submitting = false;
let submitted = false;

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS(svg.namespaceURI, "use");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", "#" + name);
  svg.append(use);
  return svg;
}

function createReference() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const serial = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  return "MJ-" + serial;
}

function announce(message) {
  announcer.textContent = message;
}

function syncControls() {
  const interactionLocked = attachmentsBusy || submitting;
  for (const button of progress) {
    const target = Number(button.dataset.go);
    button.disabled = submitted || interactionLocked || target > furthestStage;
    button.classList.toggle("complete", target < stage || submitted);
    if (target === stage && !submitted) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  }
  for (const button of form.querySelectorAll("[data-next], [data-back], [data-edit]")) {
    button.disabled = interactionLocked;
  }
  sampleAttachments.disabled = attachmentsBusy;
  for (const slot of slots) {
    slot.input.disabled = attachmentsBusy;
    slot.picker.disabled = attachmentsBusy;
    for (const button of slot.card.querySelectorAll("button")) button.disabled = attachmentsBusy;
  }
  layoutPlanner?.sync();
  submitButton.disabled = !endpoint || submitting || submitted;
}

function showStage(target, focus = true) {
  stage = target;
  furthestStage = Math.max(furthestStage, target);
  for (const [index, panel] of stages.entries()) panel.hidden = index + 1 !== target;
  if (target === 3) renderPacket(document.querySelector("#review-packet"), true);
  if (target === 4) document.querySelector("#submit-reference").textContent = reference.value;
  syncControls();
  if (focus) stages[target - 1].querySelector("h2").focus();
}

function refreshFieldValidity(field) {
  field.setCustomValidity("");
  if ((field.name === "full_name" || field.name === "location") && field.value && !field.value.trim()) {
    field.setCustomValidity("Enter a value with at least one visible character.");
  }
  if (field.name === "phone" && field.value) {
    const digits = field.value.replace(/\D/g, "");
    if (!/^\+?[\d().\s-]+$/.test(field.value) || digits.length < 7 || digits.length > 15) {
      field.setCustomValidity("Enter a phone number with 7 to 15 digits.");
    }
  }
  field.removeAttribute("aria-invalid");
}

function validateProject() {
  for (const field of projectFields) refreshFieldValidity(field);
  const invalid = projectFields.find(field => !field.validity.valid);
  if (!invalid) return true;
  if (stage !== 1) showStage(1, false);
  invalid.setAttribute("aria-invalid", "true");
  invalid.reportValidity();
  return false;
}

for (const field of projectFields) field.addEventListener("input", () => refreshFieldValidity(field));

document.querySelector("#sample-project").addEventListener("click", () => {
  for (const [name, value] of Object.entries(demoProject)) {
    const field = form.elements.namedItem(name);
    field.value = value;
    refreshFieldValidity(field);
  }
  announce("Fictional sample project filled in.");
});

async function navigate(target) {
  if (submitting || submitted || attachmentsBusy) return;
  if (target > stage && !validateProject()) return;
  if (target > 2 && layoutPlanner?.needsExport() && !await layoutPlanner.save()) {
    if (stage !== 2) showStage(2, false);
    layoutPlanner.focusError();
    return;
  }
  showStage(target);
}

for (const button of progress) button.addEventListener("click", () => navigate(Number(button.dataset.go)));
for (const button of form.querySelectorAll("[data-next]")) button.addEventListener("click", () => navigate(stage + 1));
for (const button of form.querySelectorAll("[data-back]")) button.addEventListener("click", () => navigate(stage - 1));

function fileFormat(file, allowsPdf) {
  const extension = file.name.match(/\.([a-z]+)$/i)?.[1].toLowerCase();
  if (extension === "png") return "image/png";
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "pdf" && allowsPdf) return "application/pdf";
  return null;
}

function fileError(file, slot) {
  if (!file) return "";
  const format = fileFormat(file, slot.allowsPdf);
  if (!format || (file.type && file.type !== format && file.type !== "application/octet-stream")) {
    return slot.label + " must be " + (slot.allowsPdf ? "a PNG, JPG, JPEG or PDF." : "a PNG, JPG or JPEG.");
  }
  if (file.size === 0) return slot.label + " is empty. Choose another file.";
  if (file.size >= maxFileSize) return slot.label + " must be under 2 MB.";
  return "";
}

async function matchesFileSignature(file, slot) {
  const signatures = {
    "image/png": [137, 80, 78, 71, 13, 10, 26, 10],
    "image/jpeg": [255, 216, 255],
    "application/pdf": [37, 80, 68, 70, 45]
  };
  const signature = signatures[fileFormat(file, slot.allowsPdf)];
  const data = new Uint8Array(await file.slice(0, signature.length).arrayBuffer());
  return signature.every((value, index) => value === data[index]);
}

function combinedFileError(files) {
  const size = files.reduce((total, file) => total + (file?.size ?? 0), 0);
  return size >= maxCombinedSize ? "Attachments must total under 5 MB. Remove a file or choose a smaller file." : "";
}

function attachmentSelectionError(slot, file) {
  return fileError(file, slot) || combinedFileError(slots.map(item => item === slot ? file : item.file));
}

function setAttachmentFeedback(message, isError = false) {
  attachmentFeedback.textContent = message;
  attachmentFeedback.classList.toggle("error", isError);
}

function formatSize(size) {
  if (size < 1_000) return size + " B";
  if (size < 1_000_000) return Math.ceil(size / 1_000) + " KB";
  return (size / 1_000_000).toFixed(2) + " MB";
}

function thumbnail(slot) {
  if (slot.url) {
    const img = makeElement("img", "file-thumb");
    img.src = slot.url;
    img.alt = "";
    return img;
  }
  const tile = makeElement("span", "file-thumb");
  tile.append(icon("file"));
  return tile;
}

function renderAttachment(slot) {
  slot.card.replaceChildren();
  slot.card.hidden = !slot.file;
  slot.picker.hidden = Boolean(slot.file);
  if (!slot.file) return;
  const details = makeElement("div", "file-data");
  const actions = makeElement("div", "file-actions");
  const replace = makeElement("button", "", "Replace");
  const remove = makeElement("button", "", "Remove");
  replace.type = remove.type = "button";
  replace.setAttribute("aria-label", "Replace " + slot.label.toLowerCase());
  remove.setAttribute("aria-label", "Remove " + slot.label.toLowerCase());
  replace.addEventListener("click", () => slot.input.click());
  remove.addEventListener("click", () => {
    setFile(slot, null);
    setAttachmentFeedback(slot.label + " removed.");
    slot.picker.focus();
  });
  actions.append(replace, remove);
  details.append(makeElement("strong", "", slot.file.name), makeElement("small", "", formatSize(slot.file.size)), actions);
  slot.card.append(thumbnail(slot), details);
}

function setFile(slot, file) {
  if (slot.url) URL.revokeObjectURL(slot.url);
  slot.file = file;
  slot.url = file && fileFormat(file, slot.allowsPdf).startsWith("image/") ? URL.createObjectURL(file) : null;
  slot.input.value = "";
  renderAttachment(slot);
  layoutPlanner?.attachmentChanged(slot);
}

async function selectFile(slot, file) {
  if (!file || attachmentsBusy) return;
  const error = attachmentSelectionError(slot, file);
  if (error) {
    setAttachmentFeedback(error, true);
    return;
  }
  attachmentsBusy = true;
  syncControls();
  let accepted = false;
  try {
    if (!await matchesFileSignature(file, slot)) {
      setAttachmentFeedback(slot.label + " does not match its file format. Choose another file.", true);
      return;
    }
    const type = fileFormat(file, slot.allowsPdf);
    const attachment = file.type === type ? file : new File([file], file.name, {type, lastModified: file.lastModified});
    setFile(slot, attachment);
    setAttachmentFeedback(slot.label + " added.");
    accepted = true;
  } catch {
    setAttachmentFeedback("Could not read " + slot.label.toLowerCase() + ". Choose the file again.", true);
  } finally {
    attachmentsBusy = false;
    syncControls();
    const focusTarget = accepted || slot.file ? slot.card.querySelector("button") : slot.picker;
    focusTarget.focus();
  }
}

for (const slot of slots) {
  slot.picker.addEventListener("click", () => slot.input.click());
  slot.input.addEventListener("change", () => {
    const [file] = slot.input.files;
    slot.input.value = "";
    void selectFile(slot, file);
  });
  slot.element.addEventListener("dragover", event => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = attachmentsBusy ? "none" : "copy";
    if (!attachmentsBusy) slot.element.classList.add("drag-over");
  });
  slot.element.addEventListener("dragleave", event => {
    if (!slot.element.contains(event.relatedTarget)) slot.element.classList.remove("drag-over");
  });
  slot.element.addEventListener("drop", event => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    slot.element.classList.remove("drag-over");
    if (attachmentsBusy) return;
    const files = event.dataTransfer.files;
    if (files.length !== 1) {
      setAttachmentFeedback("Drop one file in each upload area.", true);
      return;
    }
    void selectFile(slot, files[0]);
  });
}

async function loadSampleFile(slot) {
  const response = await fetch("assets/" + slot.sample);
  if (!response.ok) throw new Error("Sample fetch failed");
  const blob = await response.blob();
  const type = slot.sample.endsWith(".png") ? "image/png" : "image/jpeg";
  const file = new File([blob], slot.sample, {type});
  if (fileError(file, slot) || !await matchesFileSignature(file, slot)) throw new Error("Invalid sample");
  if (!slot.allowsPdf) bundledPhotos.add(file);
  return file;
}

sampleAttachments.addEventListener("click", async () => {
  if (attachmentsBusy) return;
  attachmentsBusy = true;
  setAttachmentFeedback("Loading sample attachments…");
  syncControls();
  try {
    const files = await Promise.all(slots.map(loadSampleFile));
    if (combinedFileError(files)) throw new Error("Samples exceed combined size limit");
    slots.forEach((slot, index) => setFile(slot, files[index]));
    setAttachmentFeedback("Three sample attachments added.");
  } catch {
    setAttachmentFeedback("Could not load the sample attachments. Try again or choose files individually.", true);
  } finally {
    attachmentsBusy = false;
    syncControls();
    sampleAttachments.focus();
  }
});

function initLayoutPlanner(slot) {
  const panel = document.querySelector("#drawing-panel");
  const canvas = panel.querySelector("canvas");
  if (typeof FencePlanner === "undefined" || !canvas.getContext("2d")) {
    panel.hidden = true;
    return null;
  }
  const tools = [...panel.querySelectorAll("[data-drawing-tool]")];
  const undo = panel.querySelector("#undo-drawing");
  const clear = panel.querySelector("#clear-drawing");
  const resetButton = panel.querySelector("#reset-drawing");
  const attach = panel.querySelector("#attach-drawing");
  const photoInput = panel.querySelector("#drawing-photo");
  const choosePhoto = panel.querySelector("#choose-drawing-photo");
  const samplePhoto = panel.querySelector("#sample-drawing-photo");
  const sampleLayout = panel.querySelector("#sample-drawing-layout");
  const photoStatus = panel.querySelector("#drawing-photo-status");
  const yardSlots = slots.slice(1);
  const count = panel.querySelector("#drawing-count");
  const status = panel.querySelector("#drawing-state");
  const feedback = panel.querySelector("#drawing-feedback");
  let drawing = new FencePlanner(canvas);
  let kind = "fence";
  let anchor = null;
  let cursor = null;
  let keyboardPoint = {x: drawing.columns / 2, y: drawing.rows / 2};
  let snapshot = null;
  let background = null;
  let active = false;

  function report(message, error = false) {
    feedback.textContent = message;
    feedback.classList.toggle("error", error);
  }

  function containsAttachedDrawing() {
    return Boolean(snapshot && snapshot.file === slot.file);
  }

  function hasLayout() {
    const {fence, gate} = drawing.counts;
    return fence + gate > 0;
  }

  function snapshotIsCurrent() {
    return containsAttachedDrawing() && snapshot.background === background?.file &&
      snapshot.geometry === JSON.stringify(drawing.segments);
  }

  function needsExport() {
    return active && (hasLayout() ? !snapshotIsCurrent() : containsAttachedDrawing());
  }

  function sync() {
    const {fence, gate} = drawing.counts;
    const hasDrawing = fence + gate > 0;
    count.textContent = fence + (fence === 1 ? " fence run" : " fence runs") + " · " + gate + (gate === 1 ? " gate" : " gates");
    const photoDescription = background
      ? background.file.name + " · Original kept as " + background.slot.label.toLowerCase() + "."
      : "Choose a synthetic yard image or try the sample.";
    if (photoStatus.textContent !== photoDescription) photoStatus.textContent = photoDescription;
    status.textContent = "";
    if (snapshotIsCurrent()) status.textContent = "This drawing is attached to your quote.";
    else if (snapshot && !hasDrawing) status.textContent = "Continuing will remove the previous drawing from your quote.";
    else if (active && hasDrawing && slot.file) status.textContent = "Continuing will replace the current planner file with this drawing.";
    else if (active && hasDrawing) status.textContent = "Your drawing will attach when you continue to review.";
    else if (slot.file) status.textContent = "Your selected planner file will be sent with the quote.";
    for (const tool of tools) {
      tool.disabled = attachmentsBusy;
      tool.setAttribute("aria-pressed", String(tool.dataset.drawingTool === kind));
    }
    undo.disabled = attachmentsBusy || !drawing.canUndo;
    clear.disabled = attachmentsBusy || !hasDrawing;
    attach.disabled = attachmentsBusy || !hasDrawing;
    resetButton.disabled = attachmentsBusy || !(background || drawing.canUndo || snapshot || anchor);
    for (const control of [photoInput, choosePhoto, samplePhoto, sampleLayout]) control.disabled = attachmentsBusy;
  }

  function render() {
    drawing.render({cursor, anchor, kind});
  }

  function pointLabel(point) {
    return "column " + (point.x + 1) + ", row " + (point.y + 1);
  }

  function placePoint(point) {
    if (attachmentsBusy) return;
    const label = kind === "fence" ? "Fence run" : "Gate";
    cursor = keyboardPoint = point;
    if (!anchor) {
      anchor = point;
      report(label + " starts at " + pointLabel(point) + ". Choose an end point.");
    } else if (drawing.add(anchor, point, kind)) {
      anchor = null;
      active = true;
      report(label + " added at " + pointLabel(point) + ".");
    } else {
      report("Choose a different end point for this " + label.toLowerCase() + ".", true);
    }
    sync();
    render();
  }

  const arrows = {ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0]};
  canvas.addEventListener("click", event => placePoint(drawing.pointAt(event.clientX, event.clientY)));
  canvas.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || attachmentsBusy) return;
    cursor = drawing.pointAt(event.clientX, event.clientY);
    render();
  });
  canvas.addEventListener("pointerleave", () => {
    cursor = canvas.matches(":focus-visible") ? keyboardPoint : null;
    render();
  });
  canvas.addEventListener("focus", () => {
    cursor = keyboardPoint;
    render();
  });
  canvas.addEventListener("blur", () => {
    cursor = null;
    render();
  });
  canvas.addEventListener("keydown", event => {
    const key = event.key;
    const isArrow = Object.hasOwn(arrows, key);
    if (!isArrow && ![" ", "Enter", "Escape"].includes(key)) return;
    event.preventDefault();
    if (attachmentsBusy) return;
    if (isArrow) {
      const [dx, dy] = arrows[key];
      keyboardPoint = {
        x: Math.max(0, Math.min(drawing.columns, keyboardPoint.x + dx)),
        y: Math.max(0, Math.min(drawing.rows, keyboardPoint.y + dy))
      };
      cursor = keyboardPoint;
      report(pointLabel(cursor) + ".");
      render();
    } else if (key === "Escape") {
      anchor = null;
      report("Start point cleared.");
      sync();
      render();
    } else {
      placePoint(keyboardPoint);
    }
  });

  for (const tool of tools) {
    tool.addEventListener("click", () => {
      kind = tool.dataset.drawingTool;
      anchor = null;
      report("");
      sync();
      render();
    });
  }

  undo.addEventListener("click", () => {
    drawing.undo();
    active = true;
    anchor = null;
    report("Last drawing change undone.");
    sync();
    render();
    if (undo.disabled) canvas.focus();
  });

  clear.addEventListener("click", () => {
    drawing.clear();
    active = true;
    anchor = null;
    report("Drawing cleared. Use Undo to restore it.");
    sync();
    render();
    undo.focus();
  });

  function removeGeneratedDrawing() {
    if (!containsAttachedDrawing()) return;
    setFile(slot, null);
    setAttachmentFeedback("Planner drawing removed.");
  }

  async function save() {
    if (attachmentsBusy) return false;
    if (!hasLayout()) {
      removeGeneratedDrawing();
      return true;
    }
    attachmentsBusy = true;
    syncControls();
    try {
      const blob = await drawing.exportPng({reference: reference.value});
      const file = new File([blob], "fence-layout-" + reference.value + ".png", {type: "image/png"});
      const error = attachmentSelectionError(slot, file);
      if (error) {
        report(error, true);
        return false;
      }
      active = true;
      snapshot = {file, background: background?.file, geometry: JSON.stringify(drawing.segments)};
      setFile(slot, file);
      anchor = null;
      render();
      report("");
      setAttachmentFeedback("Drawing attached as your planner export.");
      return true;
    } catch {
      report("The drawing could not be attached. Your work is still here. Try again.", true);
      return false;
    } finally {
      attachmentsBusy = false;
      syncControls();
    }
  }

  attach.addEventListener("click", async () => {
    await save();
    attach.focus();
  });

  async function selectBackground(getFile, usePreset, control) {
    if (attachmentsBusy) return;
    attachmentsBusy = true;
    report("Loading yard photo…");
    syncControls();
    try {
      const file = await getFile();
      const target = yardSlots.find(item => item.file === file) || background?.slot ||
        yardSlots.find(item => !item.file);
      if (!target) {
        report("Both yard photo slots are in use. Remove one below before choosing a background.", true);
        return;
      }
      const error = attachmentSelectionError(target, file);
      if (error) {
        report(error, true);
        return;
      }
      if (!await matchesFileSignature(file, target)) {
        report("Choose a valid PNG or JPG as your yard photo.", true);
        return;
      }
      const type = fileFormat(file, false);
      const original = file.type === type ? file : new File([file], file.name, {type, lastModified: file.lastModified});
      const image = new Image();
      const photoUrl = URL.createObjectURL(original);
      try {
        image.src = photoUrl;
        await image.decode();
      } finally {
        URL.revokeObjectURL(photoUrl);
      }
      background = {file: original, slot: target};
      if (target.file !== original) setFile(target, original);
      drawing.setBackground(image);
      if (usePreset) drawing.loadSample();
      active = true;
      anchor = null;
      report(usePreset ? "Sample layout loaded. You can edit the fence runs and gate." : "Yard photo added to your planner.");
      render();
    } catch {
      report("The yard photo could not be opened. Choose a valid PNG or JPG and try again.", true);
    } finally {
      attachmentsBusy = false;
      syncControls();
      control.focus();
    }
  }

  choosePhoto.addEventListener("click", () => photoInput.click());
  photoInput.addEventListener("change", () => {
    const [file] = photoInput.files;
    photoInput.value = "";
    if (file) void selectBackground(() => file, false, choosePhoto);
  });

  function getSampleYard() {
    const sample = yardSlots.find(item => item.file?.name === yardSlots[0].sample && bundledPhotos.has(item.file));
    return sample?.file ?? loadSampleFile(yardSlots[0]);
  }

  samplePhoto.addEventListener("click", () => selectBackground(getSampleYard, false, samplePhoto));
  sampleLayout.addEventListener("click", () => selectBackground(getSampleYard, true, sampleLayout));

  function reset() {
    removeGeneratedDrawing();
    drawing = new FencePlanner(canvas);
    keyboardPoint = {x: drawing.columns / 2, y: drawing.rows / 2};
    kind = "fence";
    anchor = cursor = snapshot = background = null;
    active = false;
    render();
    sync();
  }

  resetButton.addEventListener("click", () => {
    reset();
    report("Planner reset. Your yard photo attachments are still in the quote.");
    choosePhoto.focus();
  });

  render();
  return {
    sync,
    save,
    needsExport,
    containsAttachedDrawing,
    focusError() {
      panel.open = true;
      attach.focus();
    },
    attachmentChanged(changed) {
      if (changed === slot && !containsAttachedDrawing()) {
        active = false;
        snapshot = null;
        report("");
      }
      if (background?.slot === changed && changed.file !== background.file) {
        background = null;
        drawing.setBackground(null);
        render();
        report("The background photo was removed from the drawing.");
      }
      sync();
    },
    reset() {
      panel.open = false;
      reset();
      report("");
    }
  };
}

function fieldValue(name) {
  return form.elements.namedItem(name).value.trim();
}

function packetSection(heading, editable, editStage) {
  const section = makeElement("section", "packet-section");
  const title = makeElement("div");
  title.append(makeElement("h3", "", heading));
  if (editable) {
    const button = makeElement("button", "sample-button", "Edit");
    button.type = "button";
    button.dataset.edit = editStage;
    button.setAttribute("aria-label", "Edit " + heading.toLowerCase());
    button.addEventListener("click", () => navigate(editStage));
    title.append(button);
  }
  section.append(title);
  return section;
}

function addDetails(section, rows) {
  const list = makeElement("dl");
  for (const [label, value] of rows) {
    const pair = makeElement("div");
    pair.append(makeElement("dt", "", label), makeElement("dd", "", value));
    list.append(pair);
  }
  section.append(list);
}

function renderPacket(container, editable) {
  container.replaceChildren();
  const ref = makeElement("div", "reference-box");
  ref.append(makeElement("span", "", "Project reference"), makeElement("strong", "", reference.value));
  const contact = packetSection("Customer details", editable, 1);
  addDetails(contact, [
    ["Full name", fieldValue("full_name")], ["Phone number", fieldValue("phone")],
    ["Email address", fieldValue("email")], ["Town / ZIP code", fieldValue("location")]
  ]);
  const specs = packetSection("Fence specifications", editable, 1);
  addDetails(specs, [
    ["Project type", fieldValue("project_type")], ["Preferred material", fieldValue("material")],
    ["Target height", fieldValue("height")], ["Approximate length", fieldValue("length_ft") + " ft"],
    ["Gate requirements", fieldValue("gates")]
  ]);
  const notes = packetSection("Project description", editable, 1);
  notes.append(makeElement("p", "", fieldValue("notes") || "No additional notes."));
  const selected = slots.filter(slot => slot.file);
  const files = packetSection("Attachments (" + selected.length + ")", editable, 2);
  if (selected.length) {
    const list = makeElement("ul", "packet-files");
    for (const slot of selected) {
      const item = makeElement("li");
      const details = makeElement("div", "file-data");
      details.append(makeElement("strong", "", slot.file.name), makeElement("small", "", slot.label + " · " + formatSize(slot.file.size)));
      item.append(thumbnail(slot), details);
      list.append(item);
    }
    files.append(list);
    if (editable && layoutPlanner?.containsAttachedDrawing()) {
      const preview = makeElement("img", "layout-preview");
      preview.src = slots[0].url;
      preview.alt = "Fence layout sketch attached to this request";
      files.append(preview);
    }
  } else {
    files.append(makeElement("p", "", "No files attached."));
  }
  container.append(ref, contact, specs, notes, files);
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (stage !== 4 || !endpoint || submitting || attachmentsBusy || submitted) return;
  submitError.textContent = "";
  if (!validateProject()) return;
  const acknowledgment = form.elements.namedItem("demo_acknowledgment");
  if (!acknowledgment.checked) {
    submitError.textContent = "Confirm the demo data acknowledgment before submitting.";
    acknowledgment.focus();
    return;
  }
  const attachmentError = slots.map(slot => fileError(slot.file, slot)).find(Boolean) ||
    combinedFileError(slots.map(slot => slot.file));
  if (attachmentError) {
    showStage(2);
    setAttachmentFeedback(attachmentError, true);
    return;
  }

  const data = new FormData(form);
  data.set("form-name", "mj-fence-demo-quote");
  for (const field of projectFields) data.set(field.name, field.value.trim());
  for (const slot of slots) {
    if (slot.file) data.set(slot.input.name, slot.file, slot.file.name);
    else data.delete(slot.input.name);
  }
  submitting = true;
  acknowledgment.disabled = true;
  syncControls();
  submitStatus.textContent = "Uploading your demo quote request…";
  try {
    const response = await fetch(endpoint, {method: "POST", body: data, mode: "same-origin"});
    if (!response.ok) {
      submitError.textContent = "Submission failed (HTTP " + response.status + "). Your entries and files are still here. Try again.";
      return;
    }
    submitted = true;
    renderPacket(document.querySelector("#receipt-packet"), false);
    form.hidden = true;
    receipt.hidden = false;
    document.querySelector("#receipt-title").focus();
  } catch {
    submitError.textContent = "The submission could not be confirmed. Your entries and files are still here. Check your connection before retrying.";
  } finally {
    submitting = false;
    acknowledgment.disabled = false;
    submitStatus.textContent = "";
    syncControls();
    if (!submitted) submitButton.focus();
  }
});

document.querySelector("#print-receipt").addEventListener("click", () => window.print());
document.querySelector("#reset-demo").addEventListener("click", () => {
  form.reset();
  for (const field of projectFields) refreshFieldValidity(field);
  for (const slot of slots) setFile(slot, null);
  layoutPlanner?.reset();
  setAttachmentFeedback("");
  submitError.textContent = "";
  submitStatus.textContent = "";
  document.querySelector("#review-packet").replaceChildren();
  document.querySelector("#receipt-packet").replaceChildren();
  submitted = false;
  furthestStage = 1;
  reference.value = createReference();
  receipt.hidden = true;
  form.hidden = false;
  showStage(1);
});

localNotice.hidden = Boolean(endpoint);
reference.value = createReference();
const layoutPlanner = initLayoutPlanner(slots[0]);
showStage(1, false);
