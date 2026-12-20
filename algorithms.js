/*
 * خوارزميات البحث في المتاهة.
 * الشبكة: مصفوفة ثنائية الأبعاد، 0 = خلية فارغة و 1 = جدار.
 * كل خوارزمية دالة مولّدة (Generator) تُرجع خطوة لكل عقدة تُستكشف،
 * ثم تُرجع في النهاية: { found, path, visitedNodes }.
 */
(function (global) {
  'use strict';

  // الترتيب: أعلى، يمين، أسفل، يسار (حركة على 4 اتجاهات).
  const DIRECTIONS = [
    [-1, 0],
    [0, 1],
    [1, 0],
    [0, -1],
  ];

  // h(n): مسافة مانهاتن بين الخلية والهدف.
  function manhattan(a, b) {
    return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
  }

  // كومة صغرى (Min-Heap) لاختيار العقدة ذات أصغر قيمة f في A*.
  class MinHeap {
    constructor() {
      this.items = [];
    }

    get size() {
      return this.items.length;
    }

    // الأفضل: f الأصغر، وعند التساوي h الأصغر (أقرب للهدف).
    isBetter(a, b) {
      return a.f < b.f || (a.f === b.f && a.h < b.h);
    }

    push(node) {
      const items = this.items;
      items.push(node);
      let index = items.length - 1;

      while (index > 0) {
        const parent = (index - 1) >> 1;
        if (!this.isBetter(items[index], items[parent])) break;
        [items[index], items[parent]] = [items[parent], items[index]];
        index = parent;
      }
    }

    pop() {
      const items = this.items;
      const top = items[0];
      const last = items.pop();

      if (items.length > 0) {
        items[0] = last;
        let index = 0;

        while (true) {
          const left = index * 2 + 1;
          const right = left + 1;
          let smallest = index;

          if (left < items.length && this.isBetter(items[left], items[smallest])) {
            smallest = left;
          }
          if (right < items.length && this.isBetter(items[right], items[smallest])) {
            smallest = right;
          }
          if (smallest === index) break;

          [items[index], items[smallest]] = [items[smallest], items[index]];
          index = smallest;
        }
      }

      return top;
    }
  }

  function createTable(rows, cols, value) {
    return Array.from({ length: rows }, () => Array(cols).fill(value));
  }

  // إعادة بناء المسار من الهدف إلى البداية عبر خريطة الآباء، ثم عكسه.
  function rebuildPath(cameFrom, start, goal) {
    const path = [];
    let current = { row: goal.row, col: goal.col };

    while (current) {
      path.push(current);
      if (current.row === start.row && current.col === start.col) break;
      current = cameFrom[current.row][current.col];
    }

    return path.reverse();
  }

  function inBounds(row, col, rows, cols) {
    return row >= 0 && row < rows && col >= 0 && col < cols;
  }

  /*
   * A*: بحث موجّه يستخدم f(n) = g(n) + h(n).
   * g(n): التكلفة الفعلية من البداية إلى n.
   * h(n): تقدير مانهاتن من n إلى الهدف.
   * f(n): أولوية العقدة في قائمة الانتظار.
   */
  function* aStar(grid, start, goal) {
    const rows = grid.length;
    const cols = grid[0].length;

    const open = new MinHeap(); // العقد المرشحة للتوسّع
    const gScore = createTable(rows, cols, Infinity); // أفضل g معروفة لكل خلية
    const cameFrom = createTable(rows, cols, null); // الخلية التي وصلنا منها
    const closed = createTable(rows, cols, false); // العقد التي وسّعناها فعلاً

    gScore[start.row][start.col] = 0;
    const startH = manhattan(start, goal);
    open.push({
      row: start.row,
      col: start.col,
      g: 0,
      h: startH,
      f: startH, // f = g + h، و g للبداية = 0
    });

    let visitedNodes = 0;

    while (open.size > 0) {
      const current = open.pop();

      // قد توجد نسخة أقدم من العقدة نفسها بقيمة f أكبر؛ نتجاهلها.
      if (closed[current.row][current.col]) continue;
      closed[current.row][current.col] = true;
      visitedNodes++;

      // خطوة للأنيميشن: هذه العقدة أصبحت مستكشفة.
      yield { row: current.row, col: current.col };

      if (current.row === goal.row && current.col === goal.col) {
        return {
          found: true,
          path: rebuildPath(cameFrom, start, goal),
          visitedNodes,
        };
      }

      for (const [dr, dc] of DIRECTIONS) {
        const nextRow = current.row + dr;
        const nextCol = current.col + dc;

        if (!inBounds(nextRow, nextCol, rows, cols)) continue;
        if (grid[nextRow][nextCol] === 1 || closed[nextRow][nextCol]) continue;

        // تكلفة الوصول إلى الجار عبر العقدة الحالية (كل خطوة تكلفتها 1).
        const tentativeG = gScore[current.row][current.col] + 1;

        if (tentativeG < gScore[nextRow][nextCol]) {
          cameFrom[nextRow][nextCol] = { row: current.row, col: current.col };
          gScore[nextRow][nextCol] = tentativeG;

          const h = manhattan({ row: nextRow, col: nextCol }, goal);
          // f = g + h: نُدخل الجار بأولويته الجديدة.
          open.push({ row: nextRow, col: nextCol, g: tentativeG, h, f: tentativeG + h });
        }
      }
    }

    // انتهت قائمة الانتظار دون الوصول إلى الهدف.
    return { found: false, path: [], visitedNodes };
  }

  /*
   * BFS: بحث شامل غير موجّه.
   * يستكشف العقد بمستوى المسافة: الأقرب أولاً، دون تقدير h.
   * يستخدم طابوراً (Queue) بسيطاً، لذا يضمن أقصر مسار في شبكة متساوية التكلفة.
   */
  function* bfs(grid, start, goal) {
    const rows = grid.length;
    const cols = grid[0].length;

    const queue = [{ row: start.row, col: start.col }];
    let head = 0; // مؤشر أول عنصر في الطابور (بدل حذف العناصر من أوله)
    const discovered = createTable(rows, cols, false);
    const cameFrom = createTable(rows, cols, null);

    discovered[start.row][start.col] = true;
    let visitedNodes = 0;

    while (head < queue.length) {
      const current = queue[head++];
      visitedNodes++;

      // خطوة للأنيميشن.
      yield { row: current.row, col: current.col };

      if (current.row === goal.row && current.col === goal.col) {
        return {
          found: true,
          path: rebuildPath(cameFrom, start, goal),
          visitedNodes,
        };
      }

      for (const [dr, dc] of DIRECTIONS) {
        const nextRow = current.row + dr;
        const nextCol = current.col + dc;

        if (!inBounds(nextRow, nextCol, rows, cols)) continue;
        if (grid[nextRow][nextCol] === 1 || discovered[nextRow][nextCol]) continue;

        // نعلّم الخلية عند إدخالها الطابور حتى لا تتكرر.
        discovered[nextRow][nextCol] = true;
        cameFrom[nextRow][nextCol] = { row: current.row, col: current.col };
        queue.push({ row: nextRow, col: nextCol });
      }
    }

    return { found: false, path: [], visitedNodes };
  }

  const api = { aStar, bfs, manhattan };

  // للاختبار في Node، وللمتصفح عبر window.MazeAlgorithms.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.MazeAlgorithms = api;
})(typeof window !== 'undefined' ? window : globalThis);
