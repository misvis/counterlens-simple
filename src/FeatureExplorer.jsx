import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { flushSync } from 'react-dom';
import { ADMISSION_DOMAINS, confusionCell, getDecision } from '../shared/admissionModel.js';
import { DEFAULT_INCOME_BINNING, EXPLORER_FEATURES, getExplorerOptions, getDefaultExplorerLayout, normalizeExplorerLayout, buildExplorerGroups, buildExplorerProfilePair, recordMatchesExplorerContext } from '../shared/featureExplorer.js';
import { ExplorerPointLens } from './ExplorerPointLens.jsx';
import { ExplorerDropdown } from './ExplorerDropdown.jsx';
import EnglishSizedLabel from './EnglishSizedLabel.jsx';
import ZipIncomeInfo from './ZipIncomeInfo.jsx';
import { cutoffMatchesContext, getExplorerCutoff } from './explorerCutoff.js';
import useExplorerDrag from './useExplorerDrag.js';
import { explorerLayoutKey, flashExplorerReset, withExplorerViewTransition } from './explorerMotion.js';
import './feature-explorer-matrix.css';

const ROW_LABEL_MAX_WIDTH = 102;
const MATRIX_COLUMN_GAP = 6;
const POLICY_HIGHLIGHT_MS = 2000;
const PLOT_MARGIN = { left: 43, right: 16, top: 22, bottom: 42 };
const hasCoordinates = student => Number.isFinite(student?.gpa) && Number.isFinite(student?.sat);

const COPY = {
  en: { columns: 'Columns', rows: 'Rows', sections: 'Sections', add: 'Add sections', none: 'None', all: 'All', clear: 'Clear', search: 'Search values', values: 'values', bins: 'Income bins', maryland2014: 'Maryland ZIP-area quartiles (2014)', mergeMiddle: 'The middle two quartiles are combined.', quantile: 'Cohort quantiles', custom: 'Custom', count: 'Bins', cutPoints: 'Cut points ($)', apply: 'Apply', invalid: 'Enter increasing, positive amounts separated by commas.', student: 'Student', choose: 'Choose a student', profile: 'Background', empty: 'No students', missingCoordinates: 'Missing coordinates', noValues: 'Select at least one value.', original: 'Original', hypothetical: 'Hypothetical', admitted: 'Admitted', rejected: 'Not admitted', currentCutoff: 'Threshold line', plots: 'plots', missing: 'Unknown', allStudents: 'All students', closest: 'Closest to threshold' },
  zh: { columns: '列', rows: '行', sections: '分区', add: '添加分区', none: '无', all: '全部', clear: '清空', search: '搜索类别', values: '类', bins: '收入分箱', maryland2014: '马里兰州邮区四分位（2014）', mergeMiddle: '中间两档已合并。', quantile: '样本分位数', custom: '自定义', count: '区间数', cutPoints: '分界值（美元）', apply: '应用', invalid: '请输入递增的正数金额，用逗号分隔。', student: '学生', choose: '选择学生', profile: '背景', empty: '无学生', missingCoordinates: '缺少坐标数据', noValues: '请至少选择一个类别。', original: '原始', hypothetical: '假设', admitted: '录取', rejected: '未录取', currentCutoff: '阈值线', plots: '张图', missing: '未知', allStudents: '全部学生', closest: '最接近阈值' },
  es: { columns: 'Columnas', rows: 'Filas', sections: 'Secciones', add: 'Añadir secciones', none: 'Ninguno', all: 'Todos', clear: 'Vaciar', search: 'Buscar categorías', values: 'valores', bins: 'Intervalos de ingresos', maryland2014: 'Cuartiles por zona ZIP de Maryland (2014)', mergeMiddle: 'Se combinan los dos cuartiles centrales.', quantile: 'Cuantiles de la cohorte', custom: 'Personalizados', count: 'Intervalos', cutPoints: 'Límites ($)', apply: 'Aplicar', invalid: 'Introduce importes positivos en orden creciente, separados por comas.', student: 'Estudiante', choose: 'Elige un estudiante', profile: 'Contexto', empty: 'Sin estudiantes', missingCoordinates: 'Sin coordenadas', noValues: 'Selecciona al menos un valor.', original: 'Original', hypothetical: 'Hipotético', admitted: 'Admitido', rejected: 'No admitido', currentCutoff: 'Línea del umbral', plots: 'gráficos', missing: 'Desconocido', allStudents: 'Todos los estudiantes', closest: 'Más cerca del umbral' },
};
const PAIR_COPY = {
  en: { original: 'Show original', draft: 'Show hypothetical', hidden: 'Other group is filtered out' },
  zh: { original: '定位原始点', draft: '定位假设点', hidden: '另一分组已被筛选隐藏' },
  es: { original: 'Ver original', draft: 'Ver hipotético', hidden: 'El otro grupo está oculto por el filtro' },
};
const RESET_COPY = {
  en: { label: 'Reset', accessible: 'Reset visualizer' },
  zh: { label: '重置', accessible: '重置可视化视图' },
  es: { label: 'Reiniciar', accessible: 'Restablecer visualizador' },
};
const SHARED_CUTOFF_COPY = {
  en: 'Shared threshold line (GPA and SAT only)',
  zh: '共用阈值线（仅考虑 GPA 和 SAT）',
  es: 'Línea del umbral común (solo GPA y SAT)',
};
const DRAG_COPY = {
  en: { cutoff: 'Drag to adjust the admission threshold. Arrow keys also adjust it; Escape cancels a drag.', student: 'Drag to edit GPA and SAT. Escape cancels a drag.' },
  zh: { cutoff: '拖动以调整录取阈值，也可用方向键调整；Esc 取消拖动。', student: '拖动以修改 GPA 和 SAT；Esc 取消拖动。' },
  es: { cutoff: 'Arrastra para ajustar el umbral. También puedes usar las flechas; Escape cancela el arrastre.', student: 'Arrastra para editar GPA y SAT. Escape cancela el arrastre.' },
};
const label = (value, lang) => typeof value === 'string' ? value : value?.[lang] || value?.en || '';
const featureFor = key => EXPLORER_FEATURES.find(feature => feature.key === key);
const featureLabel = (key, lang) => label(featureFor(key)?.label, lang);
const COMPACT_SPANISH_FEATURES = { mathStatus: 'Matemáticas', zipIncome: 'Ingresos ZIP' };
const compactFeatureLabel = (feature, lang) =>
  (lang === 'es' && COMPACT_SPANISH_FEATURES[feature.key]) || label(feature.label, lang);
