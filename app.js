const state = {
  data: null,
  weatherMode: 'sun',
  duration: 'all',
  transport: 'all',
  tags: new Set(['自然景觀', '森林步道', '特色小鎮', '在地美食', '溫泉住宿', '季節限定活動', '海岸風景']),
  openSchedules: new Set(),
  scheduleModes: {},
  twoDayTabs: {},
  toastTimer: null
};

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

function formatDateRange(weekend) {
  if (!weekend?.saturday || !weekend?.sunday) return '為下一個週末找靈感';

  const date = text => {
    const parts = text.split('-');
    return `${Number(parts[1])}/${Number(parts[2])}`;
  };

  return `週末提案 · ${date(weekend.saturday)}（六）— ${date(weekend.sunday)}（日）`;
}

function formatUpdatedAt(value) {
  if (!value) return '尚無同步紀錄';

  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '尚無同步紀錄';

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(date).reduce((result, part) => {
    result[part.type] = part.value;
    return result;
  }, {});

  return `${parts.year}/${parts.month}/${parts.day} ${parts.hour}:${parts.minute}`;
}

function transportMinutes(destination) {
  if (state.transport === 'transit') return destination.transitMinutes;
  if (state.transport === 'drive') return destination.driveMinutes;

  return Math.min(destination.driveMinutes, destination.transitMinutes);
}

function tagsScore(destination) {
  const overlap = destination.tags.filter(tag => state.tags.has(tag)).length;
  return state.tags.size ? overlap / state.tags.size : 0;
}

function weatherScore(destination) {
  const forecast = destination.forecast;
  const rain = forecast && Number.isFinite(forecast.rainPct)
    ? forecast.rainPct
    : null;

  let fit = state.weatherMode === 'rain'
    ? destination.rainyFit
    : destination.sunnyFit;

  if (rain !== null) {
    if (state.weatherMode === 'rain' && rain >= 50) fit += 1.2;
    if (state.weatherMode === 'sun' && rain >= 60) fit -= 1.8;
    if (state.weatherMode === 'sun' && rain <= 25) fit += 0.5;
  }

  return fit;
}

function weekendMonth() {
  const value = state.data?.weekend?.saturday;
  const month = value
    ? Number(value.slice(5, 7))
    : new Date().getMonth() + 1;

  return Number.isInteger(month) && month >= 1 && month <= 12
    ? month
    : new Date().getMonth() + 1;
}

function seasonalDistance(months, month = weekendMonth()) {
  if (!Array.isArray(months) || !months.length) return Infinity;

  if (months.includes(month)) return 0;

  return Math.min(
    ...months.map(item => ((Number(item) - month + 12) % 12) || 12)
  );
}

function isSeasonActive(destination) {
  return seasonalDistance(destination.seasonalWindow?.months) === 0;
}

function seasonalBoost(destination) {
  const window = destination.seasonalWindow;
  if (!window) return 0;

  const distance = seasonalDistance(window.months);
  const rain = destination.forecast?.rainPct;

  const weatherUnsafe =
    state.weatherMode === 'rain' ||
    (Number.isFinite(rain) && rain >= 60);

  if (distance === 0) {
    // 天氣不佳時，不讓不適合雨天的季節景點排在安全選項之前。
    if (weatherUnsafe && Number(destination.rainyFit) < 3) return 0;

    return weatherUnsafe
      ? 1.2
      : (Number(window.priority) || 8);
  }

  // 季節開始前兩個月，給予少量預告加分。
  if (distance <= 2 && !weatherUnsafe) return 0.6;

  return 0;
}

function seasonalDateLabel(destination) {
  const window = destination.seasonalWindow;
  if (!window) return '';

  const active = isSeasonActive(destination);
  const status = active ? '本季正當時' : '季節限定';

  return `
    <div class="season-badge-row">
      <span class="season-badge ${active ? 'is-active' : ''}">
        ✦ ${escapeHTML(status)} · ${escapeHTML(window.badge || '季節亮點')}
      </span>
      <span class="season-window">${escapeHTML(window.rangeText || '')}</span>
    </div>
  `;
}

