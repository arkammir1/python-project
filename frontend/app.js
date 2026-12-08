
const API_URL = "https://python-project-wcyc.onrender.com/api";

// =========================================
// DAILY MATHEMATICS AND PHYSICS EQUATIONS
// =========================================

const equations = [
  { expression: "(x - h)² + (y - k)² = r²", note: "Equation of a circle" },
  { expression: "F = ma", note: "Newton's second law of motion" },
  { expression: "e^(iπ) + 1 = 0", note: "Euler's identity" },
  { expression: "v = u + at", note: "First equation of motion" },
  { expression: "a² + b² = c²", note: "Pythagorean theorem" },
  { expression: "E = mc²", note: "Mass-energy equivalence" },
  { expression: "∇ · E = ρ / ε₀", note: "Gauss's law of electricity" },
  { expression: "∫ₐᵇ f(x) dx", note: "Definite integral" },
  { expression: "dy/dx = f'(x)", note: "Derivative of a function" },
  { expression: "PV = nRT", note: "Ideal gas law" },
  { expression: "∇²ψ + k²ψ = 0", note: "Helmholtz equation" },
  { expression: "p = mv", note: "Linear momentum" }
];

// =========================================
// ELEMENTS
// =========================================

const functionInput = document.getElementById("function-input");
const mathInput = document.getElementById("math-input");
const keyboardButton = document.getElementById("math-keyboard");
const textKeyboard = document.getElementById("text-keyboard");
let mathReady = false;
let mathActive = false;
let calculationCache = new Map();
let graphLibrary = null;
let activeCalculation = null;
let activeSteps = null;
let currentResult = null;
let startupState = 'idle';
let startupRequest = null;
let startupStarted = 0;
let startupTimer = null;


const operationArea = document.getElementById("operation-area");
const operationButtons = document.querySelectorAll(".operation-button");

const graphRange = document.getElementById("graph-range");
const resultPanel = document.getElementById("result-panel");
const plot = document.getElementById("plot");
const status = document.getElementById("status");

const solveButton = document.getElementById("submit-input");
const clearButton = document.getElementById("clear-input");

const cameraInput = document.getElementById("camera-input");
const imageInput = document.getElementById("image-input");
const imagePreview = document.getElementById("image-preview");
const previewImage = document.getElementById("preview-image");

let recognizedLatex = null;
let imageRecognized = false;
let selectedImage = null;
let recognitionController = null;
const imageStatus = document.getElementById("image-status");
let currentObjectUrl = null;
let isCalculating = false;
let resizeTimeout = null;

// =========================================
// CLOCK
// =========================================

function updateClock() {
  const now = new Date();

  document.getElementById("date").textContent =
    now.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric"
    }).toUpperCase();

  document.getElementById("time").textContent =
    now.toLocaleTimeString("en-IN");
}

function showDailyEquation() {
  const dayNumber = Math.floor(Date.now() / 86400000);
  const item = equations[dayNumber % equations.length];

  document.getElementById("equation").textContent = item.expression;
  document.getElementById("equation-note").textContent = item.note;
}

updateClock();
showDailyEquation();
setInterval(updateClock, 1000);

// =========================================
// SIMPLE COMPOSER
// =========================================

function getActiveExpression() {
  return mathActive ? mathInput.getValue("latex").trim() : functionInput.value.trim();
}

function getInputFormat() {
  if (mathActive) return "latex";
  const value = getActiveExpression();
  return (value === recognizedLatex || /[\\{}]/.test(value)) ? "latex" : "text";
}

function setStatus(message) {
  status.textContent = message;
}

function updateInputState() {
  const hasText = Boolean(getActiveExpression());
  const pendingImage = Boolean(selectedImage && !imageRecognized);
  const busy = Boolean(recognitionController);
  operationArea.hidden = !hasText || pendingImage || busy;
  clearButton.hidden = !hasText;
  solveButton.disabled = busy || (!hasText && !pendingImage);
  solveButton.setAttribute("aria-label", pendingImage ? "Recognize attached expression" : "Show operations");
  solveButton.setAttribute("aria-busy", String(busy));
  if (!hasText || pendingImage) graphRange.hidden = true;
  updateStartupPreview();
}