const formatValue = (value, key) => key === 'gpa' ? Number(value.toFixed(2)).toString() : String(Math.round(value));
const ticks = domain => Array.from({ length: 4 }, (_, index) => domain[0] + (domain[1] - domain[0]) * index / 3);
const contextLabel = (context, lang) => EXPLORER_FEATURES.flatMap(feature => {
  const entry = context.find(item => item.key === feature.key);
  return entry ? [`${featureLabel(feature.key, lang)}: ${label(entry.option.label, lang)}`] : [];
}).join(' · ');
const PROFILE_FIELDS = ['gpa', 'sat', ...EXPLORER_FEATURES.map(feature => feature.key)];
const profilesDiffer = (original, edited) => Boolean(original && edited && PROFILE_FIELDS.some(key => !Object.is(original[key], edited[key])));
const profileValueLabel = (student, key, options, lang, t) => {
  const value = student?.[key];
  if (key === 'zipIncome' && typeof value === 'number' && Number.isFinite(value)) return `$${value.toLocaleString()}`;
  const missing = value === null || value === undefined || (typeof value === 'string' && !value.trim())
    || (typeof value === 'number' && !Number.isFinite(value)) || !['string', 'number', 'boolean'].includes(typeof value);
  const matched = options.find(option => option.missing ? missing
    : Object.hasOwn(option, 'rawValue') ? Object.is(option.rawValue, value) : option.value === value);
  return label(matched?.label, lang) || t.missing;
};

function ValuePicker({ feature, options, selected, onChange, binning, onBinningChange, lang, t }) {
  const [search, setSearch] = useState('');
  const [customInput, setCustomInput] = useState(() => binning.thresholds.join(', '));
  const [invalid, setInvalid] = useState(false);
  const chosen = selected ?? options.map(option => option.value);
  const all = options.length > 0 && options.every(option => chosen.includes(option.value));
  const filtered = options.filter(option => label(option.label, lang).toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  const applyCuts = () => {
    const pieces = customInput.split(/[,，]/).map(piece => piece.trim());
    const thresholds = pieces.map(Number);
    if (!pieces.length || pieces.some(piece => !piece) || thresholds.some((value, index) => !Number.isFinite(value) || value <= 0 || (index && value <= thresholds[index - 1]))) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setCustomInput(thresholds.join(', '));
    onBinningChange({ ...binning, method: 'custom', thresholds });
  };
  const summary = copy => all ? copy.all : `${chosen.length} ${copy.values}`;
  const picker = <ExplorerDropdown featureKey={feature.key} accessibleLabel={`${label(feature.label, lang)} ${summary(t)}`}
    label={<EnglishSizedLabel english={<>{feature.label.en}<span className="fex-picker-selection">{summary(COPY.en)}</span></>}>
      {compactFeatureLabel(feature, lang)}<wbr /><span className="fex-picker-selection">{summary(t)}</span>
    </EnglishSizedLabel>}>
      {feature.key === 'zipIncome' && <div className="fex-binning">
        <label>{t.bins}<select aria-label={t.bins} value={binning.method} onChange={event => {
          setInvalid(false);
          const method = event.target.value;
          if (method === 'custom') setCustomInput(binning.thresholds.join(', '));
          const count = method === 'maryland2014' && binning.count > 4 ? 4 : binning.count;
          onBinningChange({ ...binning, method, count });
        }}>
          <option value="maryland2014">{t.maryland2014}</option><option value="quantile">{t.quantile}</option><option value="custom">{t.custom}</option>
        </select></label>
        {binning.method !== 'custom' ? <label>{t.count}<select aria-label={t.count} value={binning.count} onChange={event => onBinningChange({ ...binning, count: Number(event.target.value) })}>
          {(binning.method === 'maryland2014' ? [4, 3] : [3, 4, 5, 6]).map(count => <option key={count} value={count}>{count}</option>)}
        </select></label> : <div className="fex-custom-bins">
          <label>{t.cutPoints}<input aria-label={t.cutPoints} value={customInput} onChange={event => { setCustomInput(event.target.value); setInvalid(false); }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); applyCuts(); } }} /></label>
          <button type="button" onClick={applyCuts}><EnglishSizedLabel english={COPY.en.apply}>{t.apply}</EnglishSizedLabel></button>
        </div>}
        {binning.method === 'maryland2014' && binning.count === 3 && <small className="fex-bin-note">{t.mergeMiddle}</small>}
        {invalid && <span className="fex-error" role="alert">{t.invalid}</span>}
      </div>}
      {options.length > 4 && <input type="search" className="fex-value-search" aria-label={`${t.search}: ${label(feature.label, lang)}`} placeholder={t.search} value={search} onChange={event => setSearch(event.target.value)} />}
      <div className="fex-value-actions">
        <button type="button" onClick={() => onChange(undefined)}><EnglishSizedLabel english={COPY.en.all}>{lang === 'es' ? 'Todo' : t.all}</EnglishSizedLabel></button>
        <button type="button" onClick={() => onChange([])}><EnglishSizedLabel english={COPY.en.clear}>{t.clear}</EnglishSizedLabel></button>
      </div>
      <div className="fex-value-options">{filtered.map(option => <label key={option.value}>
        <input type="checkbox" checked={chosen.includes(option.value)} onChange={event => onChange(event.target.checked ? [...chosen, option.value] : chosen.filter(value => value !== option.value))} />
        <span>{label(option.label, lang)}</span>
      </label>)}</div>
  </ExplorerDropdown>;
  return feature.key === 'zipIncome'
    ? <div className="fex-income-picker-with-help">{picker}<ZipIncomeInfo lang={lang} binning={binning} /></div>
    : picker;
}