function orderedDestinations() {
  const records = [...(state.data?.destinations || [])];

  return records
    .filter(destination => {
      if (state.duration === 'two' && !destination.twoDayPlan) return false;

      if (
        state.transport === 'transit' &&
        destination.transitMinutes > 120
      ) return false;

      if (
        state.transport === 'drive' &&
        destination.driveMinutes > 120
      ) return false;

      if (
        state.transport === 'all' &&
        destination.driveMinutes > 120 &&
        destination.transitMinutes > 120
      ) return false;

      return true;
    })
    .sort((a, b) => {
      const aScore =
        tagsScore(a) * 4 +
        weatherScore(a) +
        seasonalBoost(a) +
        Math.max(0, 2 - transportMinutes(a) / 60);

      const bScore =
        tagsScore(b) * 4 +
        weatherScore(b) +
        seasonalBoost(b) +
        Math.max(0, 2 - transportMinutes(b) / 60);

      return bScore - aScore;
    });
}

function rainProbabilityText(destination) {
  const forecast = destination.forecast;

  if (!state.data?.meta?.liveWeather || !forecast) {
    return state.data?.meta?.weatherLoading
      ? '讀取中…'
      : '待確認';
  }

  return Number.isFinite(forecast.rainPct)
    ? `${forecast.rainPct}%`
    : '未提供';
}

function weatherDetailText(destination) {
  const forecast = destination.forecast;

  if (!state.data?.meta?.liveWeather || !forecast) {
    return '尚未取得週末預報';
  }

  const temperature =
    Number.isFinite(forecast.minTemp) &&
    Number.isFinite(forecast.maxTemp)
      ? ` · ${forecast.minTemp}–${forecast.maxTemp}°C`
      : '';

  const dailyRain = forecast.rainByDay || {};
  const sat = Number.isFinite(dailyRain.saturday)
    ? `六 ${dailyRain.saturday}%`
    : '';
  const sun = Number.isFinite(dailyRain.sunday)
    ? `日 ${dailyRain.sunday}%`
    : '';

  const rainByDayText = [sat, sun]
    .filter(Boolean)
    .join('／');

  const condition = forecast.condition || '週末天氣預報';

  return `${condition}${
    rainByDayText ? ` · ${rainByDayText}` : ''
  }${temperature}`;
}

function weatherPill(destination) {
  const live =
    state.data?.meta?.liveWeather &&
    destination.forecast;

  const rain =
    live && Number.isFinite(destination.forecast.rainPct)
      ? destination.forecast.rainPct
      : null;

  const pending = state.data?.meta?.weatherLoading && !live;

  const label = rain === null
    ? (pending
        ? '週末降雨機率讀取中'
        : '週末降雨機率待確認')
    : `週末降雨機率 ${rain}%`;

  return `
    <span
      class="weather-pill ${rain !== null && rain >= 50 ? 'rain' : ''}"
      data-weather-pill="${escapeHTML(destination.id)}"
      title="顯示週六、週日預報中的較高降雨機率">
      <span class="mini-dot"></span>
      ${escapeHTML(label)}
    </span>
  `;
}

  const label = rain !== null && rain >= 50
    ? '留意降雨'
    : (state.weatherMode === 'rain' ? '雨天備案' : '週末天氣');

  return `
    <span class="weather-pill ${rain !== null && rain >= 50 ? 'rain' : ''}"
      data-weather-pill="${escapeHTML(destination.id)}">
      <span class="mini-dot"></span>
      ${escapeHTML(label)}${rain !== null ? ` ${rain}%` : ''}
    </span>
  `;
}

function coverClass(profile) {
  const map = {
    spring: ['cover-spring', '♨'],
    'forest-town': ['cover-forest', '♧'],
    'reservoir-town': ['cover-town', '⌁'],
    'town-lake': ['cover-town', '⌁'],
    'coast-town': ['cover-coast', '≈'],
    'coast-trail': ['cover-coast', '⌁'],
    'coast-river': ['cover-coast', '≈'],
    'mountain-spring': ['cover-mountain', '♨'],
    'rail-town': ['cover-rail', '↗']
  };

  return map[profile] || ['cover-forest', '♧'];
}

function scheduleData(destination, mode) {
  if (mode === 'rain') {
    return destination.rainPlan || destination.oneDayPlan;
  }

  if (mode === 'two') {
    const day = state.twoDayTabs[destination.id] || 'day1';
    return destination.twoDayPlan?.[day] || destination.oneDayPlan;
  }

  return destination.oneDayPlan;
}

