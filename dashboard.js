// ============================================================
// dashboard.js — 경동나비엔 광고 대시보드
// ============================================================

const API_URL = 'https://script.google.com/macros/s/AKfycbwNnY4iCL8EoC70mzFX1GcCaYGKgQu8_OABjsE6tPKHEVJvbCs6tgTdx41YkiQH5z8T/exec';

// ── 상태 ──────────────────────────────────────────
let currentDays    = 7;
let currentSection = 'overview';
let charts         = {};   // Chart.js 인스턴스 보관

// ── 유틸 ──────────────────────────────────────────
const fmt = {
  number : v => Number(v || 0).toLocaleString('ko-KR'),
  won    : v => '₩' + Number(v || 0).toLocaleString('ko-KR'),
  pct    : v => Number(v || 0).toFixed(1) + '%',
  roas   : v => Number(v || 0).toLocaleString('ko-KR') + '%',
};

function $(id) { return document.getElementById(id); }

async function fetchAPI(type) {
  const url = `${API_URL}?type=${type}&days=${currentDays}`;
  const res  = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function destroyChart(key) {
  if (charts[key]) { charts[key].destroy(); delete charts[key]; }
}

// Chart.js 공통 색상/폰트
const CHART_DEFAULTS = {
  font     : { family: "'Noto Sans KR', sans-serif", size: 11 },
  color    : '#8b90a0',
  gridColor: 'rgba(255,255,255,0.05)',
};

Chart.defaults.font.family = CHART_DEFAULTS.font.family;
Chart.defaults.font.size   = CHART_DEFAULTS.font.size;
Chart.defaults.color       = CHART_DEFAULTS.color;

function lineDataset(label, data, color) {
  return {
    label,
    data,
    borderColor      : color,
    backgroundColor  : color + '18',
    borderWidth      : 2,
    pointRadius      : 3,
    pointHoverRadius : 5,
    tension          : 0.35,
    fill             : true,
  };
}

function baseLineOptions(yLabel) {
  return {
    responsive: true,
    interaction: { mode: 'index', intersect: false },
    plugins: { legend: { display: false }, tooltip: { callbacks: {
      label: ctx => ` ${ctx.dataset.label}: ${fmt.number(ctx.raw)}`
    }}},
    scales: {
      x: { grid: { color: CHART_DEFAULTS.gridColor }, ticks: { maxRotation: 0 } },
      y: { grid: { color: CHART_DEFAULTS.gridColor }, beginAtZero: true,
           ticks: { callback: v => fmt.number(v) } },
    }
  };
}

// ── 로딩 토글 ──────────────────────────────────────
function showLoading()  { $('loadingOverlay').classList.remove('hidden'); }
function hideLoading()  { $('loadingOverlay').classList.add('hidden'); }

// ── 섹션 전환 ──────────────────────────────────────
function switchSection(name) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  $(`section-${name}`).classList.add('active');
  document.querySelector(`[data-section="${name}"]`).classList.add('active');
  currentSection = name;
  loadSection(name);
}

// ── 기간 전환 ──────────────────────────────────────
function changePeriod(days) {
  currentDays = days;
  document.querySelectorAll('.period-btn').forEach(b => {
    b.classList.toggle('active', +b.dataset.days === days);
  });
  // 모든 섹션 badge 업데이트
  ['overview','daily','campaign','conversion'].forEach(s => {
    const el = $(`${s}Badge`) || $(`${s.charAt(0).toUpperCase() + s.slice(1)}Badge`);
  });
  $('overviewBadge').textContent    = `${days}일`;
  $('dailyBadge').textContent       = `${days}일`;
  $('campaignBadge').textContent    = `${days}일`;
  $('conversionBadge').textContent  = `${days}일`;
  loadSection(currentSection);
}

// ── 섹션별 데이터 로드 ────────────────────────────
async function loadSection(name) {
  showLoading();
  try {
    if (name === 'overview')    await loadOverview();
    if (name === 'daily')       await loadDaily();
    if (name === 'campaign')    await loadCampaign();
    if (name === 'conversion')  await loadConversion();
  } catch(e) {
    console.error(e);
    alert('데이터를 불러오는 중 오류가 발생했어요: ' + e.message);
  } finally {
    hideLoading();
  }
}