function OutcomeMark({ admitted, cx, cy, color, size = 4 }) {
  return admitted ? <circle cx={cx} cy={cy} r={size} fill={color} /> : <path d={`M${cx},${cy - size - 1} L${cx + size + 1},${cy} L${cx},${cy + size + 1} L${cx - size - 1},${cy} Z`} fill={color} />;
}

function revealExplorerTarget(target) {
  if (!target) return;
  const plot = target.closest('[data-explorer-panel]');
  const scrollport = plot.closest('.fex-matrix-viewport');
  const bounds = plot.getBoundingClientRect();
  const view = scrollport.getBoundingClientRect();
  const rowLabel = plot.parentElement.querySelector('.fex-row-label');
  const gutter = rowLabel ? rowLabel.offsetWidth + MATRIX_COLUMN_GAP : 0;
  const left = view.left + scrollport.clientLeft + gutter;
  const right = view.left + scrollport.clientLeft + scrollport.clientWidth;
  const top = view.top + scrollport.clientTop;
  const bottom = top + scrollport.clientHeight;
  // Show the plot when it fits. In a smaller viewport keep the student mark
  // (or the cross-panel navigation button) clear of the sticky row label.
  const mark = target.getBoundingClientRect();
  const horizontal = bounds.width <= right - left ? bounds : mark;
  const vertical = bounds.height <= bottom - top ? bounds : mark;
  const dx = horizontal.left < left ? horizontal.left - left : Math.max(0, horizontal.right - right);
  const dy = vertical.top < top ? vertical.top - top : Math.max(0, vertical.bottom - bottom);
  scrollport.scrollBy({ left: dx, top: dy, behavior: 'instant' });
  // On narrow screens the page itself scrolls vertically.
  const pageTarget = bounds.height <= window.innerHeight ? plot : target;
  const visible = pageTarget.getBoundingClientRect();
  if (visible.top < 0 || visible.bottom > window.innerHeight) {
    const alignedLeft = scrollport.scrollLeft;
    pageTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    scrollport.scrollLeft = alignedLeft;
  }
}