function renderTimeline(items) {
  if (!Array.isArray(items) || !items.length) {
    return '<p class="schedule-disclaimer">尚無此類型的行程安排。</p>';
  }

  return `
    <ol class="timeline">
      ${items.map(item => `
        <li>
          <time>${escapeHTML(item[0])}</time>
          <div>
            <strong>${escapeHTML(item[1])}</strong>
            <p>${escapeHTML(item[2])}</p>
          </div>
        </li>
      `).join('')}
    </ol>
  `;
}

function renderSchedule(destination) {
  const mode =
    state.scheduleModes[destination.id] ||
    (
      state.duration === 'two'
        ? 'two'
        : state.weatherMode === 'rain'
          ? 'rain'
          : 'one'
    );

  const activeTab = mode === 'two' ? 'two' : mode;
  const dayTab = state.twoDayTabs[destination.id] || 'day1';
  const items = scheduleData(destination, mode);

  return `
    <div class="schedule-panel">
      <div class="schedule-tabs" role="group" aria-label="切換行程時間表">
        <button
          class="schedule-tab ${activeTab === 'one' ? 'active' : ''}"
          data-action="schedule-mode"
          data-id="${escapeHTML(destination.id)}"
          data-mode="one"
          type="button">
          晴天一日遊
        </button>

        <button
          class="schedule-tab ${activeTab === 'rain' ? 'active' : ''}"
          data-action="schedule-mode"
          data-id="${escapeHTML(destination.id)}"
          data-mode="rain"
          type="button">
          雨天備案
        </button>

        <button
          class="schedule-tab ${activeTab === 'two' ? 'active' : ''}"
          data-action="schedule-mode"
          data-id="${escapeHTML(destination.id)}"
          data-mode="two"
          type="button">
          兩天一夜
        </button>
      </div>

      ${
        mode === 'two'
          ? `
            <div class="schedule-tabs" role="group" aria-label="選擇第幾天">
              <button
                class="schedule-tab ${dayTab === 'day1' ? 'active' : ''}"
                data-action="day-mode"
                data-id="${escapeHTML(destination.id)}"
                data-day="day1"
                type="button">
                Day 1 · 小鎮與住宿
              </button>

              <button
                class="schedule-tab ${dayTab === 'day2' ? 'active' : ''}"
                data-action="day-mode"
                data-id="${escapeHTML(destination.id)}"
                data-day="day2"
                type="button">
                Day 2 · 山林與返程
              </button>
            </div>
          `
          : ''
      }

      ${renderTimeline(items)}

      <div class="schedule-disclaimer">
        時間是規劃範例，不代表店家營業保證；請依預報、交通班次與景點公告調整。
      </div>
    </div>
  `;
}