function showOperations() {
  if (!getActiveExpression()) {
    setStatus("Enter an equation first.");
    focusEditor();
    return;
  }
  operationArea.hidden = false;
  operationArea.scrollIntoView({behavior: "smooth", block: "nearest"});
  setStatus("Choose an operation.");
}

function focusEditor() { (mathActive ? mathInput : functionInput).focus(); }

function resizeInput() {
  if (mathActive) return;
  functionInput.style.height = "auto";
  functionInput.style.height = Math.min(functionInput.scrollHeight, 160) + "px";
}

function submitInput() {
  if (recognitionController) return;
  if (selectedImage && !imageRecognized) {
    recognizeImage();
  } else {
    showOperations();
  }
}

mathInput.addEventListener("input", () => {
  resetDetailedSteps();
  updateInputState();
  resultPanel.hidden = true;
  setStatus("");
});
mathInput.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    submitInput();
  }
});
function showMathEditor(latex, focus = false) {
  if (!mathReady) return false;
  mathInput.setValue(latex);
  mathActive = true;
  functionInput.hidden = true;
  mathInput.hidden = false;
  textKeyboard.hidden = false;
  keyboardButton.setAttribute("aria-pressed", "true");
  updateInputState();
  if (focus) {
    mathInput.focus();
    if (window.mathVirtualKeyboard) window.mathVirtualKeyboard.show();
  }
  return true;
}

function showTextEditor() {
  if (mathActive) {
    const latex = mathInput.getValue("latex").trim();
    recognizedLatex = latex;
    functionInput.value = latex;
  }
  if (window.mathVirtualKeyboard) window.mathVirtualKeyboard.hide();
  mathActive = false;
  mathInput.hidden = true;
  functionInput.hidden = false;
  textKeyboard.hidden = true;
  keyboardButton.setAttribute("aria-pressed", "false");
  resizeInput();
  updateInputState();
  functionInput.focus();
}

keyboardButton.addEventListener("click", () => {
  if (!mathReady) {
    setStatus("Math keyboard is loading. You can type in the regular input meanwhile.");
    functionInput.focus();
    return;
  }
  if (mathActive) {
    mathInput.focus();
    if (window.mathVirtualKeyboard) window.mathVirtualKeyboard.show();
    return;
  }
  const text = functionInput.value.trim();
  // Preserve the original text rather than silently guessing its meaning.
  if (text && getInputFormat() === "text") {
    setStatus("Use the regular field for this expression, or clear it to start using the math keyboard.");
    functionInput.focus();
    return;
  }
  showMathEditor(text, true);
});
textKeyboard.addEventListener("click", showTextEditor);

functionInput.addEventListener("input", () => {
  resetDetailedSteps();
  if (getActiveExpression() !== recognizedLatex) recognizedLatex = null;
  updateInputState();
  resizeInput();
  resultPanel.hidden = true;
  setStatus("");
});

functionInput.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    submitInput();
  }
});

solveButton.addEventListener("click", submitInput);

clearButton.addEventListener("click", () => {
  resetDetailedSteps();
  functionInput.value = "";
  if (mathReady) mathInput.setValue("");
  recognizedLatex = null;
  clearImage();
  resizeInput();
  updateInputState();
  resultPanel.hidden = true;
  setStatus("");
  focusEditor();
});

// Attachment menu
const attachmentTrigger = document.getElementById("attachment-trigger");
const attachmentMenu = document.getElementById("attachment-menu");

function setAttachmentMenu(open) {
  attachmentMenu.hidden = !open;
  attachmentTrigger.setAttribute("aria-expanded", String(open));
}

attachmentTrigger.addEventListener("click", () => setAttachmentMenu(attachmentMenu.hidden));
document.addEventListener("click", event => {
  if (!attachmentMenu.contains(event.target) && !attachmentTrigger.contains(event.target)) {
    setAttachmentMenu(false);
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !attachmentMenu.hidden) {
    setAttachmentMenu(false);
    attachmentTrigger.focus();
  }
});

