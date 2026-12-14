/* Optional review tools. State belongs to this rendering only, never to a person. */
(function (root) {
  'use strict';

  const designFile = 'assets/diseno-epss-2027.pdf';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => (
    {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]
  ));
  const lines = value => (Array.isArray(value) ? value : [value])
    .filter(v => typeof v === 'string' && v.trim()).map(v => v.trim());
  const compact = values => lines(values).map(x => x.replace(/\s+/g, ' ')).join(' ');
  const bullet = values => lines(values).map(value => '<p>' + escape(value) + '</p>').join('');

  function link(file, page, title, label) {
    if (!/^assets\/(?:[\w-]+\/)*[\w-]+\.pdf$/.test(file)) return '';
    return '<a class="ft-link" href="' + escape(file) + '#page=' + (Number.isInteger(page) && page > 0 ? page : 1) +
      '" data-document-title="' + escape(title) + '" target="_blank" rel="noopener">' + escape(label) + '</a>';
  }

  function source(item, label, page) {
    const name = item.sourceFile === designFile ? 'Diseño EPSS 2027' : [item.code, item.title].filter(Boolean).join(' · ');
    return link(item.sourceFile, page || item.sourcePage || 1, name, label);
  }

  function panel(kind, name, content, suffix = '') {
    return '<details class="ft-panel ft-' + kind + '"><summary><span>' + escape(name) + '</span>' +
      suffix + '</summary><div class="ft-content">' + content + '</div></details>';
  }

  function codeDirectory(item, selectedCode) {
    const codes = item.officialCodes || [];
    if (codes.length < 2) return '';
    const choices = codes.map(code => {
      const label = item.officialCodeLabels?.[code];
      const match = selectedCode === code;
      return '<li' + (match ? ' class="ft-matched"' : '') + '><b>' + escape(code) + '</b>' +
        (match ? ' <span class="ft-muted">Código consultado</span>' : '') +
        (label ? '<p>' + escape(label) + '</p>' : '') + '</li>';
    }).join('');
    const design = item.designPage && item.sourceFile !== designFile
      ? link(designFile, item.designPage, 'Diseño EPSS 2027', 'Diseño 2027, pág. ' + item.designPage) : '';
    return panel('codes', 'Códigos de esta ficha (' + codes.length + ')',
      '<ul class="ft-code-list">' + choices + '</ul><div class="ft-actions">' + source(item, 'Ver ficha original') + design + '</div>');
  }

  // Only use explicitly labelled exclusions. Restrict to a single definition,
  // join continuations across page breaks and avoid interpreting other fields.
  function exclusionExcerpt(item) {
    const blocks = (item.fullReadingPages || []).flatMap(page =>
      page.blocks.map(b => ({...b, page:page.number}))).filter(b => b.kind !== 'identity');
    const all = [];
    for (let i = 0; i < blocks.length; i++) {
      if (!/^Definici[oó]n conceptual$/i.test(blocks[i].label)) continue;
      let text = blocks[i].text || '';
      let page = blocks[i].page;
      const marker = /\b(?:Excluye|Criterios de exclusión)\s*:\s*/i;
      for (let j = i + 1; j < blocks.length && ['prose','table'].includes(blocks[j].kind); j++) {
        if (blocks[j].kind === 'table') {
          if (marker.test(text)) return null;
          continue;
        }
        if (!marker.test(text) && marker.test(blocks[j].text)) page = blocks[j].page;
        text += '\n' + blocks[j].text;
      }
      const heading = marker.exec(text);
      if (!heading) continue;
      const body = text.slice(heading.index + heading[0].length).split(/\nDefinición operativa\b/i)[0].trim();
      if (body) all.push({page, text:body});
    }
    // Multiple services can repeat the same wording on separate pages. Where
    // their criteria vary, direct the reader to the individual service pages.
    if (new Set(all.map(row => compact(row.text))).size !== 1) return null;
    return all[0];
  }

  function exclusionRows(value) {
    const text = value.replace(/CIE-101\s*\./, 'CIE-10 (nota 1, pág. 2).')
      .replace(/(\d{2}-\d{2}-)\n(?=\d)/g, '$1');
    const rows = text.split(/\s*•\s*|(?:^|\n)\s*-\s+/).map(compact).filter(Boolean);
    if (rows.length > 1 && /siguientes criterios\.?$/i.test(rows[0])) {
      return [text.replace(/\n(?!•)/g,' ')];
    }
    return rows;
  }

  function review(item, all) {
    const excluded = exclusionExcerpt(item);
    const reference = item.relatedEvaluationCodes?.length === 1 &&
      /exclusión y excepción que le aplican al indicador de evaluación/i.test(compact(item.fullText))
      ? all.find(x => x.code === item.relatedEvaluationCodes[0] && x.kind === 'evaluation') : null;
    const groups = [];
    function group(label, values) {
      const rows = [...new Set(lines(values))];
      if (rows.length) groups.push({label, rows});
    }
    if (item.id === 'comp-07-inercia-terapeutica' || item.id === '11-02-4.0') {
      // These two sources contain unnumbered, adjacent lines or an ambiguous
      // code range. Use the reviewed wording, with the original PDF in reach.
      group('Exclusiones de la ficha', lines(item.pitfalls).filter(x => /^Excluir\b/i.test(x)));
    } else if (excluded) {
      const [criteria, exceptions] = excluded.text.split(/Criterios de excepción:\s*/i);
      const none = /^(?:[•-]\s*)?(No aplica|NA)\.?$/i.exec(criteria.trim());
      if (none) group('Aplicación del indicador', ['Revisar el apartado «Excluye». La ficha indica «' + none[1] + '».']);
      else group('Exclusiones de la ficha', exclusionRows(criteria));
      if (exceptions) group('Criterios de excepción', exclusionRows(exceptions));
    }
    if (!groups.length && reference) {
      group('Aplicación del indicador', ['Revisar las exclusiones y excepciones de la ficha ' + reference.code + ' a la que remite este indicador.']);
    }
    if (!groups.length) {
      group('Aplicación del indicador', ['Revisar en el documento original si hay exclusiones o excepciones para este caso.']);
    }
    group('Población o ámbito', item.population);
    group('Qué se revisa', item.requiredActions);
    group('Plazo de evaluación', item.timing);
    group('Registro y fuente de datos', item.recording);
    const controls = groups.map(g =>
      '<fieldset><legend>' + escape(g.label) + '</legend>' +
      g.rows.map(text => '<label class="ft-check"><input type="checkbox" autocomplete="off"><span>' +
        escape(text) + '</span></label>').join('') + '</fieldset>').join('');
    const page = excluded?.page || item.sourcePage || 1;
    const pdf = source(item, 'Comprobar en el PDF, pág. ' + page, page) +
      (reference ? source(reference, 'Ver criterios de ' + reference.code, 1) : '') +
      (item.id === '05-01-1.0' ? source(item, 'Códigos de la nota 1, pág. 2', 2) : '');
    return panel('review', 'Antes de cerrar el registro',
      '<p class="ft-muted">Marque lo que revisó, aunque no aplique al caso. Esta lista opcional se borra al cerrar la ficha. Las marcas no certifican el cumplimiento del indicador.</p>' +
      '<div class="ft-actions">' + pdf + '<button type="button" data-ft-restart>Reiniciar revisión</button></div>' +
      controls + '<p class="ft-end-progress"></p><div class="ft-actions">' + pdf + '<button type="button" data-ft-restart>Reiniciar revisión</button></div>',
      '<span class="ft-count" role="status" aria-live="polite"></span>');
  }

  function connectReview(el) {
    if (!el) return;
    const inputs = Array.from(el.querySelectorAll('input'));
    const count = el.querySelector('.ft-count');
    function update() {
      const checked = inputs.filter(x => x.checked).length;
      count.textContent = checked + ' de ' + inputs.length;
      el.querySelector('.ft-end-progress').textContent = 'Puntos revisados · ' + count.textContent;
      el.querySelectorAll('[data-ft-restart]').forEach(button => { button.disabled = !checked; });
    }
    function reset() {
      inputs.forEach(x => { x.checked = false; });
      update();
    }
    el.addEventListener('change', update);
    el.querySelectorAll('[data-ft-restart]').forEach(button =>
      button.addEventListener('click', () => {
        reset();
        el.querySelector('summary').focus({preventScroll:true});
        el.scrollIntoView({block:'start'});
      }));
    reset();
  }

  const fields = [
    ['Meta y línea base', 'target'], ['Población o ámbito', 'population'],
    ['Cómo se cuenta', 'calculation'], ['Acciones', 'requiredActions'],
    ['Registro', 'recording'], ['Plazo', 'timing'], ['Advertencias', 'pitfalls']
  ];
  function compareFields(previous, current) {
    const value = (x, name) => name === 'calculation' ? x.calculation || x.formula : x[name];
    const cell = (label, v) => '<div><span class="ft-period">' + label + '</span>' +
      (bullet(v) || '<p class="ft-muted">Ver ficha completa.</p>') + '</div>';
    return fields.map(([title, key]) => {
      const past = value(previous, key), present = value(current, key);
      if (compact(past) === compact(present)) return '';
      return '<section class="ft-diff"><h4>' + title + '</h4><div class="ft-pair">' +
        cell('MR 2026', past) + cell('Diseño 2027', present) + '</div></section>';
    }).join('');
  }

  function versions(item, all, archived, mrSet) {
    if (!mrSet?.items?.length || item.kind !== 'evaluation') return '';
    const current = item.historical ? all.find(x => x.id === item.replacedBy) : item;
    if (!current) return '';
    const older = archived.filter(x => x.replacedBy === current.id && (!item.historical || x.id === item.id)
      && mrSet.items.some(y => y.catalogCode === x.code));
    if (!older.length) return '';
    const option = older.length === 1
      ? ''
      : '<label class="ft-versions-label">Ficha de MR del I y II trimestre de 2026<select data-ft-older>' +
        older.map((x, n) => '<option value="' + n + '">' + escape(x.title.replace(/^Educación en salud oral:\s*/,'')) + '</option>').join('') +
        '</select></label>';
    return panel('versions', 'Comparar MR 2026 y diseño 2027',
      '<p class="ft-muted">Se muestran los campos que difieren entre los resúmenes. Una diferencia de redacción no implica un cambio de norma. La referencia de MR corresponde al I y II trimestre de 2026.</p>' +
      option + older.map((old,n) => '<div class="ft-match"' + (n ? ' hidden' : '') + '>' +
        '<p><strong>MR 2026 · ' + escape(old.code) + '</strong><br>' + escape(old.title) + '</p>' +
        '<p><strong>Diseño 2027 · ' + escape(current.code) + '</strong><br>' + escape(current.title) + '</p>' +
        bullet(current.changes) + (current.effectiveFrom ? '<p><strong>Aplicación documentada</strong><br>' + escape(current.effectiveFrom) + '</p>' : '') +
        '<div class="ft-actions">' +
        source(old, 'PDF de ' + old.code) + source(current, 'PDF de ' + current.code) + '</div>' +
        compareFields(old, current) + '</div>').join(''));
  }

  // Endpoints and records match “Variables involucradas en la medición” on
  // page 1 of each of these three individual fichas, not the treatment guide.
  const timeRows = [
    ['10-01-1.1','Puerta-aguja','≤ 30 min','Primera atención en el centro del procedimiento.',
      'Inicio de la terapia trombolítica intravenosa.', 'EDUS. Enfermería registra la hora de inicio de la terapia.'],
    ['10-02-1.0','Puerta-balón','≤ 90 min','Primera atención en el centro del procedimiento.',
      'Activación del dispositivo.', 'EDUS para la atención. EDUS, Elektra u otra fuente para la activación.'],
    ['10-03-1.0','Primera puerta-balón con traslado','≤ 120 min','Primera atención en el centro que trasladó a la persona.',
      'Activación del dispositivo en el centro del procedimiento.', 'EDUS para la atención en ambos centros. EDUS, Elektra u otra fuente para la activación.']
  ];
  function transferTimes(item, all) {
    const rows = [
      ['comp-10-traslado-primera-puerta-puerta-60', 'Primera puerta-puerta',
        'Desde la primera atención en el centro de origen hasta la primera atención en el centro del procedimiento. Ambas horas se registran en EDUS.'],
      ['comp-10-traslado-puerta-balon-60', 'Puerta-balón en casos trasladados',
        'Desde la primera atención en el centro del procedimiento hasta la activación del dispositivo. La ficha admite EDUS, Elektra u otra fuente para la activación.']
    ];
    const cases = rows.map(([id]) => all.find(x => x.id === id));
    if (cases.some(x => !x)) return '';
    return '<section class="ft-transfer"><h4>Tramos del traslado</h4>' +
      '<p>Cada indicador complementario mide un tramo de hasta 60 minutos. La ficha 10-03-1.0 evalúa el tiempo total de hasta 120 minutos.</p>' +
      rows.map(([id, title, description], i) =>
        '<div class="ft-leg' + (item.id === id ? ' ft-selected' : '') + '"><strong>' + title +
        '</strong> <span class="ft-limit">≤ 60 min</span><p>' + description + '</p><div class="ft-actions">' +
        source(cases[i], 'PDF de ' + title.toLowerCase() + ', pág. 1', 1) +
        (item.id === id ? '<strong class="ft-muted">Ficha abierta</strong>' :
          '<button type="button" data-open="' + id + '">Ver ficha de ' + title.toLowerCase() + '</button>') +
        '</div></div>').join('') + '</section>';
  }
  function timing(item, all) {
    if (item.categoryId !== '10') return '';
    const records = timeRows.map(([id]) => all.find(x => x.id === id));
    if (records.some(x => !x)) return '';
    const cards = timeRows.map(([id, what, limit, start, end, register], i) =>
      '<section class="ft-time' + (item.id === id ? ' ft-selected' : '') + '"><h4>' + what +
      ' <span class="ft-limit">' + limit + '</span></h4><dl>' +
      '<dt>Inicio</dt><dd>' + start + '</dd><dt>Final</dt><dd>' + end + '</dd><dt>Registro</dt><dd>' + register +
      '</dd></dl><div class="ft-actions">' + source(records[i], 'PDF ' + id + ', pág. 1', 1) +
      (item.id === id ? '<strong class="ft-muted">Ficha abierta</strong>' : '<button type="button" data-open="' + id + '">Ver ficha ' + id + '</button>') +
      '</div></section>').join('');
    return panel('times', 'Comparar tiempos de IAMCEST',
      '<p>Compare la hora y el minuto de cada evento. En un traslado, la primera puerta corresponde al centro de origen.</p>' +
      '<p class="ft-muted">Estos tiempos son criterios de evaluación. Compruebe en cada ficha la población, las exclusiones y las excepciones.</p>' +
      cards + transferTimes(item, all));
  }

  function mount({item, all, archived, mrSet, selectedCode}) {
    const surface = document.getElementById('detail-body');
    const anchor = surface?.querySelector('.detail-actions');
    if (!anchor) return;
    surface.querySelectorAll('.ft-tools').forEach(el => el.remove());
    const content = codeDirectory(item, selectedCode) + versions(item, all, archived, mrSet) +
      timing(item, all) + (item.historical ? '' : review(item, all));
    if (!content) return;
    anchor.insertAdjacentHTML('afterend', '<div class="ft-tools">' + content + '</div>');
    const tools = surface.querySelector('.ft-tools');
    connectReview(tools.querySelector('.ft-review'));
    tools.querySelector('[data-ft-older]')?.addEventListener('change', event =>
      tools.querySelectorAll('.ft-match').forEach((panel, i) => { panel.hidden = i !== Number(event.target.value); }));
  }

  // Se conserva el punto de lectura durante la sesión abierta. No se guarda
  // la búsqueda ni se mantienen marcas de revisión entre aperturas.
  const positions = new Map();
  let leaveReader = null;
  function leave() {
    if (leaveReader) leaveReader();
    leaveReader = null;
  }
  function startReader(key) {
    const body = document.getElementById('detail-body');
    const host = body.closest('.detail-panel');
    const header = host.querySelector('.detail-header');
    const toggle = body.querySelector('.reading-switch');
    const top = document.createElement('button');
    top.type = 'button';
    top.className = 'ft-top';
    top.title = 'Volver al inicio de la ficha';
    top.setAttribute('aria-label', top.title);
    top.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11l7-7 7 7M12 4v16"/></svg>';
    const close = header.querySelector('#close-detail');
    close.before(top);
    const progress = document.createElement('div');
    progress.className = 'ft-progress';
    progress.setAttribute('aria-hidden', 'true');
    header.append(progress);

    function update() {
      const max = host.scrollHeight - host.clientHeight;
      const ratio = max ? Math.min(1, Math.max(0, host.scrollTop / max)) : 0;
      progress.style.transform = 'scaleX(' + ratio + ')';
      top.hidden = host.scrollTop < Math.max(150, host.clientHeight * .65);
    }
    function measure() {
      host.style.setProperty('--ft-header-height', header.offsetHeight + 'px');
      host.style.setProperty('--ft-switch-height', toggle.offsetHeight + 'px');
      update();
    }
    host.addEventListener('scroll', update, {passive:true});
    const observer = root.ResizeObserver && new ResizeObserver(measure);
    if (observer) [header, toggle, body, host].forEach(el => observer.observe(el));
    top.addEventListener('click', () => {
      host.scrollTop = 0;
      close.focus({preventScroll:true});
    });
    const resume = document.createElement('button');
    const bookmark = positions.get(key);
    if (bookmark) {
      resume.className = 'ft-resume text-link';
      resume.type = 'button';
      resume.textContent = 'Retomar lectura · ' + (bookmark.full ? 'Ficha completa' : 'Resumen');
      body.querySelector('#detail-title').after(resume);
      resume.addEventListener('click', () => {
        resume.remove();
        const mode = toggle.querySelector('[data-detail-mode="' + (bookmark.full ? 'full' : 'resumen') + '"]');
        if (mode.getAttribute('aria-pressed') !== 'true') mode.click();
        // Los paneles de información se reabren en su posición inicial. Las
        // casillas se crean vacías en cada apertura de la ficha.
        body.querySelectorAll('details').forEach((el, n) => { el.open = bookmark.expanded.includes(n); });
        mode.focus({preventScroll:true});
        host.scrollTop = host.clientWidth === bookmark.width && host.scrollHeight === bookmark.height
          ? bookmark.y : bookmark.ratio * (host.scrollHeight - host.clientHeight);
        update();
      });
    }
    measure();
    leaveReader = () => {
      if (host.scrollTop > host.clientHeight * .65) {
        const y = host.scrollTop - resume.offsetHeight;
        const height = host.scrollHeight - resume.offsetHeight;
        const expanded = Array.from(body.querySelectorAll('details'), (el,n) => el.open ? n : -1).filter(n => n >= 0);
        positions.set(key, {y, height, width:host.clientWidth, ratio:y / Math.max(1, height - host.clientHeight),
          full:!body.querySelector('#detail-full').classList.contains('hidden'), expanded});
      } else if (!resume.isConnected) positions.delete(key);
      observer?.disconnect();
      host.removeEventListener('scroll', update);
      top.remove();
      progress.remove();
    };
  }

  root.FichaTools = {mount, startReader, leave};
})(window);