function renderCard(destination, index) {
  const [cover, icon] = coverClass(destination.profile);
  const isOpen = state.openSchedules.has(destination.id);
  const travel = transportMinutes(destination);

  const transportLabel =
    state.transport === 'transit'
      ? '大眾運輸'
      : state.transport === 'drive'
        ? '開車估計'
        : (
            destination.transitMinutes <= destination.driveMinutes
              ? '大眾運輸估計'
              : '開車估計'
          );

  const selectedMap =
    state.transport === 'transit'
      ? destination.transitMapUrl
      : destination.mapUrl;

  const tagOrder = [
    '海岸風景',
    '季節限定活動',
    '自然景觀',
    '森林步道',
    '特色小鎮',
    '在地美食',
    '溫泉住宿'
  ];

  const displayTags = [...destination.tags]
    .sort((a, b) => tagOrder.indexOf(a) - tagOrder.indexOf(b))
    .slice(0, 4);

  const tagHtml = displayTags
    .map(tag => `<span class="card-tag">${escapeHTML(tag)}</span>`)
    .join('');

  const rankedText =
    state.weatherMode === 'rain'
      ? (destination.rainyFit >= 4 ? '雨備較完整' : '雨天需彈性')
      : (destination.sunnyFit >= 4 ? '戶外體驗佳' : '步調輕鬆');

  const officialLine = destination.officialInfo
    ? `<div class="card-highlights">已匹配官方景點資料：${escapeHTML(destination.officialInfo.name)}</div>`
    : `<div class="card-highlights">${escapeHTML(destination.why)}</div>`;

  const scheduleHtml = isOpen ? renderSchedule(destination) : '';

  return `
    <article class="trip-card" data-card-id="${escapeHTML(destination.id)}">
      <div class="card-cover ${cover}">
        <div class="cover-shape">
          <span class="cover-sun"></span>
          <span class="cover-mountain"></span>
        </div>

        <span class="cover-icon" aria-hidden="true">${icon}</span>
        <span class="cover-index">WEEKEND / ${String(index + 1).padStart(2, '0')}</span>
        ${weatherPill(destination)}
      </div>

      <div class="card-body">
        <div class="card-eyebrow">
          <span>${escapeHTML(destination.area)}</span>
          <span class="card-rank">${escapeHTML(rankedText)}</span>
        </div>

        <h3>${escapeHTML(destination.title)}</h3>

        <p class="card-description">
          ${escapeHTML(destination.description)}
        </p>

        ${officialLine}
        ${seasonalDateLabel(destination)}

        <div class="card-tags">${tagHtml}</div>

        <div class="card-metrics">
          <div class="metric">
            <span class="metric-symbol">◷</span>
            <span>
              <small>${escapeHTML(transportLabel)}</small>
              <strong>約 ${escapeHTML(travel)} 分鐘</strong>
            </span>
          </div>

          <div class="metric">
            <span class="metric-symbol">⌁</span>
            <span>
              <small data-weather-label="${escapeHTML(destination.id)}">
                ${state.data?.meta?.liveWeather && destination.forecast ? '週末天氣' : '天氣連線'}
              </small>
              <strong data-weather-text="${escapeHTML(destination.id)}">
                ${escapeHTML(weatherText(destination))}
              </strong>
            </span>
          </div>
        </div>

        <div class="card-actions">
          <button
            class="card-action primary"
            data-action="toggle"
            data-id="${escapeHTML(destination.id)}"
            type="button">
            ${isOpen ? '收起時間表' : '查看完整行程'}
            <span>${isOpen ? '−' : '+'}</span>
          </button>

          <a
            class="card-action"
            href="${escapeHTML(selectedMap)}"
            target="_blank"
            rel="noreferrer">
            地圖導航 ↗
          </a>
        </div>
      </div>

      ${scheduleHtml}
    </article>
  `;
}

function renderRecommendations() {
  const grid = $('#recommend-grid');
  const all = orderedDestinations();
  const list = all.slice(0, 9);

  $('#results-count').textContent = `目前顯示 ${list.length} 個提案`;

  if (!list.length) {
    grid.innerHTML = `
      <div class="empty-card">
        這組篩選沒有符合的行程，試試放寬交通或行程長度。
      </div>
    `;
    return;
  }

  grid.innerHTML = list.map(renderCard).join('');

  grid.querySelectorAll('[data-action]').forEach(button => {
    button.addEventListener('click', onCardAction);
  });
}

function onCardAction(event) {
  const button = event.currentTarget;
  const id = button.dataset.id;
  const action = button.dataset.action;

  if (action === 'toggle') {
    if (state.openSchedules.has(id)) {
      state.openSchedules.delete(id);
    } else {
      state.openSchedules.add(id);
    }
  } else if (action === 'schedule-mode') {
    state.scheduleModes[id] = button.dataset.mode;
    state.openSchedules.add(id);
  } else if (action === 'day-mode') {
    state.twoDayTabs[id] = button.dataset.day;
    state.scheduleModes[id] = 'two';
    state.openSchedules.add(id);
  }

  renderRecommendations();
}