document.getElementById("camera-trigger").addEventListener("click", () => {
  setAttachmentMenu(false);
  cameraInput.click();
});
document.getElementById("upload-trigger").addEventListener("click", () => {
  setAttachmentMenu(false);
  imageInput.click();
});
cameraInput.addEventListener("change", handleImageSelection);
imageInput.addEventListener("change", handleImageSelection);

function handleImageSelection(event) {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    setStatus("Please select an image file.");
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    setStatus("Please select an image smaller than 10 MB.");
    return;
  }
  clearImage();
  selectedImage = file;
  currentObjectUrl = URL.createObjectURL(file);
  previewImage.src = currentObjectUrl;
  imagePreview.hidden = false;
  imageStatus.textContent = "Photo attached. Tap the arrow to recognize.";
  resultPanel.hidden = true;
  setStatus("");
  updateInputState();
}

function clearImage() {
  if (recognitionController) recognitionController.abort();
  recognitionController = null;
  selectedImage = null;
  imageRecognized = false;
  if (currentObjectUrl) {
    URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl = null;
  }
  previewImage.removeAttribute("src");
  imagePreview.hidden = true;
  updateInputState();
}

document.getElementById("remove-image").addEventListener("click", () => {
  clearImage();
  setStatus("");
});

// Decode and downsize on-device to reduce upload size and remove photo metadata.
async function prepareRecognitionImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not prepare the image.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob || blob.size > 4 * 1024 * 1024) {
      throw new Error("Image is too large. Crop it and try again.");
    }
    return blob;
  } catch (error) {
    if (error.name === "EncodingError") {
      throw new Error("This image could not be opened. Try a JPEG, PNG or screenshot.");
    }
    throw error;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function recognizeImage() {
  if (!selectedImage || recognitionController) return;
  if (getActiveExpression() && !window.confirm("Replace the current equation with the recognized expression?")) return;

  const file = selectedImage;
  const initialExpression = getActiveExpression();
  const controller = new AbortController();
  recognitionController = controller;
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 120000);
  updateInputState();
  imageStatus.textContent = "Reading the handwritten mathematics...";
  setStatus("");

  try {
    imageStatus.textContent = "Preparing image...";
    const image = await prepareRecognitionImage(file);
    if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
    imageStatus.textContent = "Recognizing equation... Temporary failures are retried automatically.";
    const response = await fetch(API_URL + "/recognize", {
      method: "POST",
      headers: {"Content-Type": "image/jpeg"},
      body: image,
      signal: controller.signal
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.detail === "string"
      ? data.detail : "Recognition unavailable. Please try again.");
    if (typeof data.latex !== "string" || !data.latex.trim()) {
      throw new Error("No equation detected. Try a clearer photo.");
    }
    if (controller.signal.aborted || selectedImage !== file) return;
    if (getActiveExpression() !== initialExpression) {
      imageStatus.textContent = "Your input changed. Tap the arrow again to recognize.";
      return;
    }
    markStartupReady();
    recognizedLatex = data.latex.trim();
    functionInput.value = recognizedLatex;
    if (mathReady) showMathEditor(recognizedLatex);
    imageRecognized = true;
    resizeInput();
    resultPanel.hidden = true;
    graphRange.hidden = true;
    updateInputState();
    imageStatus.textContent = "Equation recognized. Check and edit it before calculating.";
    setStatus("Verify the equation, then choose an operation.");
  } catch (error) {
    if (selectedImage !== file || recognitionController !== controller) return;
    imageStatus.textContent = timedOut ? "Recognition timed out. Try again."
      : error.name === "AbortError" ? "Recognition canceled."
      : error.message || "Could not recognize this image.";
    setStatus(imageStatus.textContent);
  } finally {
    clearTimeout(timeout);
    if (recognitionController === controller) {
      recognitionController = null;
      updateInputState();
    }
  }
}

// =========================================
// SAFE HTML
// =========================================

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

// =========================================
// DISPLAY ANSWER — IMPROVED RESULTS UI
// =========================================

function typeset(target) {
  if (!window.katex) return;
  target.querySelectorAll("[data-latex]").forEach(node => {
    try { window.katex.render(node.dataset.latex, node, {throwOnError: true, trust: false, displayMode: false}); }
    catch (_) { /* preserve readable fallback */ }
  });
}
function mathMarkup(latex, fallback) {
  return latex ? '<span class="rendered-math" data-latex="' + escapeHtml(latex) + '">' + escapeHtml(fallback) + '</span>' : escapeHtml(fallback);
}
function renderAnswer(value, data = {}) {
  const target = document.getElementById("answer");

  if (Array.isArray(value)) {
    if (!value.length) {
      target.innerHTML = `
        <div class="answer-message">
          No finite critical points were found.
        </div>
      `;
      return;
    }

    target.innerHTML = `
      <div class="answer-grid">
        ${value.map((point, index) => `
          <div class="answer-card">
            <div class="answer-card-label">
              CRITICAL POINT ${index + 1}
            </div>

            <div class="answer-coordinate">
              <span>x</span>
              <strong>${mathMarkup(point.x_latex, point.x)}</strong>
            </div>

            <div class="answer-coordinate">
              <span>f(x)</span>
              <strong>${mathMarkup(point.y_latex, point.y)}</strong>
            </div>

            <div class="answer-classification">
              ${escapeHtml(point.type)}
            </div>
          </div>
        `).join("")}
      </div>
    `;

    return;
  }

  if (value && typeof value === "object") {
    target.innerHTML = `
      <div class="answer-grid">
        ${Object.entries(value).map(([key, val]) => `
          <div class="answer-card">
            <div class="answer-card-label">
              ${escapeHtml(key.replace(/_/g, " "))}
            </div>

            <div class="answer-value">
              ${mathMarkup(data.answer_fields_latex?.[key], val)}
            </div>
          </div>
        `).join("")}
      </div>
    `;

    return;
  }

  target.innerHTML = `
    <div class="answer-main">
      ${mathMarkup(data.answer_latex, value)}
    </div>
  `;
}

// =========================================
// RENDER SOLUTION STEPS
// =========================================

function renderSteps(steps, latex = []) {
  const target = document.getElementById("steps");

  target.innerHTML = (steps || []).map((step, index) => `
    <div class="solution-step">
      <div class="step-number">${index + 1}</div>
      <div class="step-content">${mathMarkup(latex[index], step)}</div>
    </div>
  `).join("");
}

// =========================================
// PLOTLY GRAPH
// =========================================

async function renderGraph(graph) {
  if (!graph || typeof Plotly === "undefined") {
    return;
  }

  if (plot.data) {
    Plotly.purge(plot);
  }

  plot.innerHTML = "";
  plot.style.width = "100%";
  plot.style.maxWidth = "100%";

  await Plotly.newPlot(
    plot,
    [{
      x: graph.x,
      y: graph.y,
      type: "scatter",
      mode: "lines",
      line: {
        color: "#ffffff",
        width: 2
      }
    }],
    {
      autosize: true,
      paper_bgcolor: "#000000",
      plot_bgcolor: "#000000",
      font: {
        color: "#dddddd",
        size: 12
      },
      margin: {
        l: 48,
        r: 18,
        t: 20,
        b: 45,
        pad: 2
      },
      xaxis: {
        gridcolor: "#292929",
        zerolinecolor: "#777777",
        automargin: true
      },
      yaxis: {
        gridcolor: "#292929",
        zerolinecolor: "#777777",
        automargin: true
      }
    },
    {
      responsive: true,
      displayModeBar: false,
      scrollZoom: false
    }
  );

  requestAnimationFrame(() => {
    Plotly.Plots.resize(plot);
  });
}

// =========================================
// CALCULATE
// =========================================

function loadPlotly() {
  if (window.Plotly) return Promise.resolve();
  if (!graphLibrary) {
    graphLibrary = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.plot.ly/plotly-2.35.2.min.js";
      script.onload = resolve;
      script.onerror = () => { script.remove(); graphLibrary = null; reject(new Error("Graph library failed to load. Try again.")); };
      document.head.appendChild(script);
    });
  }
  return graphLibrary;
}

