/*
 * مسار — منطق الواجهة: بناء الشبكة، الرسم بالماوس واللمس،
 * توليد المتاهة، وتشغيل الخوارزميات خطوة بخطوة.
 */
(function () {
  'use strict';

  const ROWS = 20;
  const COLS = 32;
  const EMPTY = 0;
  const WALL = 1;
  const DEFAULT_START = { row: 9, col: 2 };
  const DEFAULT_GOAL = { row: 10, col: 29 };

  // تأخير كل خطوة (ms) مقابل قيمة شريط السرعة من 1 إلى 10.
  const SPEED_DELAYS = [64, 44, 30, 20, 13, 8, 5, 3, 1, 0];

  const ALGO_INFO = {
    astar: { name: 'A*', mode: 'بحث موجّه' },
    bfs: { name: 'BFS', mode: 'بحث شامل' },
  };

  const state = {
    grid: [],
    start: { ...DEFAULT_START },
    goal: { ...DEFAULT_GOAL },
    algorithm: 'astar',
    mode: 'idle', // idle | running | stopped | done
    isRunning: false,
    runId: 0,
    visitedCount: 0,
    elapsed: 0,
    pathLength: null,
    lastResult: null,
    hasVisualization: false,
    dragging: null,
  };

  // آخر نتيجة مكتملة لكل خوارزمية على الشبكة الحالية.
  const results = { astar: null, bfs: null };
  const cells = [];
  const els = {};

  /* ============ التهيئة ============ */
  function init() {
    cacheElements();
    buildGrid();
    bindEvents();
    updateSpeedUI();
    resetAll();
  }

  function cacheElements() {
    els.app = document.querySelector('.app-shell');
    els.grid = document.getElementById('grid');
    els.gridScroll = document.getElementById('gridScroll');
    els.runBtn = document.getElementById('runBtn');
    els.mazeBtn = document.getElementById('mazeBtn');
    els.clearPathBtn = document.getElementById('clearPathBtn');
    els.resetBtn = document.getElementById('resetBtn');
    els.speed = document.getElementById('speed');
    els.speedLabel = document.getElementById('speedLabel');
    els.statusPill = document.getElementById('statusPill');
    els.statusText = document.getElementById('statusText');
    els.activeAlgoChip = document.getElementById('activeAlgoChip');
    els.statVisited = document.getElementById('statVisited');
    els.statLength = document.getElementById('statLength');
    els.statTime = document.getElementById('statTime');
    els.compareNote = document.getElementById('compareNote');
    els.algoInputs = Array.from(document.querySelectorAll('input[name="algorithm"]'));
    els.compareRows = {};
    document.querySelectorAll('.compare-row').forEach((row) => {
      els.compareRows[row.dataset.algo] = row;
    });
  }

  function createEmptyGrid() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(EMPTY));
  }

  function buildGrid() {
    const fragment = document.createDocumentFragment();

    for (let row = 0; row < ROWS; row++) {
      cells[row] = [];
      const rowEl = document.createElement('div');
      rowEl.className = 'grid-row';
      rowEl.setAttribute('role', 'row');

      for (let col = 0; col < COLS; col++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.dataset.row = String(row);
        cell.dataset.col = String(col);
        cell.setAttribute('role', 'gridcell');
        rowEl.appendChild(cell);
        cells[row][col] = cell;
      }

      fragment.appendChild(rowEl);
    }

    els.grid.appendChild(fragment);
  }

  /* ============ رسم حالة الشبكة ============ */
  function describeCell(row, col) {
    let label = 'فارغة';
    if (row === state.start.row && col === state.start.col) label = 'نقطة البداية';
    else if (row === state.goal.row && col === state.goal.col) label = 'نقطة الهدف';
    else if (state.grid[row][col] === WALL) label = 'جدار';
    return `صف ${row + 1}، عمود ${col + 1}: ${label}`;
  }

  function updateCellDescription(row, col) {
    cells[row][col].setAttribute('aria-label', describeCell(row, col));
  }

  // إعادة رسم كل الخلايا من حالة البيانات (تُستخدم عند الضبط وتوليد المتاهة).
  function renderGrid() {
    els.grid.style.removeProperty('--path-gap');
    els.grid.classList.remove('has-path', 'is-locked', 'is-dragging');
    els.grid.setAttribute('aria-label', 'شبكة المتاهة، 20 صفاً و32 عموداً');

    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const cell = cells[row][col];
        cell.className = 'cell';
        cell.removeAttribute('style');

        if (row === state.start.row && col === state.start.col) {
          cell.classList.add('start');
        } else if (row === state.goal.row && col === state.goal.col) {
          cell.classList.add('goal');
        } else if (state.grid[row][col] === WALL) {
          cell.classList.add('wall');
        }

        cell.setAttribute('aria-label', describeCell(row, col));
      }
    }
  }

  // إزالة آثار البحث فقط (المستكشَف والمسار) مع إبقاء الجدران والنقطتين.
  function clearVisualMarks() {
    els.grid.style.removeProperty('--path-gap');
    els.grid.classList.remove('has-path');

    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const cell = cells[row][col];
        cell.classList.remove('visited', 'path');
        cell.style.removeProperty('--path-step');
      }
    }
  }

  // تصفير نتيجة التشغيل الحالي دون المساس بجدول المقارنة.
  function resetCurrentRun() {
    state.runId++;
    state.isRunning = false;
    state.dragging = null;
    state.mode = 'idle';
    state.visitedCount = 0;
    state.elapsed = 0;
    state.pathLength = null;
    state.lastResult = null;
    state.hasVisualization = false;

    clearVisualMarks();
    els.grid.classList.remove('is-locked', 'is-dragging');
    renderStats();
    updateActionState();
  }

  function resetAll() {
    state.runId++;
    state.grid = createEmptyGrid();
    state.start = { ...DEFAULT_START };
    state.goal = { ...DEFAULT_GOAL };
    results.astar = null;
    results.bfs = null;

    resetCurrentRun();
    applyAlgorithm('astar', { clearRun: false });
    renderGrid();
    renderStats();
    updateComparison();
    updateActionState();
    setStatus('جاهزة للاستكشاف', 'idle');
  }

  function applyAlgorithm(value, { clearRun = true } = {}) {
    state.algorithm = value;

    els.algoInputs.forEach((input) => {
      input.checked = input.value === value;
    });

    els.app.dataset.algo = value;
    els.activeAlgoChip.textContent = ALGO_INFO[value].name;

    // عند تبديل الخوارزمية نمسح عرض السابقة، وتبقى نتائجها في جدول المقارنة.
    if (clearRun && state.hasVisualization) {
      resetCurrentRun();
      setStatus('جاهزة للاستكشاف', 'idle');
    }

    updateActionState();
  }

  /* ============ الإحصاءات ============ */
  function formatMs(ms) {
    if (!Number.isFinite(ms)) return '0.00';
    return ms >= 10 ? ms.toFixed(1) : ms.toFixed(2);
  }

  function renderStats() {
    els.statVisited.textContent = String(state.visitedCount);
    els.statTime.textContent = formatMs(state.elapsed);

    let lengthText = '0';
    if (state.mode === 'running' || state.mode === 'stopped') {
      lengthText = '—';
    } else if (state.mode === 'done') {
      lengthText = state.lastResult && state.lastResult.found ? String(state.pathLength) : '—';
    }
    els.statLength.textContent = lengthText;
  }

  function updateComparison() {
    ['astar', 'bfs'].forEach((key) => {
      const row = els.compareRows[key];
      const result = results[key];
      row.classList.toggle('has-result', Boolean(result));
      row.querySelector('.cmp-visited').textContent = result ? String(result.visitedNodes) : '—';
      row.querySelector('.cmp-length').textContent = result
        ? result.found ? String(result.pathLength) : '—'
        : '—';
      row.querySelector('.cmp-time').textContent = result ? formatMs(result.timeMs) : '—';
    });

    const a = results.astar;
    const b = results.bfs;

    if (!a || !b) {
      els.compareNote.hidden = true;
      els.compareNote.textContent = '';
      return;
    }

    let note;
    if (a.visitedNodes === b.visitedNodes) {
      note = 'استكشفت الخوارزميتان العدد نفسه من العقد على هذه المتاهة.';
    } else {
      const aWins = a.visitedNodes < b.visitedNodes;
      const fewer = aWins ? a : b;
      const more = aWins ? b : a;
      const diff = more.visitedNodes - fewer.visitedNodes;
      const pct = Math.round((diff / more.visitedNodes) * 100);
      const winner = aWins ? 'A*' : 'BFS';
      const other = aWins ? 'BFS' : 'A*';
      note = `<bdi dir="ltr">${winner}</bdi> استكشفت ${diff} عقدة أقل من <bdi dir="ltr">${other}</bdi>، أي بنسبة ${pct}%.`;
    }

    if (a.found && b.found && a.pathLength === b.pathLength) {
      note += ' وللخوارزميتين المسار الأقصر نفسه.';
    }

    els.compareNote.innerHTML = note;
    els.compareNote.hidden = false;
  }

  // أي تغيير في الجدران أو النقطتين يُبطل المقارنة القديمة.
  function invalidateComparison() {
    if (results.astar === null && results.bfs === null) return;
    results.astar = null;
    results.bfs = null;
    updateComparison();
  }

  function setStatus(text, tone) {
    els.statusText.textContent = text;
    els.statusPill.dataset.tone = tone;
  }

  function speedName(value) {
    if (value >= 10) return 'فورية';
    if (value >= 7) return 'سريعة';
    if (value >= 4) return 'متوازنة';
    return 'هادئة';
  }

  function updateSpeedUI() {
    const value = Number(els.speed.value);
    const percent = ((value - 1) / 9) * 100;
    const label = speedName(value);
    els.speed.style.setProperty('--fill', `${percent}%`);
    els.speedLabel.textContent = label;
    els.speed.setAttribute('aria-valuetext', label);
  }

  function getSpeedDelay() {
    const value = Math.min(10, Math.max(1, Number(els.speed.value)));
    return SPEED_DELAYS[value - 1];
  }

  // تحديث حالة الأزرار أثناء التشغيل.
  function updateActionState() {
    const running = state.isRunning;

    els.runBtn.classList.toggle('is-stop', running);
    els.runBtn.querySelector('.run-label').textContent = running ? 'إيقاف البحث' : 'تشغيل البحث';
    els.clearPathBtn.disabled = running || !state.hasVisualization;
    els.mazeBtn.disabled = running;
    els.resetBtn.disabled = running;
    els.algoInputs.forEach((input) => {
      input.disabled = running;
    });
    els.grid.classList.toggle('is-locked', running);
  }

  /* ============ ربط الأحداث ============ */
  function bindEvents() {
    els.runBtn.addEventListener('click', () => {
      if (state.isRunning) stopSearch();
      else runSearch();
    });
    els.mazeBtn.addEventListener('click', generateMaze);
    els.clearPathBtn.addEventListener('click', clearPathOnly);
    els.resetBtn.addEventListener('click', resetAll);
    els.speed.addEventListener('input', updateSpeedUI);

    els.algoInputs.forEach((input) => {
      input.addEventListener('change', () => {
        if (input.checked) applyAlgorithm(input.value);
      });
    });

    // أحداث المؤشر (ماوس + لمس) عبر Pointer Events.
    els.grid.addEventListener('pointerdown', onPointerDown);
    els.grid.addEventListener('contextmenu', (event) => event.preventDefault());
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', onPointerUp);

    window.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (state.isRunning) stopSearch();
      else onPointerUp();
    });
  }

  /* ============ الرسم بالماوس واللمس ============ */
  function cellFromPoint(clientX, clientY) {
    const target = document.elementFromPoint(clientX, clientY);
    const cell = target ? target.closest('.cell') : null;
    if (!cell || !els.grid.contains(cell)) return null;
    return { row: Number(cell.dataset.row), col: Number(cell.dataset.col) };
  }

  function isEndpoint(row, col) {
    return (
      (row === state.start.row && col === state.start.col) ||
      (row === state.goal.row && col === state.goal.col)
    );
  }

  function onPointerDown(event) {
    if (state.isRunning) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const hit = cellFromPoint(event.clientX, event.clientY);
    if (!hit) return;
    event.preventDefault();

    const cell = cells[hit.row][hit.col];
    const isEndpointCell = cell.classList.contains('start') || cell.classList.contains('goal');

    // أي تعديل يدوي على الشبكة يُنهي عرض النتيجة السابقة ويعيد الحالة إلى «جاهزة».
    if (state.hasVisualization) resetCurrentRun();
    setStatus('جاهزة للاستكشاف', 'idle');

    // سحب نقطة البداية أو الهدف.
    if (isEndpointCell) {
      const type = cell.classList.contains('start') ? 'start' : 'goal';
      state.dragging = { type, last: hit };
      els.grid.classList.add('is-dragging');
      return;
    }

    // الرسم فوق خلية عادية: نرسم جداراً أو نمحوه.
    const value = state.grid[hit.row][hit.col] === WALL ? EMPTY : WALL;
    state.dragging = { type: value === WALL ? 'wall' : 'erase', last: hit };
    els.grid.classList.add('is-dragging');
    applyWall(hit.row, hit.col, value);
  }

  function onPointerMove(event) {
    if (!state.dragging || state.isRunning) return;

    const hit = cellFromPoint(event.clientX, event.clientY);
    if (!hit) return;
    event.preventDefault();

    const drag = state.dragging;
    if (hit.row === drag.last.row && hit.col === drag.last.col) return;

    if (drag.type === 'start' || drag.type === 'goal') {
      if (moveEndpoint(drag.type, hit)) drag.last = hit;
      return;
    }

    // ملء الفراغ بين آخر خلية والخلية الحالية عند السحب السريع.
    const value = drag.type === 'wall' ? WALL : EMPTY;
    cellsOnLine(drag.last, hit).forEach((point) => {
      if (!isEndpoint(point.row, point.col)) applyWall(point.row, point.col, value);
    });
    drag.last = hit;
  }

  function onPointerUp() {
    if (!state.dragging) return;
    state.dragging = null;
    els.grid.classList.remove('is-dragging');
  }

  // خوارزمية بريسنهام لتوليد الخلايا الواقعة على الخط بين نقطتين.
  function cellsOnLine(from, to) {
    const points = [];
    let row = from.row;
    let col = from.col;
    const rowDiff = Math.abs(to.row - row);
    const colDiff = Math.abs(to.col - col);
    const rowStep = row < to.row ? 1 : -1;
    const colStep = col < to.col ? 1 : -1;
    let error = colDiff - rowDiff;

    while (true) {
      points.push({ row, col });
      if (row === to.row && col === to.col) break;
      const doubled = error * 2;
      if (doubled > -rowDiff) {
        error -= rowDiff;
        col += colStep;
      }
      if (doubled < colDiff) {
        error += colDiff;
        row += rowStep;
      }
    }

    return points;
  }

  function applyWall(row, col, value) {
    if (isEndpoint(row, col)) return false;
    if (state.grid[row][col] === value) return false;

    state.grid[row][col] = value;
    const cell = cells[row][col];
    cell.classList.toggle('wall', value === WALL);
    cell.classList.remove('visited', 'path');
    cell.style.removeProperty('--path-step');
    updateCellDescription(row, col);
    invalidateComparison();
    return true;
  }

  function moveEndpoint(type, target) {
    const endpoint = type === 'start' ? state.start : state.goal;
    const other = type === 'start' ? state.goal : state.start;

    if (endpoint.row === target.row && endpoint.col === target.col) return false;
    if (other.row === target.row && other.col === target.col) return false;
    if (state.grid[target.row][target.col] === WALL) return false;

    const oldRow = endpoint.row;
    const oldCol = endpoint.col;
    const oldCell = cells[oldRow][oldCol];
    const newCell = cells[target.row][target.col];

    oldCell.classList.remove(type, 'wall', 'visited', 'path');
    endpoint.row = target.row;
    endpoint.col = target.col;

    newCell.classList.remove('wall', 'visited', 'path');
    newCell.classList.add(type);

    updateCellDescription(oldRow, oldCol);
    updateCellDescription(target.row, target.col);
    invalidateComparison();
    return true;
  }

  /* ============ المتاهة العشوائية ============ */
  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function placeMazeWall(row, col) {
    // لا نضع جداراً فوق البداية أو الهدف؛ وجودهما كفتحة إضافية يحافظ على الاتصال.
    if (isEndpoint(row, col)) return;
    state.grid[row][col] = WALL;
  }

  /*
   * التقسيم العودي (Recursive Division) بنسخة مضمونة الاتصال:
   * - الجدران الأفقية توضع على صفوف زوجية، والفتحات على أعمدة فردية.
   * - الجدران العمودية توضع على أعمدة زوجية، والفتحات على صفوف فردية.
   * بذلك تكون الخلايا المحيطة بكل فتحة (فردي/فردي) غير قابلة لأن تصبح جداراً،
   * فتبقى جميع الخلايا الفارغة متصلة ويوجد مسار من البداية إلى الهدف دائماً.
   */
  function divideMaze(rowStart, rowEnd, colStart, colEnd) {
    const height = rowEnd - rowStart + 1;
    const width = colEnd - colStart + 1;

    // rowStart و colStart فرديان دائماً؛ أول جدار زوجي يليهما مباشرة.
    const firstWallRow = rowStart + 1;
    const firstWallCol = colStart + 1;
    const lastWallRow = rowEnd % 2 === 0 ? rowEnd - 2 : rowEnd - 1;
    const lastWallCol = colEnd % 2 === 0 ? colEnd - 2 : colEnd - 1;
    const canSplitHorizontally = firstWallRow <= lastWallRow;
    const canSplitVertically = firstWallCol <= lastWallCol;

    if (!canSplitHorizontally && !canSplitVertically) return;

    let horizontal;
    if (canSplitHorizontally && canSplitVertically) {
      horizontal = height > width ? true : width > height ? false : Math.random() < 0.5;
    } else {
      horizontal = canSplitHorizontally;
    }

    if (horizontal) {
      // صف زوجي للجدار، وعمود فردي للفتحة.
      const wallRow = firstWallRow + 2 * randomInt(0, (lastWallRow - firstWallRow) / 2);
      const gapCol = colStart + 2 * randomInt(0, Math.floor((colEnd - colStart) / 2));

      for (let col = colStart; col <= colEnd; col++) {
        if (col !== gapCol) placeMazeWall(wallRow, col);
      }

      divideMaze(rowStart, wallRow - 1, colStart, colEnd);
      divideMaze(wallRow + 1, rowEnd, colStart, colEnd);
    } else {
      // عمود زوجي للجدار، وصف فردي للفتحة.
      const wallCol = firstWallCol + 2 * randomInt(0, (lastWallCol - firstWallCol) / 2);
      const gapRow = rowStart + 2 * randomInt(0, Math.floor((rowEnd - rowStart) / 2));

      for (let row = rowStart; row <= rowEnd; row++) {
        if (row !== gapRow) placeMazeWall(row, wallCol);
      }

      divideMaze(rowStart, rowEnd, colStart, wallCol - 1);
      divideMaze(rowStart, rowEnd, wallCol + 1, colEnd);
    }
  }

  function generateMaze() {
    if (state.isRunning) return;
    resetCurrentRun();
    state.grid = createEmptyGrid();

    // إطار خارجي من الجدران.
    for (let col = 0; col < COLS; col++) {
      state.grid[0][col] = WALL;
      state.grid[ROWS - 1][col] = WALL;
    }
    for (let row = 0; row < ROWS; row++) {
      state.grid[row][0] = WALL;
      state.grid[row][COLS - 1] = WALL;
    }

    divideMaze(1, ROWS - 2, 1, COLS - 2);
    state.grid[state.start.row][state.start.col] = EMPTY;
    state.grid[state.goal.row][state.goal.col] = EMPTY;

    results.astar = null;
    results.bfs = null;

    renderGrid();
    renderStats();
    updateComparison();
    updateActionState();
    setStatus('متاهة جديدة جاهزة للبحث', 'idle');
  }

  function clearPathOnly() {
    if (state.isRunning || !state.hasVisualization) return;
    resetCurrentRun();
    setStatus('تم مسح العرض؛ الشبكة نفسها جاهزة للتجربة الأخرى', 'idle');
    updateActionState();
  }

  /* ============ تشغيل البحث ============ */
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

  function applyPath(path) {
    if (!path || path.length === 0) return;

    // الخلايا الداخلية فقط؛ البداية والهدف يحتفظان بلونهما.
    const inner = path.slice(1, -1);
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // نوزّع ظهور المسار على نحو 420ms كحد أقصى بغض النظر عن طوله.
    const gap = reduceMotion || inner.length === 0 ? 0 : Math.max(4, Math.min(20, Math.round(420 / inner.length)));
    els.grid.style.setProperty('--path-gap', `${gap}ms`);

    inner.forEach((point, index) => {
      const cell = cells[point.row][point.col];
      cell.style.setProperty('--path-step', String(index));
      cell.classList.add('path');
    });

    els.grid.classList.add('has-path');
  }

  function stopSearch() {
    if (!state.isRunning) return;

    state.runId++;
    state.isRunning = false;
    state.mode = 'stopped';
    state.lastResult = null;
    els.grid.classList.remove('is-locked', 'is-dragging');

    setStatus(`توقف البحث عند ${state.visitedCount} عقدة`, 'idle');
    renderStats();
    updateActionState();
  }

  async function runSearch() {
    if (state.isRunning) {
      stopSearch();
      return;
    }

    // إعادة التشغيل على الشبكة نفسها تبدأ من عرض نظيف.
    if (state.hasVisualization) resetCurrentRun();

    const runId = ++state.runId;
    const algorithm = state.algorithm;
    const generator =
      algorithm === 'astar'
        ? window.MazeAlgorithms.aStar(state.grid, state.start, state.goal)
        : window.MazeAlgorithms.bfs(state.grid, state.start, state.goal);

    state.isRunning = true;
    state.mode = 'running';
    state.visitedCount = 0;
    state.elapsed = 0;
    state.pathLength = null;
    state.lastResult = null;
    state.hasVisualization = false;

    els.grid.classList.remove('has-path', 'is-dragging');
    els.grid.classList.add('is-locked');
    setStatus('البحث جارٍ…', 'running');
    renderStats();
    updateActionState();

    let finalResult = null;
    let batch = 0;

    while (true) {
      // نقيس زمن الحساب فقط: من بداية next() حتى إرجاع الخطوة، دون زمن الانتظار.
      const startedAt = performance.now();
      const step = generator.next();
      state.elapsed += performance.now() - startedAt;

      if (step.done) {
        finalResult = step.value;
        break;
      }
      if (state.runId !== runId) return;

      const { row, col } = step.value;
      cells[row][col].classList.add('visited');
      state.visitedCount++;
      state.hasVisualization = true;
      renderStats();

      const delay = getSpeedDelay();
      if (delay > 0) {
        await sleep(delay);
        if (state.runId !== runId) return;
      } else {
        // في السرعة الفورية نترك المتصفح يرسم كل 60 خطوة حتى لا يتجمد.
        batch++;
        if (batch >= 60) {
          batch = 0;
          await nextFrame();
          if (state.runId !== runId) return;
        }
      }
    }

    if (state.runId !== runId) return;

    state.isRunning = false;
    state.mode = 'done';
    state.hasVisualization = true;
    state.visitedCount = finalResult.visitedNodes;
    state.pathLength = finalResult.found ? Math.max(0, finalResult.path.length - 1) : null;
    state.lastResult = {
      found: finalResult.found,
      visitedNodes: finalResult.visitedNodes,
      pathLength: state.pathLength,
      timeMs: state.elapsed,
    };

    results[algorithm] = state.lastResult;
    els.grid.classList.remove('is-locked');

    if (finalResult.found) {
      applyPath(finalResult.path);
      setStatus('اكتمل البحث ووُجد المسار', 'success');
    } else {
      setStatus('لا يوجد مسار بين البداية والهدف', 'error');
    }

    renderStats();
    updateComparison();
    updateActionState();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