// ── 전체 요약 ─────────────────────────────────────
async function loadOverview() {
  const [sumData, dailyData, convData] = await Promise.all([
    fetchAPI('summary'),
    fetchAPI('daily'),
    fetchAPI('conversion'),
  ]);

  const k = sumData.kpi;
  $('kpiCost').textContent        = fmt.won(k.cost);
  $('kpiRoas').textContent        = fmt.roas(k.roas);
  $('kpiRevenue').textContent     = fmt.won(k.revenue);
  $('kpiPurchases').textContent   = fmt.number(k.purchases);
  $('kpiClicks').textContent      = fmt.number(k.clicks);
  $('kpiImpressions').textContent = fmt.number(k.impressions);
  $('kpiSignups').textContent     = fmt.number(k.signups);
  $('kpiSubscribes').textContent  = fmt.number(k.subscribes);
  $('kpiCtr').textContent         = `CTR ${k.ctr}%`;
  $('kpiCpc').textContent         = `CPC ${fmt.number(k.cpc)}원`;

  // 업데이트 시각
  const dt = new Date(sumData.updatedAt);
  $('lastUpdated').textContent = `업데이트: ${dt.toLocaleDateString('ko-KR')} ${dt.toLocaleTimeString('ko-KR', {hour:'2-digit', minute:'2-digit'})}`;

  // 광고비/매출 추이 차트
  const labels = dailyData.rows.map(r => r.date.slice(4,6) + '/' + r.date.slice(6,8));
  destroyChart('overviewChart');
  charts.overviewChart = new Chart($('overviewChart'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        lineDataset('광고비', dailyData.rows.map(r => r.cost),    '#4f8ef7'),
        lineDataset('매출',   dailyData.rows.map(r => r.revenue), '#34d399'),
      ]
    },
    options: {
      ...baseLineOptions(),
      plugins: {
        legend: { display: true, position: 'top', align: 'end',
          labels: { boxWidth: 10, boxHeight: 2, padding: 12 } },
        tooltip: { callbacks: {
          label: ctx => ` ${ctx.dataset.label}: ${fmt.won(ctx.raw)}`
        }}
      }
    }
  });

  // 전환 도넛 차트
  const cv = convData.conversions;
  destroyChart('convDonut');
  charts.convDonut = new Chart($('convDonut'), {
    type: 'doughnut',
    data: {
      labels: ['회원가입', '신청완료', '소식구독', '구매완료'],
      datasets: [{
        data: [cv.signups, cv.leads, cv.subscribes, cv.purchases],
        backgroundColor: ['#4f8ef7', '#7c5cfc', '#34d399', '#fbbf24'],
        borderWidth: 0,
        hoverOffset: 4,
      }]
    },
    options: {
      responsive: true,
      cutout: '68%',
      plugins: {
        legend: { position: 'bottom', labels: { padding: 12, boxWidth: 10, boxHeight: 10 } },
        tooltip: { callbacks: {
          label: ctx => ` ${ctx.label}: ${fmt.number(ctx.raw)}건`
        }}
      }
    }
  });
}