async function calculate(operationName) {
  const expression = getActiveExpression();

  if (!expression) {
    setStatus("Enter an equation first.");
    return;
  }

  if (isCalculating || recognitionController || (selectedImage && !imageRecognized)) return;

  const lower = Number(document.getElementById("lower").value);
  const upper = Number(document.getElementById("upper").value);

  if (
    operationName === "graph" &&
    (!Number.isFinite(lower) ||
      !Number.isFinite(upper) ||
      lower >= upper)
  ) {
    setStatus("Enter a valid graph range. Upper X must be greater than Lower X.");
    return;
  }

  isCalculating = true;

  operationButtons.forEach(button => {
    button.disabled = true;
  });

  document.getElementById("plot-confirm").disabled = true;

  resetDetailedSteps();
  if (startupState !== "ready") { startupHint.textContent = tips[operationName] || "Your calculation is queued with the server."; }
  setStatus(startupState === "ready" ? "Calculating your answer..." : "Connecting and calculating your answer...");
  resultPanel.hidden = true;

  const payload = {
    expression: expression,
    input_format: getInputFormat(),
    operation: operationName,
    lower: lower,
    upper: upper,
    include_steps: false
  };

  const controller = new AbortController();
  activeCalculation = controller;
  const timeout = setTimeout(() => controller.abort(), 120000);
  const slowNotice = setTimeout(() => setStatus("Still working. The server may be waking up, or the expression may need more computation."), 4000);
  const key = JSON.stringify(payload);
  try {
    let data = calculationCache.get(key);
    if (!data) {
      const response = await fetch(`${API_URL}/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        typeof data.detail === "string"
          ? data.detail
          : "Calculation failed."
      );
    }

      if (!Object.prototype.hasOwnProperty.call(data, "answer")) throw new Error("The server is not ready. Try again.");
      cacheResult(key, data);
      markStartupReady();
    }
    if (controller.signal.aborted || expression !== getActiveExpression()) return;
    clearTimeout(slowNotice);
    renderAnswer(data.answer, data);
    currentResult = {payload, full: Array.isArray(data.steps) ? data : null};
    typeset(resultPanel);

    resultPanel.hidden = false;

    if (data.graph) {
      await loadPlotly();
      if (!controller.signal.aborted && expression === getActiveExpression()) await renderGraph(data.graph);
    } else {
      if (plot.data && typeof Plotly !== "undefined") {
        Plotly.purge(plot);
      }

      plot.innerHTML = "";
    }

    setStatus("Calculation complete." + (Number.isFinite(data.compute_ms) ? ` Server computation: ${data.compute_ms} ms.` : ""));

    resultPanel.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } catch (error) {
    console.error("Calculation error:", error);

    setStatus(
      error.name === "AbortError" ? "Calculation timed out. Try a simpler expression or try again." : error.message + " Please check your connection and try again."
    );

  } finally {
    clearTimeout(timeout);
    clearTimeout(slowNotice);
    activeCalculation = null;
    isCalculating = false;

    operationButtons.forEach(button => {
      button.disabled = false;
    });

    document.getElementById("plot-confirm").disabled = false;
  }
}

// =========================================
// OPERATION SELECTION
// =========================================

operationButtons.forEach(button => {
  button.addEventListener("click", () => {
    const operationName = button.dataset.operation;

    resultPanel.hidden = true;

    if (operationName === "graph") {
      graphRange.hidden = false;

      setStatus("Set your graph range, then select Plot Graph.");

      graphRange.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
      });

      return;
    }

    graphRange.hidden = true;
    calculate(operationName);
  });
});

// =========================================
// GRAPH CONFIRMATION
// =========================================

document.getElementById("plot-confirm").addEventListener("click", () => {
  calculate("graph");
});

// =========================================
// NEW CALCULATION
// =========================================

document.getElementById("new-calculation").addEventListener("click", () => {
  resetDetailedSteps();
  resultPanel.hidden = true;
  setStatus("Enter another equation.");

  focusEditor();
});

// =========================================
// RESPONSIVE GRAPH
// =========================================

function resizeGraph() {
  clearTimeout(resizeTimeout);

  resizeTimeout = setTimeout(() => {
    if (
      plot &&
      plot.data &&
      typeof Plotly !== "undefined"
    ) {
      Plotly.Plots.resize(plot);
    }
  }, 150);
}

window.addEventListener("resize", resizeGraph);
window.addEventListener("orientationchange", resizeGraph);

if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", resizeGraph);
}

// =========================================
// PWA INSTALLATION
// =========================================

let deferredInstallPrompt = null;

const installButton = document.getElementById("install-app");

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();

  deferredInstallPrompt = event;
  installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;

  deferredInstallPrompt.prompt();

  await deferredInstallPrompt.userChoice;

  deferredInstallPrompt = null;
  installButton.hidden = true;
});

window.addEventListener("appinstalled", () => {
  installButton.hidden = true;
  setStatus("Python Math Engine installed successfully.");
});

// =========================================
// SERVICE WORKER
// =========================================

if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js")
      .catch(error => {
        console.warn("Service worker registration failed:", error);
      });
  });
}


// Startup health check: a single request, not a recurring keep-alive.
const startupPanel = document.getElementById("startup-panel");
const startupLabel = document.getElementById("startup-label");
const startupPreview = document.getElementById("startup-preview");
const startupHint = document.getElementById("startup-hint");
const startupRetry = document.getElementById("startup-retry");
const startupClock = document.getElementById("startup-clock");
const stepsToggle = document.getElementById("steps-toggle");
const stepsTarget = document.getElementById("steps");
const challenges = [
  {question:"What is the derivative of x³?", choices:["x²","3x²","3x"], correct:1, note:"Power rule: multiply by the exponent and reduce it by one."},
  {question:"Which value is excluded from the domain of 1/(x − 2)?", choices:["0","−2","2"], correct:2, note:"The denominator cannot equal zero."},
  {question:"What is the integral of 2x?", choices:["x² + C","2 + C","2x² + C"], correct:0, note:"Increase the exponent and divide by the new exponent."},
  {question:"For f(x) = x², where is its stationary point?", choices:["1","0","−1"], correct:1, note:"Set f′(x) = 2x = 0."}
];
let challengeIndex = 0;
function showChallenge() {
  const item = challenges[challengeIndex];
  document.getElementById("challenge-question").textContent = item.question;
  const choices = document.getElementById("challenge-choices");
  const feedback = document.getElementById("challenge-feedback");
  feedback.textContent = "";
  choices.replaceChildren();
  item.choices.forEach((choice, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = choice;
    button.addEventListener("click", () => {
      feedback.textContent = (i === item.correct ? "Correct! " : "Answer: " + item.choices[item.correct] + ". ") + item.note;
      choices.querySelectorAll("button").forEach(b => b.disabled = true);
    });
    choices.appendChild(button);
  });
}
document.getElementById("challenge-next").addEventListener("click", () => {
  challengeIndex = (challengeIndex + 1) % challenges.length;
  showChallenge();
});
showChallenge();
const tips = {
  differentiate: "Think about the power, product or chain rule before differentiating.",
  integrate: "Look for a substitution or a standard antiderivative.",
  maxima_minima: "Stationary points occur where the first derivative is zero.",
  domain: "Check denominators, roots and logarithms for restrictions.",
  discontinuity: "Look for points where the function is undefined.",
  graph: "Choose an interval that includes the features you want to inspect."
};

function updateStartupPreview() {
  if (startupState === "ready" || startupState === "idle") return;
  const expression = getActiveExpression();
  startupPreview.textContent = expression ? "Your input: " + expression : "Enter a function, or attach an image while the server starts.";
  if (expression && getInputFormat() === "latex" && window.katex) {
    const math = document.createElement("span");
    try {
      window.katex.render(expression, math, {throwOnError:true,trust:false});
      startupPreview.replaceChildren(document.createTextNode("Your input: "),math);
    } catch (_) { /* keep plain input */ }
  }
}

function markStartupReady() {
  startupState = "ready";
  startupPanel.hidden = true;
  clearInterval(startupTimer);
}

function warmServer() {
  if (startupRequest) return startupRequest;
  startupState = "connecting";
  startupStarted = Date.now();
  startupPanel.hidden = false;
  startupRetry.hidden = true;
  startupLabel.textContent = "Connecting to the math engine";
  startupHint.textContent = "You can type, review your expression or select an operation while the server starts.";
  startupClock.textContent = "0 s";
  updateStartupPreview();
  clearInterval(startupTimer);
  startupTimer = setInterval(() => {
    const seconds = Math.floor((Date.now() - startupStarted)/1000);
    startupClock.textContent = seconds + " s";
    if (startupState === "connecting" && seconds >= 5) startupLabel.textContent = "The server may be waking up";
  }, 1000);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 85000);
  startupRequest = fetch(API_URL + "/health", {cache:"no-store",signal:controller.signal})
    .then(async response => {
      if (!response.ok) throw new Error("Health request failed");
      const data = await response.json();
      if (data.status !== "ok") throw new Error("Backend is not ready");
      markStartupReady();
      return true;
    })
    .catch(() => {
      if (startupState !== "ready") {
        startupState = "failed";
        startupLabel.textContent = "Connection not confirmed";
        startupHint.textContent = "Check your internet connection or retry. Your expression is preserved.";
        startupRetry.hidden = false;
      }
      return false;
    })
    .finally(() => {
      clearTimeout(timeout);
      clearInterval(startupTimer);
      startupRequest = null;
    });
  return startupRequest;
}
startupRetry.addEventListener("click", warmServer);

function resetDetailedSteps() {
  if (activeSteps) activeSteps.abort();
  activeSteps = null;
  currentResult = null;
  stepsTarget.hidden = true;
  stepsTarget.innerHTML = "";
  stepsToggle.disabled = false;
  stepsToggle.textContent = "Show detailed solution";
  stepsToggle.setAttribute("aria-expanded", "false");
}

function cacheResult(key, data) {
  if (calculationCache.size >= 30) calculationCache.delete(calculationCache.keys().next().value);
  calculationCache.set(key, data);
}

stepsToggle.addEventListener("click", async () => {
  if (!currentResult || resultPanel.hidden) return;
  if (!stepsTarget.hidden) {
    stepsTarget.hidden = true;
    stepsToggle.textContent = "Show detailed solution";
    stepsToggle.setAttribute("aria-expanded","false");
    return;
  }
  const selected = currentResult;
  const payload = {...selected.payload, include_steps:true};
  const key = JSON.stringify(payload);
  const controller = new AbortController();
  activeSteps = controller;
  const timeout = setTimeout(() => controller.abort(), 120000);
  stepsToggle.disabled = true;
  stepsToggle.textContent = "Preparing detailed solution…";
  try {
    let data = selected.full || calculationCache.get(key);
    if (!data) {
      const response = await fetch(API_URL + "/analyze", {method:"POST", headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),signal:controller.signal});
      data = await response.json().catch(() => ({}));
      if (!response.ok || !Array.isArray(data.steps)) throw new Error(data.detail || "Detailed solution unavailable.");
      cacheResult(key,data);
    }
    if (controller.signal.aborted || currentResult !== selected || resultPanel.hidden) return;
    selected.full = data;
    renderSteps(data.steps,data.step_latex || []);
    typeset(stepsTarget);
    stepsTarget.hidden = false;
    stepsToggle.textContent = "Hide detailed solution";
    stepsToggle.setAttribute("aria-expanded","true");
  } catch (error) {
    if (currentResult === selected && !resultPanel.hidden) {
      stepsToggle.textContent = "Retry detailed solution";
      setStatus("The final answer is still available. Could not load detailed steps.");
    }
  } finally {
    clearTimeout(timeout);
    if (activeSteps === controller) {
      activeSteps = null;
      stepsToggle.disabled = false;
      if (stepsToggle.textContent === "Preparing detailed solution…") stepsToggle.textContent = "Show detailed solution";
    }
  }
});

// =========================================
// INITIAL STATE
// =========================================

resizeInput();
updateInputState();
customElements.whenDefined("math-field").then(() => {
  mathReady = true;
  if (imageRecognized && recognizedLatex && functionInput.value.trim() === recognizedLatex && document.activeElement !== functionInput) {
    showMathEditor(recognizedLatex);
  }
}).catch(() => {});

// A single health request on opening the app starts waking the free server
// while the user is entering a function. No recurring keep-alive polling.
warmServer();