function renderEvents() {
  const grid = $('#event-grid');
  const highlights = state.data?.seasonalHighlights || [];

  const todayParts = taipeiDateParts();
  const today =
    `${todayParts.year}-${String(todayParts.month).padStart(2, '0')}-${String(todayParts.day).padStart(2, '0')}`;

  const cards = [];

  // 有明確日期的活動，只顯示尚未結束或正在舉行的活動。
  for (const item of highlights) {
    if (item.startDate && item.endDate) {
      if (today <= item.endDate) {
        const active = today >= item.startDate;

        cards.push({
          ...item,
          badge: active ? '活動進行中' : '即將登場',
          sort: active
            ? -1
            : Math.max(
                0,
                Math.ceil(
                  (
                    new Date(`${item.startDate}T00:00:00+08:00`) -
                    new Date(`${today}T00:00:00+08:00`)
                  ) / 86400000
                )
              )
        });
      }

      continue;
    }

    const distance = seasonalDistance(item.months);

    if (distance <= 2) {
      cards.push({
        ...item,
        badge: distance === 0 ? '本季正當時' : '下一季提醒',
        sort: distance
      });
    }
  }

  cards.sort((a, b) => a.sort - b.sort);

  if (!cards.length) {
    grid.innerHTML = `
      <div class="event-empty">
        <span class="event-empty-icon">✳</span>
        <strong>下一波季節景色正在準備中</strong>

        <p>
          目前沒有已確認日期且正在舉行的活動。
          季節景點的花況、潮汐與步道狀態，請以管理單位公告為準。
        </p>

        <p>
          <a
            href="https://media.taiwan.net.tw/zh-tw/portal/home/opendata"
            target="_blank"
            rel="noreferrer">
            交通部觀光署活動資料 ↗
          </a>

          <a
            href="https://www.necoast-nsa.gov.tw/"
            target="_blank"
            rel="noreferrer">
            東北角及宜蘭海岸管理處 ↗
          </a>
        </p>
      </div>
    `;
    return;
  }

  grid.innerHTML = cards.slice(0, 3).map(item => `
    <article class="event-card">
      <div class="event-date">
        <small>${escapeHTML(item.badge)}</small>
        <strong>${escapeHTML(item.dateText || '')}</strong>
      </div>

      <div class="event-info">
        <span class="event-kicker">
          ${escapeHTML(item.area || '北部季節推薦')}
        </span>

        <h3>${escapeHTML(item.title)}</h3>

        <p>${escapeHTML(item.description)}</p>

        <a
          href="${escapeHTML(item.url)}"
          target="_blank"
          rel="noreferrer">
          查看官方資訊與注意事項 ↗
        </a>
      </div>
    </article>
  `).join('');
}

function renderNearby() {
  const section = $('#official-places-section');
  const list = $('#nearby-list');
  const places = state.data?.nearbyAttractions || [];

  if (!state.data?.meta?.liveAttractions || !places.length) {
    section.hidden = true;
    return;
  }

  section.hidden = false;

  list.innerHTML = places.slice(0, 9).map(item => {
    const map =
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${item.name} ${item.address || ''}`)}`;

    return `
      <article class="nearby-item">
        <strong>${escapeHTML(item.name)}</strong>

        <p>
          ${escapeHTML(
            [item.city, item.address].filter(Boolean).join(' · ') ||
            '地址資料請開啟官方資訊確認'
          )}
        </p>

        <a
          href="${escapeHTML(
            item.website && /^https?:\/\//i.test(item.website)
              ? item.website
              : map
          )}"
          target="_blank"
          rel="noreferrer">
          查看景點資訊 ↗
        </a>
      </article>
    `;
  }).join('');
}

function setStatusDot(container, type, text) {
  container.innerHTML =
    `<span class="status-dot ${type}"></span> ${escapeHTML(text)}`;
}

function renderStatus() {
  const meta = state.data?.meta || {};

  $('#weekend-label').textContent =
    formatDateRange(state.data?.weekend);

  const weatherSummary = $('#weather-summary');

  if (meta.liveWeather) {
    const cities = Object.values(state.data.weatherByCity || {});

    const rainy = cities.filter(city =>
      Number.isFinite(city.rainPct) && city.rainPct >= 50
    ).length;

    setStatusDot(
      weatherSummary,
      rainy ? 'warning' : '',
      `Open-Meteo 天氣已讀取 · ${
        rainy
          ? `${rainy} 個區域需留意降雨`
          : '週末預報已更新'
      }`
    );
  } else if (meta.weatherLoading) {
    setStatusDot(
      weatherSummary,
      'muted',
      '景點已載入 · 正在更新週末天氣'
    );
  } else {
    setStatusDot(
      weatherSummary,
      'muted',
      '天氣服務暫時無法連線 · 顯示景點清單'
    );
  }

  const mode = $('#data-mode');

  if (meta.liveWeather) {
    setStatusDot(mode, '', '天氣已連線 · 景點使用內建清單');
  } else if (meta.weatherLoading) {
    setStatusDot(mode, 'muted', '景點已載入 · 天氣同步中');
  } else {
    setStatusDot(mode, 'muted', '離線備援模式');
  }

  $('#weather-status').textContent =
    meta.weatherStatus || '尚未取得天氣資料';

  $('#attractions-status').textContent =
    meta.attractionsStatus || '使用內建北部景點清單';

  $('#events-status').textContent =
    meta.eventsStatus || '近期活動請查官方公告';

  $('#last-updated').textContent =
    formatUpdatedAt(meta.lastSuccessAt);
}

