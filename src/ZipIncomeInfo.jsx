import { CircleAlert } from 'lucide-react';
import { ExplorerDropdown } from './ExplorerDropdown.jsx';
import './zip-income-info.css';

const SOURCE = 'https://planning.maryland.gov/MSDC/Documents/American_Community_Survey/2010-2014/Online_Map/ACS_2010_2014_ZCTA.zip';
const COPY = {
  en: {
    title: 'About ZIP-area income',
    definition: 'Median household income in the student’s home ZIP code. An individual household’s income may differ.',
    source: 'CounterLens calculated quartiles from the Maryland Department of Planning’s 2010–2014 ACS data. Each of 447 Census ZIP Code Tabulation Areas with an income estimate counts once. The cutoffs are $57,586, $73,177 and $98,078 in 2014 dollars.',
    merged: 'This view combines the two middle quartiles.',
    quantile: 'This view groups students by income quantiles in the current cohort.',
    custom: 'This view uses the cut points entered in the visualizer.',
    scoring: 'The policy uses the dollar amount to calculate points.',
    link: 'Download Maryland source data (ZIP)',
  },
  zh: {
    title: '关于 ZIP 地区收入',
    definition: '学生居住邮区的住户收入中位数。学生自己家的收入可能高于或低于这个数。',
    source: 'CounterLens 根据马里兰州规划部的 2010–2014 年美国社区调查数据计算四分位数。447 个有收入估计的人口普查邮区（ZCTA）各计一次。分界值为 57,586、73,177 和 98,078 美元，按 2014 年美元计。',
    merged: '当前视图将中间两个四分位组合并为一组。',
    quantile: '当前视图根据这批学生的地区收入分位数分组。',
    custom: '当前视图使用在可视化面板中输入的分界值。',
    scoring: '策略按具体的收入金额计算分数。',
    link: '下载马里兰州原始数据（ZIP）',
  },
  es: {
    title: 'Acerca de los ingresos de la zona ZIP',
    definition: 'Mediana de los ingresos de los hogares del código postal donde vive el estudiante. Los ingresos de su propio hogar pueden ser distintos.',
    source: 'CounterLens calculó los cuartiles con datos de la ACS 2010–2014 del Departamento de Planificación de Maryland. Cada una de las 447 áreas censales ZIP con estimación de ingresos cuenta una vez. Los límites son $57,586, $73,177 y $98,078 en dólares de 2014.',
    merged: 'Esta vista combina los dos cuartiles centrales.',
    quantile: 'Esta vista agrupa a los estudiantes por cuantiles de ingresos de la cohorte actual.',
    custom: 'Esta vista usa los límites introducidos en el visualizador.',
    scoring: 'La política usa el importe en dólares para calcular los puntos.',
    link: 'Descargar los datos de Maryland (ZIP)',
  },
};

export default function ZipIncomeInfo({ lang, binning, scoring = false }) {
  const t = COPY[lang] || COPY.en;
  let note;
  if (scoring) note = t.scoring;
  else if (binning?.method === 'maryland2014' && binning.count === 3) note = t.merged;
  else if (binning?.method === 'quantile') note = t.quantile;
  else if (binning?.method === 'custom') note = t.custom;

  return <ExplorerDropdown className="explorer-info zip-income-help" accessibleLabel={t.title} icon={<CircleAlert size={15} aria-hidden="true" />}>
    <strong>{t.title}</strong>
    <p>{t.definition}</p>
    <p>{t.source} {note}</p>
    <a href={SOURCE} target="_blank" rel="noopener noreferrer">{t.link}</a>
  </ExplorerDropdown>;
}