function ExplorerPlot({ panel, width: requestedWidth, fillHeight, domains, policy, colors, selectedStudent, draftStudent, onSelect, onEdit, onThresholdChange, onRestoreSelection, contextKey, isLight, edgeIds, isMining, lang, t, descriptions, currentCutoff, pairRole, peerPanel, registerPair, navigatePair, highlightedGroup, changedDecisions, decisionVersion }) {
  const plotElement = useRef(null);
  const svgElement = useRef(null);
  const [plotSize, setPlotSize] = useState({ width: 0, height: 340 });
  useEffect(() => {
    if (!fillHeight || !plotElement.current) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.floor(entry.contentRect.width), height = Math.floor(entry.contentRect.height);
      if (width <= 0 || height <= 0) return;
      setPlotSize(current => current.width === width && current.height === height ? current : { width, height });
    });
    observer.observe(plotElement.current);
    return () => observer.disconnect();
  }, [fillHeight]);
  const width = fillHeight && plotSize.width ? plotSize.width : requestedWidth;
  const height = fillHeight ? plotSize.height : 220;
  const margin = PLOT_MARGIN;
  const dragCopy = DRAG_COPY[lang] || DRAG_COPY.en;
  const x = useCallback(value => PLOT_MARGIN.left + (value - domains.gpa[0]) / (domains.gpa[1] - domains.gpa[0])
    * (width - PLOT_MARGIN.left - PLOT_MARGIN.right), [domains.gpa, width]);
  const y = useCallback(value => height - PLOT_MARGIN.bottom - (value - domains.sat[0]) / (domains.sat[1] - domains.sat[0])
    * (height - PLOT_MARGIN.top - PLOT_MARGIN.bottom), [domains.sat, height]);
  const originalHere = selectedStudent && panel.members.some(student => student.id === selectedStudent.id);
  const draftChanged = profilesDiffer(selectedStudent, draftStudent);
  const draftHere = draftChanged && recordMatchesExplorerContext(draftStudent, panel.context);
  const visibleMembers = panel.members.filter(hasCoordinates);
  const showDraft = draftHere && hasCoordinates(draftStudent);
  // Both hover and pointer-down use these projected centers. SVG paint order
  // alone cannot distinguish two students with overlapping click targets.
  const points = useMemo(() => {
    const records = showDraft ? [...panel.members, draftStudent] : panel.members;
    return records.filter(hasCoordinates).map(record => ({
      record, edited: showDraft && record === draftStudent, coordinateKey: record.gpa + ',' + record.sat,
      x: x(record.gpa), y: y(record.sat), admitted: getDecision(record, policy),
    })).sort((a, b) => a.x - b.x || String(a.record.id).localeCompare(String(b.record.id)));
  }, [panel.members, showDraft, draftStudent, policy, x, y]);
  const { dragKind, dragHandlers } = useExplorerDrag({
    svgRef: svgElement, width, height, margin, domains, policy, students: panel.members, points,
    selectedStudent, draftStudent, onSelect, onEdit, onThresholdChange, onRestoreSelection,
    contextKey: `${contextKey}:${policy.id}:${panel.id}`,
  });
  const draftX = showDraft ? x(draftStudent.gpa) : 0;
  const draftY = showDraft ? y(draftStudent.sat) : 0;
  const draftMoved = showDraft && originalHere && hasCoordinates(selectedStudent)
    && (draftStudent.gpa !== selectedStudent.gpa || draftStudent.sat !== selectedStudent.sat);
  const draftAdmitted = showDraft && getDecision(draftStudent, policy);
  const title = contextLabel(panel.context, lang) || t.allStudents;
  const boundary = cutoffMatchesContext(currentCutoff, panel.context) ? currentCutoff.boundary : null;
  const peerRole = pairRole === 'original' ? 'draft' : 'original';
  const pairCopy = PAIR_COPY[lang] || PAIR_COPY.en;
  const pairTitle = pairRole ? `${pairRole === 'original' ? t.original : t.hypothetical}: ${selectedStudent.id} · ${peerPanel ? `${pairCopy[peerRole]} · ${contextLabel(peerPanel.context, lang)}` : pairCopy.hidden}` : '';
  const highlightedFacet = highlightedGroup?.key && panel.context.find(item => item.key === highlightedGroup.key);
  const panelHighlighted = Boolean(highlightedFacet && highlightedFacet.option.value === highlightedGroup.option.value);
  return <div ref={plotElement} className="fex-plot" data-explorer-panel={panel.id} data-original-group={Boolean(originalHere)} data-pair-role={pairRole || undefined} data-outcome-highlight={panelHighlighted || undefined} data-dragging={dragKind || undefined} {...dragHandlers}>
    <svg ref={svgElement} width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={title}>
      <rect className="fex-frame" x={margin.left} y={margin.top} width={width - margin.left - margin.right} height={height - margin.top - margin.bottom} />
      {ticks(domains.gpa).map((value, index) => <g key={`x-${index}`}><line className="fex-gridline" x1={x(value)} x2={x(value)} y1={margin.top} y2={height - margin.bottom} /><text x={x(value)} y={height - margin.bottom + 16} textAnchor="middle">{formatValue(value, 'gpa')}</text></g>)}
      {ticks(domains.sat).map((value, index) => <g key={`y-${index}`}><line className="fex-gridline" x1={margin.left} x2={width - margin.right} y1={y(value)} y2={y(value)} /><text x={margin.left - 6} y={y(value) + 4} textAnchor="end">{formatValue(value, 'sat')}</text></g>)}
      {boundary?.points.length > 1 && <line className="fex-current-cutoff" data-cutoff-scope={currentCutoff.scope}
        data-profile-cutoff={currentCutoff.scope === 'profile' ? 'current' : undefined}
        data-policy-cutoff={currentCutoff.scope === 'all' ? 'academic' : undefined} aria-label={currentCutoff.description}
        data-cutoff-income={currentCutoff.scope === 'profile' ? (Number.isFinite(currentCutoff.profile.zipIncome) ? currentCutoff.profile.zipIncome : 'missing') : undefined}
        data-cutoff-background-score={currentCutoff.score}
        x1={x(boundary.points[0].x)} y1={y(boundary.points[0].y)} x2={x(boundary.points[1].x)} y2={y(boundary.points[1].y)} />}
      {boundary?.points.length > 1 && onThresholdChange && <g className="fex-cutoff-control" data-cutoff-drag role="slider" tabIndex={0}
        aria-label={`${currentCutoff.description}. ${dragCopy.cutoff}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={policy.threshold}
        onClick={event => event.stopPropagation()} onKeyDown={event => {
          const delta = event.shiftKey ? 10 : 1;
          const next = { ArrowRight: policy.threshold + delta, ArrowUp: policy.threshold + delta,
            ArrowLeft: policy.threshold - delta, ArrowDown: policy.threshold - delta, Home: 0, End: 100 }[event.key];
          if (next === undefined) return;
          event.preventDefault(); event.stopPropagation();
          onThresholdChange(Math.max(0, Math.min(100, next)));
        }}>
        <line className="fex-cutoff-hit" x1={x(boundary.points[0].x)} y1={y(boundary.points[0].y)} x2={x(boundary.points[1].x)} y2={y(boundary.points[1].y)} />
      </g>}
      <text className="fex-axis" x={(margin.left + width - margin.right) / 2} y={height - 5} textAnchor="middle">GPA</text>
      <text className="fex-axis" transform={`translate(12 ${(margin.top + height - margin.bottom) / 2}) rotate(-90)`} textAnchor="middle">SAT Percentile</text>
      <text className="fex-member-count" x={width - margin.right} y={13} textAnchor="end">n={panel.members.length}</text>
      {draftMoved && <line className="fex-draft-connector" x1={x(selectedStudent.gpa)} y1={y(selectedStudent.sat)} x2={draftX} y2={draftY} />}
      {visibleMembers.map(student => {
        const admitted = getDecision(student, policy), cx = x(student.gpa), cy = y(student.sat);
        const highlighted = highlightedGroup?.cell
          ? confusionCell(admitted, student[highlightedGroup.referenceKey]) === highlightedGroup.cell
          : Boolean(highlightedGroup && !highlightedFacet && recordMatchesExplorerContext(student, [highlightedGroup]));
        return <g key={student.id} role="button" tabIndex={0} className="fex-student" data-explorer-student={student.id} aria-pressed={student.id === selectedStudent?.id}
          aria-label={`${student.id === selectedStudent?.id ? `${t.original}: ` : ''}${descriptions.get(student.id)}`} aria-description={dragCopy.student}
          opacity={isMining && !edgeIds.has(student.id) && student.id !== selectedStudent?.id ? .3 : 1}>
          <circle className="fex-hit" cx={cx} cy={cy} r={11} />
          <circle className="fex-outcome-ring" cx={cx} cy={cy} r={7}
            data-highlighted={highlighted} />
          {changedDecisions.has(student.id) && <circle key={decisionVersion} className="fex-policy-change-ring" cx={cx} cy={cy} r={student.id === selectedStudent?.id ? 14 : 7.5} />}
          {isMining && edgeIds.has(student.id) && <circle className="fex-edge-case" cx={cx} cy={cy} r={8} />}
          {student.id === selectedStudent?.id && <circle className="fex-original-ring" cx={cx} cy={cy} r={8} />}
          <OutcomeMark admitted={admitted} cx={cx} cy={cy} color={admitted ? colors.admitted : colors.rejected} />
        </g>;
      })}
      {showDraft && <g className="fex-draft" data-draft-student={draftStudent.id} role="img" tabIndex={0}
        aria-label={`${t.hypothetical}: ${draftStudent.id}, GPA ${draftStudent.gpa}, SAT Percentile ${draftStudent.sat}`} aria-description={dragCopy.student}>
        <circle className="fex-draft-hit" cx={draftX} cy={draftY} r={12} />
        <circle className="fex-draft-ring" cx={draftX} cy={draftY} r={11} />
        <OutcomeMark admitted={draftAdmitted} cx={draftX} cy={draftY} color={draftAdmitted ? colors.admitted : colors.rejected} size={4.5} />
      </g>}
      {!panel.members.length && <text className="fex-empty-panel" x={(margin.left + width - margin.right) / 2} y={(margin.top + height - margin.bottom) / 2} textAnchor="middle">{t.empty}</text>}
      {!!panel.members.length && !visibleMembers.length && <text className="fex-empty-panel" x={(margin.left + width - margin.right) / 2} y={(margin.top + height - margin.bottom) / 2} textAnchor="middle">{t.missingCoordinates}</text>}
    </svg>
    {pairRole && <button type="button" className={`fex-pair-link fex-pair-${pairRole}`} data-profile-pair={pairRole}
      ref={element => registerPair(pairRole, element)} disabled={!peerPanel} aria-label={pairTitle}
      onClick={event => { event.stopPropagation(); navigatePair(peerRole); }}>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4" /></svg>
      <span>{selectedStudent.id}</span>{peerPanel && <span className="fex-pair-arrow" aria-hidden="true">↔</span>}
    </button>}
    {(visibleMembers.length > 0 || showDraft) && <ExplorerPointLens svgRef={svgElement} panelId={panel.id} panelLabel={title} points={points}
      width={width} height={height} margin={margin} domains={domains} boundary={boundary}
      selectedStudent={selectedStudent} draftStudent={draftChanged && (originalHere || showDraft) ? draftStudent : null} draftHere={showDraft}
      policy={policy} colors={colors} isLight={isLight} lang={lang} onSelect={onSelect} disabled={Boolean(dragKind)} />}
  </div>;
}

export function ExplorerStudentSelect({ students, selectedStudent, editorOpen, selectRef, onSelect, isMining, edgeCaseIds, lang = 'en' }) {
  const t = COPY[lang] || COPY.en;
  const closedValue = useId();
  const editorClosedForStudent = selectedStudent && !editorOpen;
  const edgeIds = useMemo(() => edgeCaseIds instanceof Set ? edgeCaseIds : new Set(edgeCaseIds || []), [edgeCaseIds]);
  const studentChoices = useMemo(() => {
    if (!isMining) return students;
    const recordsById = new Map(students.map(student => [student.id, student]));
    return [
      ...Array.from(edgeIds, id => recordsById.get(id)).filter(Boolean),
      ...students.filter(student => !edgeIds.has(student.id)),
    ];
  }, [students, edgeIds, isMining]);
  return <select ref={selectRef} className="workspace-student-select" aria-label={t.student} aria-controls="counterfactual-editor"
    value={editorClosedForStudent ? closedValue : selectedStudent?.id || ''} onChange={event => onSelect(event.target.value || null)}>
    {/* A separate displayed value lets choosing the same student fire a native change after closing the editor. */}
    {editorClosedForStudent && <option value={closedValue} hidden disabled>{t.student} {selectedStudent.id}</option>}
    <option value="">{t.choose}</option>
    {studentChoices.map(student => <option key={student.id} value={student.id}>{student.id} · GPA {student.gpa} · SAT {student.sat}{isMining && edgeIds.has(student.id) ? ` · ${t.closest}` : ''}</option>)}
  </select>;
}

export default function FeatureExplorer({ students, policy, selectedStudent, draftStudent, onSelect, onEdit, onThresholdChange, onRestoreSelection, onReset, contextKey, isLight, colors, lang = 'en', isMining, edgeCaseIds, binning, onBinningChange, incomeBins, highlightedGroup }) {
  const t = COPY[lang] || COPY.en;
  const resetCopy = RESET_COPY[lang] || RESET_COPY.en;
  const [layout, setLayout] = useState(() => getDefaultExplorerLayout(policy));
  const [selectedValues, setSelectedValues] = useState({});
  const [resetVersion, setResetVersion] = useState(0);
  const [policyHistory, setPolicyHistory] = useState({ policy, contextKey, changed: new Set(), version: 0 });
  // Keep the latest cutoff for comparison, but signal only explicit policy changes.
  // The guarded render update resets view-local state before React commits it.
  if (policyHistory.policy !== policy || policyHistory.contextKey !== contextKey) {
    const policyChanged = policyHistory.policy.id !== policy.id;
    const comparable = policyChanged && policyHistory.contextKey === contextKey;
    setPolicyHistory({ policy, contextKey, version: policyHistory.version + (policyChanged ? 1 : 0),
      changed: new Set(comparable ? students.filter(student => getDecision(student, policyHistory.policy) !== getDecision(student, policy)).map(student => student.id) : []) });
    if (policyChanged) {
      setLayout(getDefaultExplorerLayout(policy));
      setSelectedValues({});
      setResetVersion(current => current + 1);
    }
  }
  const viewport = useRef(null);
  const requestedLayout = useRef(layout);
  useLayoutEffect(() => { requestedLayout.current = layout; }, [layout]);
  const rowLabelMeasure = useRef(null);
  const pairButtons = useRef({});
  const [availableWidth, setAvailableWidth] = useState(800);
  const [rowLabelWidth, setRowLabelWidth] = useState(ROW_LABEL_MAX_WIDTH);
  useEffect(() => {
    if (!policyHistory.changed.size) return undefined;
    const changed = policyHistory.changed;
    const timer = window.setTimeout(() => setPolicyHistory(current =>
      current.changed === changed ? { ...current, changed: new Set() } : current
    ), POLICY_HIGHLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [policyHistory.version, policyHistory.changed]);
  useLayoutEffect(() => {
    viewport.current?.scrollTo({ left: 0, top: 0, behavior: 'instant' });
  }, [policy.id]);
  const options = useMemo(() => Object.fromEntries(EXPLORER_FEATURES.map(feature => [feature.key, getExplorerOptions(feature.key, students, incomeBins)])), [students, incomeBins]);
  const groups = useMemo(() => buildExplorerGroups({ records: students, layout, incomeBins, selectedValues }), [students, layout, incomeBins, selectedValues]);
  const profilePair = useMemo(() => buildExplorerProfilePair(groups, selectedStudent, draftStudent), [groups, selectedStudent, draftStudent]);
  const activeKeys = EXPLORER_FEATURES.map(feature => feature.key)
    .filter(key => key === layout.rows || key === layout.columns || layout.sections.includes(key));
  const rowGutter = layout.rows ? rowLabelWidth + MATRIX_COLUMN_GAP : 0;
  useLayoutEffect(() => {
    if (!layout.rows || !rowLabelMeasure.current) return;
    const widths = Array.from(rowLabelMeasure.current.children, element => element.getBoundingClientRect().width);
    setRowLabelWidth(Math.min(ROW_LABEL_MAX_WIDTH, Math.ceil(Math.max(0, ...widths)) + 4));
  }, [groups.rows, layout.rows, lang]);
  const edgeIds = useMemo(() => edgeCaseIds instanceof Set ? edgeCaseIds : new Set(edgeCaseIds || []), [edgeCaseIds]);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(([entry]) => { if (entry.contentRect.width > 0) setAvailableWidth(entry.contentRect.width); });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const domains = useMemo(() => Object.fromEntries(['gpa', 'sat'].map(key => {
      const values = students.map(student => student[key]).filter(Number.isFinite);
      return [key, [Math.min(ADMISSION_DOMAINS[key][0], ...values), Math.max(ADMISSION_DOMAINS[key][1], ...values)]];
    })), [students]);
  const profile = selectedStudent ? draftStudent || selectedStudent : null;
  const currentCutoff = useMemo(() => {
    const cutoff = getExplorerCutoff(policy, profile);
    if (!cutoff) return null;
    return {
      ...cutoff,
      description: cutoff.scope === 'all' ? (SHARED_CUTOFF_COPY[lang] || SHARED_CUTOFF_COPY.en)
        : `${t.currentCutoff} · ${profile.id}`,
    };
  }, [profile, policy, lang, t]);
  const descriptions = useMemo(() => new Map(students.map(student => [student.id, `${student.id} · GPA ${student.gpa} · SAT Percentile ${student.sat} · ${EXPLORER_FEATURES.map(feature => `${label(feature.label, lang)}: ${profileValueLabel(student, feature.key, options[feature.key], lang, t)}`).join(' · ')} · ${getDecision(student, policy) ? t.admitted : t.rejected}`])), [students, options, lang, policy, t]);
  const changeLayout = patch => {
    // Consecutive row/column choices can arrive before the previous snapshot commits.
    const next = normalizeExplorerLayout({ ...requestedLayout.current, ...patch });
    requestedLayout.current = next;
    const changedAxis = 'rows' in patch || 'columns' in patch;
    withExplorerViewTransition(() => setLayout(next), next, changedAxis ? () => {
      const selectedMark = viewport.current?.querySelector('[data-explorer-student][aria-pressed="true"]');
      revealExplorerTarget(selectedMark);
    } : undefined);
  };
  const changeBinning = next => { onBinningChange(next); setSelectedValues(current => { const nextValues = { ...current }; delete nextValues.zipIncome; return nextValues; }); };
  const resetView = event => {
    event.stopPropagation();
    const defaults = getDefaultExplorerLayout(policy);
    const changedRoles = ['rows', 'columns'].filter(role => layout[role] !== defaults[role]);
    const sectionsChanged = JSON.stringify(layout.sections) !== JSON.stringify(defaults.sections);
    const binningChanged = JSON.stringify(binning) !== JSON.stringify(DEFAULT_INCOME_BINNING);
    const changedFilters = Object.keys(selectedValues).filter(key => selectedValues[key] !== undefined
      && (selectedValues[key].length !== options[key].length || options[key].some(option => !selectedValues[key].includes(option.value))));
    const root = event.currentTarget.closest('[data-feature-explorer]');
    withExplorerViewTransition(() => {
      flushSync(() => {
        setLayout(defaults);
        setSelectedValues({});
        onBinningChange(DEFAULT_INCOME_BINNING);
        onReset?.();
        setResetVersion(current => current + 1);
      });
      flashExplorerReset([
        ...changedRoles.map(role => root.querySelector(`select[data-layout-role="${role}"]`)),
        sectionsChanged && root.querySelector('.fex-sections-picker > button'),
        ...[...new Set([...changedFilters, ...(binningChanged ? ['zipIncome'] : [])])]
          .map(key => root.querySelector(`[data-feature-picker="${key}"] > button`)),
      ]);
      viewport.current?.scrollTo({ left: 0, top: 0, behavior: 'instant' });
    }, defaults);
  };
  const registerPair = (role, element) => { pairButtons.current[role] = element; };
  const navigatePair = role => {
    const target = pairButtons.current[role];
    revealExplorerTarget(target);
    target?.focus({ preventScroll: true });
  };
  const selectFromEvent = event => {
    const point = event.target.closest?.('[data-explorer-student]');
    if (point) {
      onSelect(point.dataset.explorerStudent);
      return;
    }
    if (event.target.closest?.('.fex-controls, [data-draft-student], [data-explorer-lens], [data-profile-pair]')) return;
    onSelect(null);
  };
  const columnCount = Math.max(1, groups.columns.length);
  const singlePlot = groups.panelCount === 1;
  // Four income columns fit the desktop workspace; narrower screens still scroll.
  const plotWidth = Math.max(220, Math.floor((availableWidth - rowGutter - (columnCount - 1) * MATRIX_COLUMN_GAP) / columnCount));
  const matrixWidth = rowGutter + columnCount * plotWidth + (columnCount - 1) * MATRIX_COLUMN_GAP;
  return <div lang={lang} className={`feature-explorer-matrix${isLight ? ' fex-light' : ''}${singlePlot ? ' fex-single' : ''}`} data-feature-explorer data-layout-key={explorerLayoutKey(layout)} data-panel-count={groups.panelCount} data-boundary-ui onPointerDown={event => event.stopPropagation()} onClick={selectFromEvent}
    onKeyDown={event => {
      if ((event.key === 'Enter' || event.key === ' ') && event.target.matches?.('[data-explorer-student]')) {
        event.preventDefault();
        onSelect(event.target.dataset.explorerStudent);
      }
    }}>
    <div className="fex-controls">
      <button type="button" className="workspace-reset" data-explorer-reset aria-label={resetCopy.accessible} title={resetCopy.accessible} onClick={resetView}>
        <EnglishSizedLabel english={RESET_COPY.en.label} icon={<RotateCcw size={12} aria-hidden="true" />}>{resetCopy.label}</EnglishSizedLabel>
      </button>
      {['rows', 'columns'].map(role => <label key={role} onClick={event => event.stopPropagation()}>
        <EnglishSizedLabel english={COPY.en[role]}>{t[role]}</EnglishSizedLabel>
        <select aria-label={t[role]} data-layout-role={role} value={layout[role]} onChange={event => changeLayout({ [role]: event.target.value })}>
        <option value="">{t.none}</option>{EXPLORER_FEATURES.map(feature => <option key={feature.key} value={feature.key} title={label(feature.label, lang)} disabled={activeKeys.includes(feature.key) && layout[role] !== feature.key}>{compactFeatureLabel(feature, lang)}</option>)}
      </select></label>)}
      <ExplorerDropdown key={resetVersion} className="fex-sections-picker" bodyClassName="fex-value-options"
        label={<EnglishSizedLabel english={layout.sections.length ? `${COPY.en.sections} · ${layout.sections.length}` : COPY.en.add}>
          {layout.sections.length ? `${t.sections} · ${layout.sections.length}` : t.add}
        </EnglishSizedLabel>}>
        <div className="fex-value-actions">
          <button type="button" onClick={() => changeLayout({ sections: EXPLORER_FEATURES.map(feature => feature.key).filter(key => key !== layout.rows && key !== layout.columns) })}><EnglishSizedLabel english={COPY.en.all}>{lang === 'es' ? 'Todo' : t.all}</EnglishSizedLabel></button>
          <button type="button" onClick={() => changeLayout({ sections: [] })}><EnglishSizedLabel english={COPY.en.clear}>{t.clear}</EnglishSizedLabel></button>
        </div>
        {EXPLORER_FEATURES.map(feature => <label key={feature.key}>
          <input type="checkbox" disabled={feature.key === layout.columns || feature.key === layout.rows} checked={layout.sections.includes(feature.key)} onChange={event => changeLayout({ sections: event.target.checked ? [...layout.sections, feature.key] : layout.sections.filter(key => key !== feature.key) })} />{label(feature.label, lang)}
        </label>)}
      </ExplorerDropdown>
      {activeKeys.map(key => <ValuePicker key={`${resetVersion}:${key}`} feature={featureFor(key)} options={options[key]} selected={selectedValues[key]} onChange={values => setSelectedValues(current => ({ ...current, [key]: values }))} binning={binning} onBinningChange={changeBinning} lang={lang} t={t} />)}
    </div>
    <div className="sr-only" role="status" aria-live="polite">{groups.panelCount} {t.plots}</div>
    <div ref={rowLabelMeasure} className="fex-row-measure" aria-hidden="true">
      {layout.rows && groups.rows.map(row => <span key={row.value}>{label(row.label, lang)}</span>)}
    </div>
    <div className="fex-matrix-viewport" ref={viewport} style={{ '--fex-policy-highlight-duration': `${POLICY_HIGHLIGHT_MS}ms` }}>
      {!groups.panelCount ? <p className="fex-no-values">{t.noValues}</p> : groups.sections.map(section => <section className="fex-section" key={`${resetVersion}:${section.id}`} data-explorer-section={section.id}>
        {!!section.context.length && <h3>{contextLabel(section.context, lang)}</h3>}
        <div className="fex-grid" style={{ width: matrixWidth, columnGap: MATRIX_COLUMN_GAP, gridTemplateColumns: `${layout.rows ? `${rowLabelWidth}px ` : ''}repeat(${columnCount}, ${plotWidth}px)`, gridTemplateRows: singlePlot && layout.columns ? 'auto minmax(0, 1fr)' : undefined }}>
          {layout.columns && <>{layout.rows && <span className="fex-corner" />}{groups.columns.map(option => <div className="fex-column-label" key={option.value}>{label(option.label, lang)}</div>)}</>}
          {groups.rows.map(row => <div className="fex-grid-row" key={row.value}>
            {layout.rows && <div className="fex-row-label">{label(row.label, lang)}</div>}
            {section.panels.filter(panel => panel.rowValue === row.value).map(panel => {
              const pairRole = profilePair?.originalPanel?.id === panel.id ? 'original' : profilePair?.draftPanel?.id === panel.id ? 'draft' : null;
              return <ExplorerPlot key={panel.id} panel={panel} width={plotWidth} fillHeight={singlePlot} domains={domains} policy={policy} colors={colors} selectedStudent={selectedStudent} draftStudent={draftStudent} onSelect={onSelect} isLight={isLight} edgeIds={edgeIds} isMining={isMining} lang={lang} t={t} descriptions={descriptions} currentCutoff={currentCutoff}
                onEdit={onEdit} onThresholdChange={onThresholdChange} onRestoreSelection={onRestoreSelection} contextKey={contextKey}
                highlightedGroup={highlightedGroup} changedDecisions={policyHistory.changed} decisionVersion={policyHistory.version}
                pairRole={pairRole} peerPanel={pairRole === 'original' ? profilePair?.draftPanel : profilePair?.originalPanel} registerPair={registerPair} navigatePair={navigatePair} />;
            })}
          </div>)}
        </div>
      </section>)}
    </div>
  </div>;
}
