/* app-interact.js — Canvas etkileşimi: metin/sticker seçme, sürükleme, boyutlandırma
 * app-core.js'teki state, drawFrame'e bağımlıdır.
 */

const Interact = (() => {
  let selected = null;      // { type:'text'|'sticker', id }
  let drag = null;          // { type, id, startX, startY, origX, origY, mode }
  let handles = [];         // ekrandaki tutamaçlar (hit-test için)
  let editing = null;       // inline edit input

  const HANDLE = 10;        // tutamaç yarıçapı (px)

  function getCanvas() { return document.getElementById('canvas'); }

  // Metin/sticker'ın ekran üzerindeki kutusunu hesapla
  function getBox(item, type) {
    const canvas = getCanvas();
    const W = canvas.width, H = canvas.height;
    if (type === 'text') {
      const size = item.size || 56;
      const font = `${size}px ${item.font || 'system-ui,sans-serif'}`;
      const ctx = canvas.getContext('2d');
      ctx.font = font;
      const lines = (item.content || '').split('\n');
      let maxW = 0;
      for (const ln of lines) maxW = Math.max(maxW, ctx.measureText(ln).width);
      const lh = size * 1.2;
      const w = maxW + 16, h = lines.length * lh + 12;
      const cx = (item.x ?? 50) / 100 * W;
      const cy = (item.y ?? 50) / 100 * H;
      return { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy };
    } else {
      const size = item.size || 120;
      const cx = (item.x ?? 50) / 100 * W;
      const cy = (item.y ?? 50) / 100 * H;
      return { x: cx - size / 2, y: cy - size / 2, w: size, h: size, cx, cy };
    }
  }

  // Tıklama noktası hangi öğenin içinde?
  function hitTest(px, py) {
    const items = [];
    // Sticker'lar üstte, sonra metinler (çizim sırasına göre ters)
    if (typeof state !== 'undefined') {
      (state.stickers || []).forEach(s => items.push({ type: 'sticker', item: s }));
      (state.texts || []).forEach(t => items.push({ type: 'text', item: t }));
    }
    for (let i = items.length - 1; i >= 0; i--) {
      const { type, item } = items[i];
      // Zaman aralığında mı?
      if (typeof state !== 'undefined' && state.time !== undefined) {
        const t = state.time;
        if (t < (item.start || 0) || t > (item.end ?? 1e9)) continue;
      }
      const b = getBox(item, type);
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
        return { type, item, box: b };
      }
    }
    return null;
  }

  // Tutamaçlardan hangisine tıklandı?
  function hitHandle(px, py) {
    for (const h of handles) {
      if (Math.hypot(px - h.x, py - h.y) <= HANDLE + 4) return h;
    }
    return null;
  }

  function computeHandles(box) {
    return [
      { name: 'nw', x: box.x, y: box.y },
      { name: 'ne', x: box.x + box.w, y: box.y },
      { name: 'sw', x: box.x, y: box.y + box.h },
      { name: 'se', x: box.x + box.w, y: box.y + box.h },
    ];
  }

  // Seçim çerçevesini çiz (drawFrame'in sonunda çağrılır)
  function drawOverlay(ctx) {
    if (!selected) { handles = []; return; }
    const canvas = getCanvas();
    const item = selected.type === 'text'
      ? (state.texts || []).find(t => t.id === selected.id)
      : (state.stickers || []).find(s => s.id === selected.id);
    if (!item) { selected = null; handles = []; return; }
    const b = getBox(item, selected.type);
    handles = computeHandles(b);
    ctx.save();
    ctx.strokeStyle = '#4f8cff';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.setLineDash([]);
    for (const h of handles) {
      ctx.fillStyle = '#4f8cff';
      ctx.beginPath();
      ctx.arc(h.x, h.y, HANDLE, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Canvas koordinatına çevir (CSS ölçeğini hesaba kat)
  function toCanvasXY(e) {
    const canvas = getCanvas();
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
  }

  function onMouseDown(e) {
    const { x, y } = toCanvasXY(e);
    // 1) Tutamaç?
    const h = hitHandle(x, y);
    if (h && selected) {
      const item = selected.type === 'text'
        ? (state.texts || []).find(t => t.id === selected.id)
        : (state.stickers || []).find(s => s.id === selected.id);
      if (item) {
        drag = { mode: 'resize', type: selected.type, id: selected.id, handle: h.name, startX: x, startY: y, origSize: item.size || (selected.type === 'text' ? 56 : 120) };
        e.preventDefault();
        return;
      }
    }
    // 2) Öğe?
    const hit = hitTest(x, y);
    if (hit) {
      selected = { type: hit.type, id: hit.item.id };
      drag = { mode: 'move', type: hit.type, id: hit.item.id, startX: x, startY: y, origX: hit.item.x ?? 50, origY: hit.item.y ?? 50 };
      e.preventDefault();
      redraw();
      return;
    }
    // 3) Boşluk → seçimi kaldır
    selected = null; handles = [];
    redraw();
  }

  function onMouseMove(e) {
    if (!drag) return;
    const { x, y } = toCanvasXY(e);
    const canvas = getCanvas();
    const item = drag.type === 'text'
      ? (state.texts || []).find(t => t.id === drag.id)
      : (state.stickers || []).find(s => s.id === drag.id);
    if (!item) return;
    if (drag.mode === 'move') {
      const dx = (x - drag.startX) / canvas.width * 100;
      const dy = (y - drag.startY) / canvas.height * 100;
      item.x = Math.max(0, Math.min(100, drag.origX + dx));
      item.y = Math.max(0, Math.min(100, drag.origY + dy));
    } else if (drag.mode === 'resize') {
      const b = getBox(item, drag.type);
      const dist = Math.hypot(x - b.cx, y - b.cy);
      const origDist = Math.hypot(drag.startX - b.cx, drag.startY - b.cy) || 1;
      const scale = Math.max(0.2, dist / origDist);
      item.size = Math.max(12, Math.round(drag.origSize * scale));
    }
    redraw();
  }

  function onMouseUp() {
    if (drag) {
      drag = null;
      // Değişiklikleri panele yansıt
      if (typeof syncPanelFromSelection === 'function') syncPanelFromSelection();
    }
  }

  function onDblClick(e) {
    const { x, y } = toCanvasXY(e);
    const hit = hitTest(x, y);
    if (hit && hit.type === 'text') {
      inlineEdit(hit.item);
    }
  }

  // Canvas üzerinde hızlı metin düzenleme (overlay input)
  function inlineEdit(item) {
    const canvas = getCanvas();
    const rect = canvas.getBoundingClientRect();
    const b = getBox(item, 'text');
    const sx = rect.width / canvas.width;
    const sy = rect.height / canvas.height;
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.value = item.content || '';
    inp.style.position = 'fixed';
    inp.style.left = (rect.left + b.x * sx) + 'px';
    inp.style.top = (rect.top + b.y * sy) + 'px';
    inp.style.width = Math.max(120, b.w * sx) + 'px';
    inp.style.height = Math.max(32, b.h * sy) + 'px';
    inp.style.font = `${Math.max(14, (item.size || 56) * sy)}px ${item.font || 'system-ui,sans-serif'}`;
    inp.style.color = item.color || '#fff';
    inp.style.background = 'rgba(0,0,0,0.75)';
    inp.style.border = '2px solid #4f8cff';
    inp.style.borderRadius = '6px';
    inp.style.outline = 'none';
    inp.style.zIndex = '9999';
    inp.style.textAlign = 'center';
    inp.style.padding = '4px';
    document.body.appendChild(inp);
    inp.focus(); inp.select();
    const finish = (save) => {
      if (save) item.content = inp.value;
      inp.remove();
      editing = null;
      redraw();
      if (typeof renderTexts === 'function') renderTexts();
    };
    inp.addEventListener('blur', () => finish(true));
    inp.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
      if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
    });
    editing = inp;
  }

  function redraw() {
    if (typeof drawFrame === 'function') drawFrame();
    else if (typeof drawCurrentFrame === 'function') drawCurrentFrame();
    // drawFrame içinde overlay çağrılmıyorsa burada çiz
    if (typeof state !== 'undefined' && !window.__overlayHooked) {
      const canvas = getCanvas();
      const ctx = canvas.getContext('2d');
      drawOverlay(ctx);
    }
  }

  function init() {
    const canvas = getCanvas();
    if (!canvas) return;
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('dblclick', onDblClick);
    // Klavye: Delete seçili öğeyi siler
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        if (selected.type === 'text') {
          state.texts = (state.texts || []).filter(t => t.id !== selected.id);
          if (typeof renderTexts === 'function') renderTexts();
        } else {
          state.stickers = (state.stickers || []).filter(s => s.id !== selected.id);
          if (typeof renderStickers === 'function') renderStickers();
        }
        selected = null; handles = [];
        redraw();
        e.preventDefault();
      }
    });
    // drawFrame'i sarmala: çizimden sonra overlay çiz
    hookDrawFrame();
  }

  // drawFrame çağrıldığında overlay'i de çiz
  function hookDrawFrame() {
    const orig = window.drawFrame;
    if (typeof orig !== 'function' || window.__overlayHooked) return;
    window.__overlayHooked = true;
    window.drawFrame = function(...args) {
      const r = orig.apply(this, args);
      const canvas = getCanvas();
      if (canvas) drawOverlay(canvas.getContext('2d'));
      return r;
    };
  }

  return { init, drawOverlay, getSelected: () => selected, clearSelection: () => { selected = null; handles = []; redraw(); }, redraw, getBox };
})();

window.Interact = Interact;