// ── 일별 추이 ─────────────────────────────────────
async function loadDaily() {
  const data   = await fetchAPI('daily');
  const rows   = data.rows;
  const labels = rows.map(r => r.date.slice(4,6) + '/' + r.date.slice(6,8));

  destroyChart('dailyCostChart');
  charts.dailyCostChart = new Chart($('dailyCostChart'), {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: '광고비',
        data: rows.map(r => r.cost),
        backgroundColor: 'rgba(79,142,247,0.6)',
        borderRadius: 4,
      }]
    },
    options: {
      ...baseLineOptions(),
      plugins: { legend: { display: false }, tooltip: { callbacks: {
        label: ctx => ` 광고비: ${fmt.won(ctx.raw)}`
      }}}
    }
  });

  destroyChart('dailyClickChart');
  charts.dailyClickChart = new Chart($('dailyClickChart'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        lineDataset('클릭수', rows.map(r => r.clicks),      '#7c5cfc'),
        lineDataset('노출수', rows.map(r => r.impressions), '#34d399'),
      ]
    },
    options: {
      ...baseLineOptions(),
      plugins: {
        legend: { display: true, position: 'top', align: 'end',
          labels: { boxWidth: 10, boxHeight: 2, padding: 12 } },
        tooltip: { callbacks: {
          label: ctx => ` ${ctx.dataset.label}: ${fmt.number(ctx.raw)}`
        }}
      }
    }
  });

  destroyChart('dailyRoasChart');
  charts.dailyRoasChart = new Chart($('dailyRoasChart'), {
    type: 'line',
    data: {
      labels,
      datasets: [lineDataset('ROAS', rows.map(r => r.roas), '#fbbf24')]
    },
    options: {
      ...baseLineOptions(),
      plugins: { legend: { display: false }, tooltip: { callbacks: {
        label: ctx => ` ROAS: ${fmt.number(ctx.raw)}%`
      }}}
    }
  });
}

// ── 캠페인별 ──────────────────────────────────────
async function loadCampaign() {
  const data = await fetchAPI('campaign');
  const tbody = $('campaignTableBody');
  tbody.innerHTML = '';

  if (!data.rows || data.rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" class="empty">데이터 없음</td></tr>';
    return;
  }

  data.rows.forEach(r => {
    const roasClass = r.roas >= 1000 ? 'roas-high' : r.roas >= 300 ? 'roas-mid' : 'roas-low';
    const typeBadge = r.type === '브랜드검색'
      ? `<span class="badge-bs">브랜드검색</span>`
      : `<span class="badge-pl">파워링크</span>`;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td title="${r.campaign}">${r.campaign.length > 28 ? r.campaign.slice(0,28)+'…' : r.campaign}</td>
      <td>${typeBadge}</td>
      <td class="num">${fmt.won(r.cost)}</td>
      <td class="num">${fmt.number(r.clicks)}</td>
      <td class="num">${r.ctr}%</td>
      <td class="num">${fmt.number(r.cpc)}원</td>
      <td class="num">${fmt.number(r.purchases)}건</td>
      <td class="num">${fmt.won(r.revenue)}</td>
      <td class="num ${roasClass}">${fmt.number(r.roas)}%</td>
    `;
    tbody.appendChild(tr);
  });
}

// ── 전환 분석 ─────────────────────────────────────
async function loadConversion() {
  const [convData, dailyData] = await Promise.all([
    fetchAPI('conversion'),
    fetchAPI('daily'),
  ]);

  const cv = convData.conversions;
  $('convSignup').querySelector('.conv-value').textContent    = fmt.number(cv.signups);
  $('convLead').querySelector('.conv-value').textContent      = fmt.number(cv.leads);
  $('convSubscribe').querySelector('.conv-value').textContent = fmt.number(cv.subscribes);
  $('convPurchase').querySelector('.conv-value').textContent  = fmt.number(cv.purchases);

  // 일별 매출 바 차트
  const labels = dailyData.rows.map(r => r.date.slice(4,6) + '/' + r.date.slice(6,8));
  destroyChart('convRevenueChart');
  charts.convRevenueChart = new Chart($('convRevenueChart'), {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: '매출',
        data: dailyData.rows.map(r => r.revenue),
        backgroundColor: 'rgba(52,211,153,0.6)',
        borderRadius: 4,
      }]
    },
    options: {
      ...baseLineOptions(),
      plugins: { legend: { display: false }, tooltip: { callbacks: {
        label: ctx => ` 매출: ${fmt.won(ctx.raw)}`
      }}}
    }
  });
}

// ── 이벤트 바인딩 ─────────────────────────────────
document.querySelectorAll('.nav-item').forEach(el => {
  el.addEventListener('click', e => {
    e.preventDefault();
    switchSection(el.dataset.section);
  });
});

document.querySelectorAll('.period-btn').forEach(btn => {
  btn.addEventListener('click', () => changePeriod(+btn.dataset.days));
});

// ── 초기 로드 ─────────────────────────────────────
loadSection('overview');
