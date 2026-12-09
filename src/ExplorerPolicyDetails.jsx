import { EXPLORER_FEATURES, getExplorerOptions } from '../shared/featureExplorer.js';
import { EXPLORER_SVM_ALGORITHM } from '../shared/explorerPolicies.js';
import model from '../shared/academicSvm.json' with { type: 'json' };
import ZipIncomeInfo from './ZipIncomeInfo.jsx';
import './explorer-policy.css';

const COPY = {
  en: { points: 'Points', feature: 'Feature', cutoff: 'Threshold', other: 'Missing / unlisted', unused: 'Not used', range: 'Numeric points vary linearly between endpoints and stay capped outside them.', simulated: 'Illustrative coefficients for the synthetic demo.' },
  zh: { points: '得分', feature: '特征', cutoff: '录取阈值', other: '缺失／未列出类别', unused: '不参与计分', range: '数值得分在端点之间线性变化，超出端点后保持边界值。', simulated: '系数为合成数据演示而设。' },
  es: { points: 'Puntos', feature: 'Variable', cutoff: 'Umbral', other: 'Ausente / no listado', unused: 'No se usa', range: 'Los puntos numéricos varían linealmente entre los extremos y se limitan fuera de ellos.', simulated: 'Coeficientes ilustrativos para los datos sintéticos.' },
};
const label = (names, lang) => names?.[lang] || names?.en || '';
const points = value => `${value > 0 ? '+' : ''}${Number(value.toFixed(3))}`;
const svmDescription = {
  en: n => `A linear SVM learned the GPA and SAT percentile weights from ${n} synthetic training records. The students shown here were generated separately.`,
  zh: n => `线性 SVM 用 ${n} 条合成训练记录学习 GPA 和 SAT 百分位的权重。图中的学生单独生成。`,
  es: n => `Una SVM lineal aprendió los pesos del GPA y del percentil SAT con ${n} registros sintéticos. Los estudiantes que aparecen aquí se generaron por separado.`,
};
const svmPolicyDescription = {
  academic: {
    en: 'Only the two academic scores count toward admission.',
    zh: '录取只计入这两项学业得分。',
    es: 'Solo cuentan los dos componentes académicos.',
  },
  holistic: {
    en: 'The academic score contributes up to 70 points. This policy adds the points listed for each background attribute.',
    zh: '学业分最高 70 分，再加上下表为每项背景属性规定的分数。',
    es: 'La parte académica aporta hasta 70 puntos. Esta política suma los puntos indicados para cada atributo de contexto.',
  },
  opportunity: {
    en: 'Uses Whole Person Review scores with a larger bonus for lower ZIP-area income. All other terms are the same.',
    zh: '沿用综合评估的学业分和背景分，仅提高低收入 ZIP 地区的加分。',
    es: 'Usa la puntuación de la evaluación integral y aumenta solo la bonificación por menores ingresos de la zona ZIP.',
  },
};
const decisionRule = {
  en: t => `Add the points in the table. A total of ${t} or more meets the current threshold. Moving the threshold keeps the weights fixed.`,
  zh: t => `将各项得分相加。总分达到 ${t} 分即符合当前录取条件。拖动阈值时，各项权重保持固定。`,
  es: t => `Suma los puntos de la tabla. Un total de ${t} o más alcanza el umbral actual. Al mover el umbral se conservan los pesos.`,
};
const money = value => `$${value.toLocaleString('en-US')}`;

export default function ExplorerPolicyDetails({ policy, lang = 'en' }) {
  const t = COPY[lang] || COPY.en;
  const isSvm = policy.algorithm === EXPLORER_SVM_ALGORITHM;
  return <div className="explorer-policy-details" data-explorer-policy-rules>
    <p>{isSvm
      ? `${svmDescription[lang](model.trainingRecords.toLocaleString(lang))} ${svmPolicyDescription[policy.id][lang]}`
      : t.simulated}</p>
    <table>
      <thead><tr><th>{t.feature}</th><th>{t.points}</th></tr></thead>
      <tbody>
        <tr><th>GPA</th><td>2.4 → 0 · 4 → {points(policy.weights.gpa)}</td></tr>
        <tr><th>SAT Percentile</th><td>0 → 0 · 100 → {points(policy.weights.sat)}</td></tr>
        {EXPLORER_FEATURES.map(feature => {
          const rule = policy.backgroundRules[feature.key];
          const unused = Object.values(rule.points).every(value => value === 0);
          return <tr key={feature.key}><th>{label(feature.label, lang)} {feature.key === 'zipIncome' && <ZipIncomeInfo lang={lang} scoring={!unused} />}</th><td>
            {unused ? t.unused : rule.type === 'linear'
              ? `${money(rule.domain[0])} → ${points(rule.points[0])} · ${money(rule.domain[1])} → ${points(rule.points[1])}`
              : getExplorerOptions(feature.key, [], []).map(option => <span className="explorer-rule-value" key={option.value}>{label(option.label, lang)} <b>{points(rule.points[option.value] ?? 0)}</b></span>)}
          </td></tr>;
        })}
        <tr><th>{t.other}</th><td>0</td></tr>
        <tr><th>{t.cutoff}</th><td>{policy.threshold}</td></tr>
      </tbody>
    </table>
    <p className="explorer-rule-note">{isSvm && decisionRule[lang](policy.threshold) + ' '}{t.range}</p>
  </div>;
}