function showToast(text) {
  const toast = $('#toast');

  toast.textContent = text;
  toast.classList.add('show');

  clearTimeout(state.toastTimer);

  state.toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 2800);
}

function taipeiDateParts() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date()).reduce((result, part) => {
    result[part.type] = part.value;
    return result;
  }, {});

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day)
  };
}

function upcomingWeekendDates() {
  const { year, month, day } = taipeiDateParts();

  const today = new Date(Date.UTC(year, month - 1, day));
  const weekday = today.getUTCDay();

  let offset = (6 - weekday + 7) % 7;

  if (weekday === 0) offset = 6;

  const saturday = new Date(today);
  saturday.setUTCDate(today.getUTCDate() + offset);

  const sunday = new Date(saturday);
  sunday.setUTCDate(saturday.getUTCDate() + 1);

  const fmt = d =>
    `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;

  return {
    saturday: fmt(saturday),
    sunday: fmt(sunday)
  };
}

const WEATHER_POINTS = {
  'wulai': [24.865, 121.550],
  'sanxia-manyuanyuan': [24.934, 121.369],
  'daxi-shimen': [24.885, 121.287],
  'beipu-e-mei': [24.697, 121.058],
  'jinshan-northcoast': [25.220, 121.639],
  'yangmingshan-beitou': [25.155, 121.547],
  'nanzhuang-penglai': [24.600, 120.998],
  'keelung-heping': [25.130, 121.740],
  'pingxi-line': [25.025, 121.740],
  'caoling-silvergrass': [25.016, 121.945],
  'laomei-greenreef': [25.289, 121.561],
  'bitou-longdong': [25.128, 121.918],
  'bali-leftbank': [25.157, 121.433]
};

function weatherCodeText(code) {
  const labels = {
    0: '晴朗',
    1: '大致晴朗',
    2: '局部多雲',
    3: '陰天',
    45: '有霧',
    48: '有霧',
    51: '毛毛雨',
    53: '毛毛雨',
    55: '毛毛雨',
    56: '凍雨',
    57: '凍雨',
    61: '小雨',
    63: '中雨',
    65: '大雨',
    66: '凍雨',
    67: '凍雨',
    71: '降雪',
    73: '降雪',
    75: '降雪',
    77: '雪粒',
    80: '短暫陣雨',
    81: '陣雨',
    82: '強陣雨',
    85: '陣雪',
    86: '陣雪',
    95: '雷雨',
    96: '雷雨',
    99: '強雷雨'
  };

  return labels[Number(code)] || '天氣狀況請留意預報';
}

async function fetchWithTimeout(url, timeoutMs = 8000) {
  const controller = new AbortController();

  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      cache: 'no-store',
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

function updateWeatherCards() {
  for (const destination of state.data?.destinations || []) {
    const pill = document.querySelector(
      `[data-weather-pill="${destination.id}"]`
    );

    const label = document.querySelector(
      `[data-weather-label="${destination.id}"]`
    );

    const text = document.querySelector(
      `[data-weather-text="${destination.id}"]`
    );

    if (!pill || !label || !text) continue;

    const forecast = destination.forecast;

    if (!forecast) {
      label.textContent = '天氣連線';
      text.textContent = '天氣暫時無法取得';

      pill.className =
        `weather-pill ${state.weatherMode === 'rain' ? 'rain' : ''}`;

      pill.innerHTML =
        '<span class="mini-dot"></span>天氣待確認';

      continue;
    }

    const rain = Number.isFinite(forecast.rainPct)
      ? forecast.rainPct
      : null;

    const rainy = rain !== null && rain >= 50;

    const pillLabel = rainy
      ? '留意降雨'
      : (state.weatherMode === 'rain' ? '雨天備案' : '週末天氣');

    label.textContent = '週末天氣';

    const tempText =
      Number.isFinite(forecast.minTemp) &&
      Number.isFinite(forecast.maxTemp)
        ? ` · ${forecast.minTemp}–${forecast.maxTemp}°C`
        : '';

    text.textContent =
      `${forecast.condition || '週末預報'}` +
      `${rain !== null ? ` · 降雨 ${rain}%` : ''}` +
      tempText;

    pill.className = `weather-pill ${rainy ? 'rain' : ''}`;

    pill.innerHTML =
      `<span class="mini-dot"></span>${escapeHTML(pillLabel)}` +
      `${rain !== null ? ` ${rain}%` : ''}`;
  }
}

async function fetchWeekendForecast(destination, weekend) {
  const coords = WEATHER_POINTS[destination.id];

  if (!coords) return null;

  const url = new URL('https://api.open-meteo.com/v1/forecast');

  url.searchParams.set('latitude', String(coords[0]));
  url.searchParams.set('longitude', String(coords[1]));

  url.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
  );

  url.searchParams.set('timezone', 'Asia/Taipei');
  url.searchParams.set('forecast_days', '10');

  const response = await fetchWithTimeout(url.toString(), 8000);

  if (!response.ok) {
    throw new Error(`天氣服務回應 ${response.status}`);
  }

  const json = await response.json();
  const daily = json.daily || {};
  const dates = daily.time || [];

  const satIndex = dates.indexOf(weekend.saturday);
  const sunIndex = dates.indexOf(weekend.sunday);

  const indexes = [satIndex, sunIndex].filter(i => i >= 0);

  if (!indexes.length) return null;

  const weatherLabels = indexes.map(i =>
    `${i === satIndex ? '六' : '日'}：${weatherCodeText(daily.weather_code?.[i])}`
  );

  const rainValues = indexes
    .map(i => daily.precipitation_probability_max?.[i])
    .filter(v =>
      v !== null &&
      v !== undefined &&
      Number.isFinite(Number(v))
    )
    .map(Number);

  const mins = indexes
    .map(i => daily.temperature_2m_min?.[i])
    .filter(v =>
      v !== null &&
      v !== undefined &&
      Number.isFinite(Number(v))
    )
    .map(Number);

  const maxs = indexes
    .map(i => daily.temperature_2m_max?.[i])
    .filter(v =>
      v !== null &&
      v !== undefined &&
      Number.isFinite(Number(v))
    )
    .map(Number);

  return {
    condition: weatherLabels.join('；'),
    rainPct: rainValues.length ? Math.max(...rainValues) : null,
    minTemp: mins.length ? Math.round(Math.min(...mins)) : null,
    maxTemp: maxs.length ? Math.round(Math.max(...maxs)) : null,
    forecastWindow: `${weekend.saturday} 至 ${weekend.sunday}`,
    source: 'Open-Meteo'
  };
}

async function loadData({ silent = false } = {}) {
  const button = $('#reload-button');
  const firstLoad = !state.data;

  if (!silent) {
    button.disabled = true;
    button.innerHTML = '<span aria-hidden="true">↻</span> 讀取中';
  }

  try {
    // 先載入內建景點，確保天氣服務較慢時仍可正常使用網站。
    const response = await fetchWithTimeout('./seed.json?v=3', 8000);

    if (!response.ok) {
      throw new Error(
        '內建景點資料無法讀取，請確認已上傳 seed.json'
      );
    }

    const seed = await response.json();
    const weekend = upcomingWeekendDates();

    const previousSchedules = state.data?.destinations || [];

    const destinations = seed.destinations.map(destination => {
      const previous = previousSchedules.find(
        item => item.id === destination.id
      );

      return {
        ...destination,

        forecast: previous?.forecast || null,

        mapUrl:
          `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent('板橋')}` +
          `&destination=${encodeURIComponent(`${destination.title} ${destination.area}`)}` +
          `&travelmode=driving`,

        transitMapUrl:
          `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent('板橋車站')}` +
          `&destination=${encodeURIComponent(`${destination.title} ${destination.area}`)}` +
          `&travelmode=transit`
      };
    });

    state.data = {
      origin: seed.origin,
      interests: seed.interests,
      destinations,
      events: [],
      nearbyAttractions: [],
      weatherByCity: {},
      weekend,

      meta: {
        liveWeather: destinations.some(item => item.forecast),
        weatherLoading: true,
        liveAttractions: false,

        lastSuccessAt: state.data?.meta?.lastSuccessAt || null,

        weatherStatus:
          '景點已載入，正在查詢 Open-Meteo 週末預報…',

        attractionsStatus:
          '使用內建北部景點清單，未自動同步最新景點資料',

        eventsStatus:
          '近期活動請透過官方入口確認',

        tourismSource: '內建景點清單',
        weatherSource: 'Open-Meteo'
      }
    };

    renderStatus();
    renderEvents();
    renderNearby();

    if (firstLoad) {
      renderRecommendations();
    }

    const results = await Promise.allSettled(
      destinations.map(destination =>
        fetchWeekendForecast(destination, weekend)
      )
    );

    let successCount = 0;
    const weatherByCity = {};

    results.forEach((result, index) => {
      if (result.status === 'fulfilled' && result.value) {
        destinations[index].forecast = result.value;

        weatherByCity[destinations[index].city] =
          result.value;

        successCount += 1;
      }
    });

    const updatedAt = new Date().toISOString();

    state.data.weatherByCity = weatherByCity;

    state.data.meta = {
      ...state.data.meta,

      liveWeather: successCount > 0,
      weatherLoading: false,

      lastSuccessAt: successCount > 0
        ? updatedAt
        : state.data.meta.lastSuccessAt,

      weatherStatus: successCount > 0
        ? `${successCount}/${destinations.length} 個推薦區域已取得週末預報（Open-Meteo）`
        : '天氣服務暫時無法連線，仍可使用內建景點清單',

      weatherSource: 'Open-Meteo'
    };

    renderStatus();

    // 只更新天氣文字，不重新繪製整個卡片區，避免畫面閃動。
    updateWeatherCards();

    if (!silent) {
      showToast(
        successCount
          ? '已更新週末天氣'
          : '景點已載入，天氣服務暫時無法連線'
      );
    }

  } catch (error) {
    if (!state.data) {
      $('#recommend-grid').innerHTML = `
        <div class="empty-card">
          ${escapeHTML(
            error.message ||
            '暫時無法載入景點資料。請確認網站檔案是否完整上傳。'
          )}
        </div>
      `;
    } else {
      state.data.meta.weatherLoading = false;

      state.data.meta.weatherStatus =
        error.message || '資料更新失敗，保留上次顯示內容';

      renderStatus();
    }

    if (!silent) {
      showToast(error.message || '更新失敗，已保留目前畫面');
    }

  } finally {
    button.disabled = false;
    button.innerHTML = '<span aria-hidden="true">↻</span> 更新畫面';
  }
}

function bindFilters() {
  $$('.weather-option').forEach(button => {
    button.addEventListener('click', () => {
      state.weatherMode = button.dataset.weather;

      $$('.weather-option').forEach(item => {
        item.classList.toggle('active', item === button);
      });

      state.openSchedules.clear();
      renderRecommendations();
    });
  });

  $$('#duration-filter button').forEach(button => {
    button.addEventListener('click', () => {
      state.duration = button.dataset.duration;

      $$('#duration-filter button').forEach(item => {
        item.classList.toggle('selected', item === button);
      });

      renderRecommendations();
    });
  });

  $$('#transport-filter button').forEach(button => {
    button.addEventListener('click', () => {
      state.transport = button.dataset.transport;

      $$('#transport-filter button').forEach(item => {
        item.classList.toggle('selected', item === button);
      });

      renderRecommendations();
    });
  });

  $$('#interest-filter button').forEach(button => {
    button.addEventListener('click', () => {
      const tag = button.dataset.tag;

      if (state.tags.has(tag)) {
        state.tags.delete(tag);
      } else {
        state.tags.add(tag);
      }

      button.classList.toggle('active', state.tags.has(tag));

      renderRecommendations();
    });
  });

  $('#reload-button').addEventListener('click', () => loadData());
}

bindFilters();
loadData({ silent: true });
