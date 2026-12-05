/* 週末去走走｜GitHub Pages 版
   先顯示景點，再背景載入 Open-Meteo 天氣。
   天氣 API 或照片失敗不會讓頁面永久停在載入中。
*/
(() => {
  'use strict';

  const state = {
    data: null,
    weatherMode: 'sun',
    duration: 'all',
    transport: 'all',
    tags: new Set([
      '自然景觀', '森林步道', '特色小鎮', '在地美食',
      '溫泉住宿', '季節限定活動', '海岸風景'
    ]),
    openSchedules: new Set(),
    scheduleModes: {},
    twoDayTabs: {},
    isLoading: false,
    toastTimer: null
  };

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const $$ = (selector, root = document) =>
    [...root.querySelectorAll(selector)];

  const setText = (selector, value) => {
    const el = $(selector);
    if (el) el.textContent = value == null ? '' : String(value);
  };

  const esc = value =>
    String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char]));

  // 真實景點照片及來源
  const PHOTOS = {
    'wulai': {
      src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Wulai%20hot%20spring%20village.JPG?width=1200',
      alt: '新北烏來溫泉聚落與河谷',
      credit: 'Wikimedia Commons',
      source: 'https://commons.wikimedia.org/wiki/File:Wulai_hot_spring_village.JPG'
    },
    'sanxia-manyuanyuan': {
      src: 'https://obs.line-scdn.net/0hxcOMwXr8J0xyNDD151NYG0tiKz1BRiFEC0w_fl5keSlbAnwaRgZpNlJkeXpDVGBKG046KlJjfC9YVGIYSgc',
      alt: '三峽滿月圓森林步道',
      credit: 'LINE 熱點',
      source: 'https://spot.line.me/article/SPOT-a68c32eb-d22a-34a3-954d-e2bcc3ab29ac'
    },
    'daxi-shimen': {
      src: 'https://backend.cyclingtime.com/assets/uploads/document/2025/07/13410/images/1.jpeg',
      alt: '桃園石門水庫湖面與青山',
      credit: '單車時代',
      source: 'https://cyclingtime.com/tw/documents/13410.html'
    },
    'beipu-e-mei': {
      src: 'https://photo.settour.com.tw/900x600/https%3A%2F%2Fwww.settour.com.tw%2Fss_img%2FGRT%2F0000%2F0069%2F55%2Fori_72216008.jpg',
      alt: '新竹峨眉湖湖景與山巒',
      credit: '東南旅遊',
      source: 'https://trip.settour.com.tw/taiwan/product/GRT0000006955'
    },
    'jinshan-northcoast': {
      src: 'https://jbltravel.com.tw/upload/Must-Visit%20North%20Coast%20Attractions/%E9%87%91%E5%B1%B1%E8%80%81%E8%A1%97/%E9%87%91%E5%B1%B1%E8%80%81%E8%A1%97%E8%A1%97%E6%99%AF3.jpg',
      alt: '新北金山老街街景',
      credit: '青春山海線',
      source: 'https://jbltravel.com.tw/'
    },
    'yangmingshan-beitou': {
      src: 'https://images.musement.com/cover/0165/12/thumb_16411252_cover_header.jpg',
      alt: '北投與陽明山景觀',
      credit: 'Musement',
      source: 'https://www.musement.com/us/taipei/full-day-beitou-and-yangmingshan-guided-tour-from-taipei-450520/'
    },
    'nanzhuang-penglai': {
      src: 'https://travelblog.tw/wp-content/uploads/2025/05/20250518212401_0_8db67b-768x499.jpg',
      alt: '苗栗南庄蓬萊溪步道與溪谷',
      credit: '小潔趴趴走',
      source: 'https://travelblog.tw/fish-trail/'
    },
    'keelung-heping': {
      src: 'https://klctb-ws.klcg.gov.tw/001/Upload/449/relpic/12489/17209/201a1ea8-8314-465a-87bf-c2526f893e28.jpg',
      alt: '基隆和平島公園海岸地景',
      credit: '基隆市政府觀光及城市行銷處',
      source: 'https://klctb.klcg.gov.tw/News_Content.aspx?n=7488&s=17209'
    },
    'pingxi-line': {
      src: 'https://newtaipei.travel/content/images/attractions/45655/640x480_attractions-image-pqd-kldktegmf1s0r5saww.jpg',
      alt: '新北平溪線小鎮鐵道',
      credit: '新北市觀光旅遊網',
      source: 'https://newtaipei.travel/zh-tw/regional/sightseeing/12'
    },
    'caoling-silvergrass': {
      src: 'https://jp.taiwan.net.tw/att/1/big_scenic_spots/pic_R114_6.jpg',
      alt: '草嶺古道芒花坡地與觀景亭',
      credit: '交通部觀光署',
      source: 'https://jp.taiwan.net.tw/m1.aspx?id=740&sNo=0003016'
    },
    'laomei-greenreef': {
      src: 'https://images.squarespace-cdn.com/content/v1/5438e2c6e4b0b18459a8ca06/1528302029825-V6RX122NLXPK6SNLOXZ0/GTJ-2018-0607-7.jpg?format=1500w',
      alt: '新北石門老梅綠石槽春季海岸',
      credit: 'Josh Ellis Photography',
      source: 'https://www.goteamjosh.com/blog/laomei'
    },
    'bitou-longdong': {
      src: 'https://newtaipei.travel/content/images/attractions/25789/1920x1080_attractions-image-wx1-2qmeq0eautfqwhppxq.jpg',
      alt: '鼻頭角與龍洞灣海岸',
      credit: '新北市觀光旅遊網',
      source: 'https://newtaipei.travel/zh-tw/attractions/detail/402713'
    },
    'bali-leftbank': {
      src: 'https://newtaipei.travel/image/37858/?r=1618885478121',
      alt: '新北八里左岸河岸景觀',
      credit: '新北市觀光旅遊網',
      source: 'https://newtaipei.travel/en/attractions/detail/403299'
    }
  };

  const COVER = {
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

  // 日期及週末計算
  function taipeiParts() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Taipei',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date()).reduce((out, part) => {
      out[part.type] = part.value;
      return out;
    }, {});
  }

  function weekendDates() {
    const p = taipeiParts();
    const today = new Date(Date.UTC(+p.year, +p.month - 1, +p.day));
    const weekday = today.getUTCDay();

    let offset = (6 - weekday + 7) % 7;
    if (weekday === 0) offset = 6;

    const saturday = new Date(today);
    saturday.setUTCDate(today.getUTCDate() + offset);

    const sunday = new Date(saturday);
    sunday.setUTCDate(saturday.getUTCDate() + 1);

    const fmt = date =>
      `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;

    return {
      saturday: fmt(saturday),
      sunday: fmt(sunday)
    };
  }

  function dateRange(weekend) {
    if (!weekend?.saturday || !weekend?.sunday) {
      return '為下一個週末找靈感';
    }

    const shortDate = value => {
      const parts = value.split('-');
      return `${Number(parts[1])}/${Number(parts[2])}`;
    };

    return `週末提案 · ${shortDate(weekend.saturday)}（六）— ${shortDate(weekend.sunday)}（日）`;
  }

  function updatedAt(value) {
    if (!value) return '尚無同步紀錄';

    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '尚無同步紀錄';

    const p = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Taipei',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(date).reduce((out, part) => {
      out[part.type] = part.value;
      return out;
    }, {});

    return `${p.year}/${p.month}/${p.day} ${p.hour}:${p.minute}`;
  }

  // 推薦排序
  function travelMinutes(destination) {
    const drive = Number(destination.driveMinutes) || 999;
    const transit = Number(destination.transitMinutes) || 999;

    if (state.transport === 'drive') return drive;
    if (state.transport === 'transit') return transit;

    return Math.min(drive, transit);
  }

  function tagsScore(destination) {
    const tags = Array.isArray(destination.tags) ? destination.tags : [];
    const overlap = tags.filter(tag => state.tags.has(tag)).length;

    return state.tags.size ? overlap / state.tags.size : 0;
  }

  function weatherScore(destination) {
    const forecast = destination.forecast;
    const rain = forecast && Number.isFinite(forecast.rainPct)
      ? forecast.rainPct
      : null;

    let score = Number(
      state.weatherMode === 'rain'
        ? destination.rainyFit
        : destination.sunnyFit
    ) || 0;

    if (rain !== null) {
      if (state.weatherMode === 'rain' && rain >= 50) score += 1.2;
      if (state.weatherMode === 'sun' && rain >= 60) score -= 1.8;
      if (state.weatherMode === 'sun' && rain <= 25) score += 0.5;
    }

    return score;
  }

  function currentMonth() {
    const saturday = state.data?.weekend?.saturday;
    return saturday ? Number(saturday.slice(5, 7)) : new Date().getMonth() + 1;
  }

  function seasonDistance(months) {
    if (!Array.isArray(months) || !months.length) return Infinity;

    const month = currentMonth();

    if (months.some(value => Number(value) === month)) return 0;

    return Math.min(
      ...months.map(value => ((Number(value) - month + 12) % 12) || 12)
    );
  }

  function seasonBoost(destination) {
    const window = destination.seasonalWindow;
    if (!window) return 0;

    const distance = seasonDistance(window.months);
    const rain = destination.forecast?.rainPct;

    const weatherUnsafe =
      state.weatherMode === 'rain' ||
      (Number.isFinite(rain) && rain >= 60);

    if (distance === 0) {
      if (weatherUnsafe && Number(destination.rainyFit) < 3) return 0;
      return weatherUnsafe ? 1.2 : (Number(window.priority) || 8);
    }

    return (distance <= 2 && !weatherUnsafe) ? 0.6 : 0;
  }

  function seasonLabel(destination) {
    const window = destination.seasonalWindow;
    if (!window) return '';

    const active = seasonDistance(window.months) === 0;

    return `
      <div class="season-badge-row">
        <span class="season-badge ${active ? 'is-active' : ''}">
          ✦ ${active ? '本季正當時' : '季節限定'} · ${esc(window.badge || '季節亮點')}
        </span>
        <span class="season-window">${esc(window.rangeText || '')}</span>
      </div>
    `;
  }

  function filteredDestinations() {
    const all = Array.isArray(state.data?.destinations)
      ? [...state.data.destinations]
      : [];

    return all.filter(destination => {
      const drive = Number(destination.driveMinutes) || 999;
      const transit = Number(destination.transitMinutes) || 999;

      if (state.duration === 'two' && !destination.twoDayPlan) return false;
      if (state.transport === 'drive' && drive > 120) return false;
      if (state.transport === 'transit' && transit > 120) return false;
      if (state.transport === 'all' && drive > 120 && transit > 120) return false;
      if (state.duration === 'one' && !Array.isArray(destination.oneDayPlan)) return false;

      return true;
    }).sort((a, b) => {
      const score = destination =>
        tagsScore(destination) * 4 +
        weatherScore(destination) +
        seasonBoost(destination) +
        Math.max(0, 2 - travelMinutes(destination) / 60);

      return score(b) - score(a);
    });
  }

  // 明確顯示週末降雨機率，避免只出現難以理解的「天氣 22%」。
  function rainText(destination) {
    const forecast = destination.forecast;

    if (!state.data?.meta?.liveWeather || !forecast) {
      return state.data?.meta?.weatherLoading ? '讀取中…' : '待確認';
    }

    return Number.isFinite(forecast.rainPct)
      ? `${forecast.rainPct}%`
      : '未提供';
  }

  function weatherDetail(destination) {
    const forecast = destination.forecast;

    if (!state.data?.meta?.liveWeather || !forecast) {
      return '尚未取得週末預報';
    }

    const byDay = forecast.rainByDay || {};

    const saturday = Number.isFinite(byDay.saturday)
      ? `六 ${byDay.saturday}%`
      : '';

    const sunday = Number.isFinite(byDay.sunday)
      ? `日 ${byDay.sunday}%`
      : '';

    const rain = [saturday, sunday].filter(Boolean).join('／');

    const temperature =
      Number.isFinite(forecast.minTemp) &&
      Number.isFinite(forecast.maxTemp)
        ? ` · ${forecast.minTemp}–${forecast.maxTemp}°C`
        : '';

    return `${forecast.condition || '週末預報'}${rain ? ` · 降雨機率 ${rain}` : ''}${temperature}`;
  }

  function weatherPill(destination) {
    const live = state.data?.meta?.liveWeather && destination.forecast;

    const rain = live && Number.isFinite(destination.forecast.rainPct)
      ? destination.forecast.rainPct
      : null;

    const pending = state.data?.meta?.weatherLoading && !live;

    const label = rain === null
      ? (pending ? '週末降雨機率讀取中' : '週末降雨機率待確認')
      : `週末降雨機率 ${rain}%`;

    return `
      <span class="weather-pill ${rain !== null && rain >= 50 ? 'rain' : ''}"
            data-weather-pill="${esc(destination.id)}"
            title="週六與週日預報中的較高降雨機率">
        <span class="mini-dot"></span>${esc(label)}
      </span>
    `;
  }

  // 照片載入失敗時退回簡潔底色，不顯示破圖圖示。
  function bindPhotoFallbacks(root) {
    $$('.cover-photo', root).forEach(image => {
      const cover = image.closest('.card-cover');
      if (!cover) return;

      let handled = false;

      const fallback = () => {
        if (handled) return;
        handled = true;

        cover.classList.add('photo-fallback');
        image.remove();

        const icon = $('.cover-fallback-icon', cover);
        if (icon) icon.hidden = false;

        const credit = $('.photo-credit', cover);
        if (credit) credit.textContent = '照片暫時無法載入';
      };

      image.addEventListener('error', fallback, { once: true });
      image.addEventListener('load', () => image.classList.add('is-loaded'), { once: true });

      if (image.complete) {
        if (image.naturalWidth > 0) image.classList.add('is-loaded');
        else fallback();
      }
    });
  }

  // 行程時間表
  function timeline(items) {
    if (!Array.isArray(items) || !items.length) {
      return '<p class="schedule-disclaimer">尚無此類型的行程安排。</p>';
    }

    return `
      <ol class="timeline">
        ${items.map(item => `
          <li>
            <time>${esc(item[0])}</time>
            <div>
              <strong>${esc(item[1])}</strong>
              <p>${esc(item[2])}</p>
            </div>
          </li>
        `).join('')}
      </ol>
    `;
  }

  function scheduleFor(destination, mode) {
    if (mode === 'rain') {
      return destination.rainPlan || destination.oneDayPlan;
    }

    if (mode === 'two') {
      const day = state.twoDayTabs[destination.id] || 'day1';
      return destination.twoDayPlan?.[day] || destination.oneDayPlan;
    }

    return destination.oneDayPlan;
  }

  function scheduleHTML(destination) {
    const defaultMode = state.duration === 'two'
      ? 'two'
      : state.weatherMode === 'rain'
        ? 'rain'
        : 'one';

    const mode = state.scheduleModes[destination.id] || defaultMode;
    const day = state.twoDayTabs[destination.id] || 'day1';
    const active = mode === 'two' ? 'two' : mode;

    return `
      <div class="schedule-panel">
        <div class="schedule-tabs" role="group" aria-label="切換行程時間表">
          <button class="schedule-tab ${active === 'one' ? 'active' : ''}"
                  data-action="schedule-mode" data-id="${esc(destination.id)}"
                  data-mode="one" type="button">晴天一日遊</button>
          <button class="schedule-tab ${active === 'rain' ? 'active' : ''}"
                  data-action="schedule-mode" data-id="${esc(destination.id)}"
                  data-mode="rain" type="button">雨天備案</button>
          <button class="schedule-tab ${active === 'two' ? 'active' : ''}"
                  data-action="schedule-mode" data-id="${esc(destination.id)}"
                  data-mode="two" type="button">兩天一夜</button>
        </div>

        ${mode === 'two' ? `
          <div class="schedule-tabs" role="group" aria-label="選擇第幾天">
            <button class="schedule-tab ${day === 'day1' ? 'active' : ''}"
                    data-action="day-mode" data-id="${esc(destination.id)}"
                    data-day="day1" type="button">Day 1 · 小鎮與住宿</button>
            <button class="schedule-tab ${day === 'day2' ? 'active' : ''}"
                    data-action="day-mode" data-id="${esc(destination.id)}"
                    data-day="day2" type="button">Day 2 · 景點與返程</button>
          </div>
        ` : ''}

        ${timeline(scheduleFor(destination, mode))}

        <div class="schedule-disclaimer">
          時間為規劃範例，出發前請確認天氣、交通班次及景點公告。
        </div>
      </div>
    `;
  }

  function renderCard(destination, index) {
    const [cover, icon] = COVER[destination.profile] || ['cover-forest', '♧'];
    const photo = PHOTOS[destination.id] || null;
    const opened = state.openSchedules.has(destination.id);
    const travel = travelMinutes(destination);

    const transportLabel = state.transport === 'drive'
      ? '開車估計'
      : state.transport === 'transit'
        ? '大眾運輸'
        : Number(destination.transitMinutes) <= Number(destination.driveMinutes)
          ? '大眾運輸估計'
          : '開車估計';

    const map = state.transport === 'transit'
      ? destination.transitMapUrl
      : destination.mapUrl;

    const tagOrder = [
      '海岸風景', '季節限定活動', '自然景觀',
      '森林步道', '特色小鎮', '在地美食', '溫泉住宿'
    ];

    const tags = Array.isArray(destination.tags) ? destination.tags : [];

    const tagHTML = [...tags]
      .sort((a, b) => {
        const ai = tagOrder.indexOf(a) < 0 ? 999 : tagOrder.indexOf(a);
        const bi = tagOrder.indexOf(b) < 0 ? 999 : tagOrder.indexOf(b);
        return ai - bi;
      })
      .slice(0, 4)
      .map(tag => `<span class="card-tag">${esc(tag)}</span>`)
      .join('');

    const rank = state.weatherMode === 'rain'
      ? (Number(destination.rainyFit) >= 4 ? '雨備較完整' : '雨天需彈性')
      : (Number(destination.sunnyFit) >= 4 ? '戶外體驗佳' : '步調輕鬆');

    const highlight = destination.officialInfo?.name
      ? `已匹配官方景點資料：${destination.officialInfo.name}`
      : (destination.why || destination.seasonal || '依照交通時間與家人偏好推薦。');

    const imageHTML = photo
      ? `<img class="cover-photo"
               src="${esc(photo.src)}"
               alt="${esc(photo.alt)}"
               loading="lazy"
               decoding="async"
               referrerpolicy="no-referrer">`
      : '';

    const creditHTML = photo
      ? `<a class="photo-credit" href="${esc(photo.source)}"
            target="_blank" rel="noopener noreferrer"
            aria-label="照片來源：${esc(photo.credit)}">
            照片：${esc(photo.credit)} ↗
         </a>`
      : '<span class="photo-credit">景點照片</span>';

    return `
      <article class="trip-card" data-card-id="${esc(destination.id)}">
        <div class="card-cover photo-cover ${cover} ${photo ? '' : 'photo-fallback'}">
          ${imageHTML}
          <span class="cover-fallback-icon" ${photo ? 'hidden' : ''} aria-hidden="true">${icon}</span>
          <span class="cover-index">WEEKEND / ${String(index + 1).padStart(2, '0')}</span>
          ${weatherPill(destination)}
          ${creditHTML}
        </div>

        <div class="card-body">
          <div class="card-eyebrow">
            <span>${esc(destination.area || destination.city || '北部景點')}</span>
            <span class="card-rank">${esc(rank)}</span>
          </div>

          <h3>${esc(destination.title || '週末景點')}</h3>
          <p class="card-description">${esc(destination.description || '')}</p>
          <div class="card-highlights">${esc(highlight)}</div>

          ${seasonLabel(destination)}

          <div class="card-tags">${tagHTML}</div>

          <div class="card-metrics">
            <div class="metric">
              <span class="metric-symbol">◷</span>
              <span>
                <small>${esc(transportLabel)}</small>
                <strong>約 ${esc(travel)} 分鐘</strong>
              </span>
            </div>

            <div class="metric weather-metric">
              <span class="metric-symbol">☂</span>
              <span class="weather-metric-copy">
                <small data-weather-label="${esc(destination.id)}">週末降雨機率</small>
                <strong data-weather-text="${esc(destination.id)}">${esc(rainText(destination))}</strong>
                <span class="weather-detail" data-weather-detail="${esc(destination.id)}">${esc(weatherDetail(destination))}</span>
              </span>
            </div>
          </div>

          <div class="card-actions">
            <button class="card-action primary"
                    data-action="toggle" data-id="${esc(destination.id)}"
                    type="button">
              ${opened ? '收起時間表' : '查看完整行程'}
              <span>${opened ? '−' : '+'}</span>
            </button>

            <a class="card-action"
               href="${esc(map || '#')}"
               target="_blank" rel="noopener noreferrer">地圖導航 ↗</a>
          </div>
        </div>

        ${opened ? scheduleHTML(destination) : ''}
      </article>
    `;
  }

  function renderRecommendations() {
    const grid = $('#recommend-grid');
    if (!grid) return;

    const list = filteredDestinations().slice(0, 9);
    setText('#results-count', `目前顯示 ${list.length} 個提案`);

    if (!list.length) {
      grid.innerHTML = '<div class="empty-card">沒有符合條件的行程，試試放寬交通或行程長度。</div>';
      return;
    }

    grid.innerHTML = list.map(renderCard).join('');
    bindPhotoFallbacks(grid);
  }

  // 重新排序時盡量移動既有卡片，避免重建圖片產生閃爍。
  function reorderRecommendations() {
    const grid = $('#recommend-grid');
    if (!grid) return;

    const desired = filteredDestinations().slice(0, 9);
    const existing = new Map(
      $$('[data-card-id]', grid).map(card => [card.dataset.cardId, card])
    );

    setText('#results-count', `目前顯示 ${desired.length} 個提案`);

    if (desired.length === existing.size &&
        desired.every(item => existing.has(item.id))) {
      desired.forEach(item => grid.appendChild(existing.get(item.id)));
    } else {
      renderRecommendations();
    }
  }

  function cardAction(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;

    const id = button.dataset.id;
    if (!id) return;

    if (button.dataset.action === 'toggle') {
      if (state.openSchedules.has(id)) state.openSchedules.delete(id);
      else state.openSchedules.add(id);
    } else if (button.dataset.action === 'schedule-mode') {
      state.scheduleModes[id] = button.dataset.mode;
      state.openSchedules.add(id);
    } else if (button.dataset.action === 'day-mode') {
      state.twoDayTabs[id] = button.dataset.day;
      state.scheduleModes[id] = 'two';
      state.openSchedules.add(id);
    } else {
      return;
    }

    renderRecommendations();
  }

  // 季節活動區
  function renderEvents() {
    const grid = $('#event-grid');
    if (!grid) return;

    const parts = taipeiParts();
    const today = `${parts.year}-${parts.month}-${parts.day}`;
    const items = [];

    for (const event of state.data?.seasonalHighlights || []) {
      if (event.startDate && event.endDate) {
        if (today <= event.endDate) {
          const active = today >= event.startDate;
          const startTime = new Date(`${event.startDate}T00:00:00+08:00`).getTime();
          const todayTime = new Date(`${today}T00:00:00+08:00`).getTime();

          items.push({
            ...event,
            badge: active ? '活動進行中' : '即將登場',
            sort: active ? -1 : Math.max(0, Math.ceil((startTime - todayTime) / 86400000))
          });
        }
        continue;
      }

      const distance = seasonDistance(event.months);

      if (distance <= 2) {
        items.push({
          ...event,
          badge: distance === 0 ? '本季正當時' : '下一季提醒',
          sort: distance
        });
      }
    }

    items.sort((a, b) => a.sort - b.sort);

    if (!items.length) {
      grid.innerHTML = `
        <div class="event-empty">
          <span class="event-empty-icon">✳</span>
          <strong>下一波季節景色正在準備中</strong>
          <p>目前沒有已確認日期且正在舉行的活動。花況、潮汐與步道狀態請以管理單位公告為準。</p>
          <p>
            <a href="https://media.taiwan.net.tw/zh-tw/portal/home/opendata"
               target="_blank" rel="noopener noreferrer">交通部觀光署活動資料 ↗</a>
           　
            <a href="https://www.necoast-nsa.gov.tw/"
               target="_blank" rel="noopener noreferrer">東北角及宜蘭海岸管理處 ↗</a>
          </p>
        </div>
      `;
      return;
    }

    grid.innerHTML = items.slice(0, 3).map(event => `
      <article class="event-card">
        <div class="event-date">
          <small>${esc(event.badge)}</small>
          <strong>${esc(event.dateText || '')}</strong>
        </div>
        <div class="event-info">
          <span class="event-kicker">${esc(event.area || '北部季節推薦')}</span>
          <h3>${esc(event.title || '')}</h3>
          <p>${esc(event.description || '')}</p>
          <a href="${esc(event.url || 'https://media.taiwan.net.tw/zh-tw/portal/home/opendata')}"
             target="_blank" rel="noopener noreferrer">查看官方資訊與注意事項 ↗</a>
        </div>
      </article>
    `).join('');
  }

  function renderNearby() {
    const section = $('#official-places-section');
    const list = $('#nearby-list');
    if (!section || !list) return;

    section.hidden = true;
    list.innerHTML = '';
  }

  function statusDot(element, type, text) {
    if (!element) return;
    element.innerHTML = `<span class="status-dot ${esc(type || '')}"></span> ${esc(text)}`;
  }

  function renderStatus() {
    const meta = state.data?.meta || {};
    setText('#weekend-label', dateRange(state.data?.weekend));

    const cities = Object.values(state.data?.weatherByCity || {});
    const wet = cities.filter(
      city => Number.isFinite(city.rainPct) && city.rainPct >= 50
    ).length;

    if (meta.liveWeather) {
      statusDot(
        $('#weather-summary'),
        wet ? 'warning' : '',
        `Open-Meteo 天氣已讀取 · ${wet ? `${wet} 個區域需留意降雨` : '週末預報已更新'}`
      );
    } else {
      statusDot(
        $('#weather-summary'),
        'muted',
        meta.weatherLoading
          ? '景點已載入 · 正在更新週末天氣'
          : '天氣服務暫時無法連線 · 顯示景點清單'
      );
    }

    statusDot(
      $('#data-mode'),
      meta.liveWeather ? '' : 'muted',
      meta.liveWeather
        ? '天氣已連線 · 景點使用內建清單'
        : meta.weatherLoading
          ? '景點已載入 · 天氣同步中'
          : '離線備援模式'
    );

    setText('#weather-status', meta.weatherStatus || '尚未取得天氣資料');
    setText('#attractions-status', meta.attractionsStatus || '使用內建北部景點清單');
    setText('#events-status', meta.eventsStatus || '近期活動請查官方公告');
    setText('#last-updated', updatedAt(meta.lastSuccessAt));
  }

  function toast(message) {
    const element = $('#toast');
    if (!element) return;

    element.textContent = message;
    element.classList.add('show');

    if (state.toastTimer) clearTimeout(state.toastTimer);

    state.toastTimer = setTimeout(
      () => element.classList.remove('show'),
      2800
    );
  }

  // Open-Meteo 天氣資料
  function weatherText(code) {
    const labels = {
      0: '晴朗', 1: '大致晴朗', 2: '局部多雲', 3: '陰天',
      45: '有霧', 48: '有霧', 51: '毛毛雨', 53: '毛毛雨',
      55: '毛毛雨', 56: '凍雨', 57: '凍雨', 61: '小雨',
      63: '中雨', 65: '大雨', 66: '凍雨', 67: '凍雨',
      71: '降雪', 73: '降雪', 75: '降雪', 77: '雪粒',
      80: '短暫陣雨', 81: '陣雨', 82: '強陣雨',
      85: '陣雪', 86: '陣雪', 95: '雷雨', 96: '雷雨', 99: '強雷雨'
    };

    return labels[Number(code)] || '請留意天氣預報';
  }

  async function fetchTimeout(url, milliseconds = 9000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), milliseconds);

    try {
      return await fetch(url, {
        cache: 'no-store',
        signal: controller.signal
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async function getForecast(destination, weekend) {
    const coordinates = WEATHER_POINTS[destination.id];
    if (!coordinates) return null;

    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', coordinates[0]);
    url.searchParams.set('longitude', coordinates[1]);
    url.searchParams.set(
      'daily',
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
    );
    url.searchParams.set('timezone', 'Asia/Taipei');
    url.searchParams.set('forecast_days', '16');

    const response = await fetchTimeout(url.toString(), 9000);

    if (!response.ok) {
      throw new Error(`天氣 API 回應 ${response.status}`);
    }

    const payload = await response.json();
    const daily = payload.daily || {};
    const dates = daily.time || [];

    const saturdayIndex = dates.indexOf(weekend.saturday);
    const sundayIndex = dates.indexOf(weekend.sunday);
    const indexes = [saturdayIndex, sundayIndex].filter(index => index >= 0);

    if (!indexes.length) return null;

    const values = array => array
      .filter(value => value !== null &&
        value !== undefined &&
        Number.isFinite(Number(value)))
      .map(Number);

    const rain = values(
      indexes.map(i => daily.precipitation_probability_max?.[i])
    );

    const minimums = values(
      indexes.map(i => daily.temperature_2m_min?.[i])
    );

    const maximums = values(
      indexes.map(i => daily.temperature_2m_max?.[i])
    );

    const getRain = index =>
      index >= 0 &&
      daily.precipitation_probability_max?.[index] != null &&
      Number.isFinite(Number(daily.precipitation_probability_max[index]))
        ? Number(daily.precipitation_probability_max[index])
        : null;

    return {
      condition: indexes.map(index =>
        `${index === saturdayIndex ? '六' : '日'}：${weatherText(daily.weather_code?.[index])}`
      ).join('；'),
      rainPct: rain.length ? Math.max(...rain) : null,
      rainByDay: {
        saturday: getRain(saturdayIndex),
        sunday: getRain(sundayIndex)
      },
      minTemp: minimums.length ? Math.round(Math.min(...minimums)) : null,
      maxTemp: maximums.length ? Math.round(Math.max(...maximums)) : null,
      source: 'Open-Meteo'
    };
  }

  function updateWeatherCards() {
    for (const destination of state.data?.destinations || []) {
      const find = attribute =>
        $$(`[${attribute}]`).find(
          element => element.getAttribute(attribute) === destination.id
        );

      const pill = find('data-weather-pill');
      const label = find('data-weather-label');
      const value = find('data-weather-text');
      const detail = find('data-weather-detail');

      if (!label || !value) continue;

      const forecast = destination.forecast;

      if (!forecast) {
        label.textContent = '週末降雨機率';
        value.textContent = '待確認';

        if (detail) detail.textContent = '尚未取得週末預報';

        if (pill) {
          pill.className = 'weather-pill';
          pill.innerHTML = '<span class="mini-dot"></span>週末降雨機率待確認';
        }

        continue;
      }

      const rain = Number.isFinite(forecast.rainPct)
        ? forecast.rainPct
        : null;

      label.textContent = '週末降雨機率';
      value.textContent = rain === null ? '未提供' : `${rain}%`;

      if (detail) detail.textContent = weatherDetail(destination);

      if (pill) {
        pill.className = `weather-pill ${rain !== null && rain >= 50 ? 'rain' : ''}`;
        pill.innerHTML = `<span class="mini-dot"></span>${
          rain === null ? '週末降雨機率未提供' : `週末降雨機率 ${rain}%`
        }`;
      }
    }
  }

  function setMaps(destinations) {
    for (const destination of destinations) {
      destination.mapUrl =
        `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent('板橋')}` +
        `&destination=${encodeURIComponent(`${destination.title || ''} ${destination.area || ''}`)}` +
        '&travelmode=driving';

      destination.transitMapUrl =
        `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent('板橋車站')}` +
        `&destination=${encodeURIComponent(`${destination.title || ''} ${destination.area || ''}`)}` +
        '&travelmode=transit';
    }
  }

  function showError(message, error) {
    const grid = $('#recommend-grid');

    if (grid) {
      grid.innerHTML = `
        <div class="empty-card">
          <strong>週末推薦尚未成功載入</strong><br>
          ${esc(message)}<br>
          請確認 index.html、app.js、styles.css、seed.json 都位於 Repository 根目錄。
        </div>
      `;
    }

    statusDot($('#weather-summary'), 'muted', '資料載入失敗');
    statusDot($('#data-mode'), 'warning', '請檢查網站檔案');
    setText('#weather-status', message);

    if (error) console.error('週末推薦載入錯誤：', error);
  }

  // 載入資料：先畫景點，接著才取得天氣。
  async function loadData({ silent = false } = {}) {
    if (state.isLoading) return;

    state.isLoading = true;

    const button = $('#reload-button');

    if (button && !silent) {
      button.disabled = true;
      button.textContent = '讀取中…';
    }

    try {
      const response = await fetchTimeout(
        `./seed.json?v=8&t=${Date.now()}`,
        9000
      );

      if (!response.ok) {
        throw new Error(`無法讀取 seed.json（HTTP ${response.status}）`);
      }

      const seed = await response.json();

      if (!Array.isArray(seed.destinations) || !seed.destinations.length) {
        throw new Error('seed.json 格式錯誤：找不到 destinations 景點資料。');
      }

      const weekend = weekendDates();

      const previousForecasts = new Map(
        (state.data?.destinations || []).map(destination => [
          destination.id,
          destination.forecast
        ])
      );

      const destinations = seed.destinations.map(destination => ({
        ...destination,
        forecast: previousForecasts.get(destination.id) || null
      }));

      setMaps(destinations);

      state.data = {
        origin: seed.origin || '板橋',
        interests: seed.interests || [],
        destinations,
        seasonalHighlights: Array.isArray(seed.seasonalHighlights)
          ? seed.seasonalHighlights
          : [],
        nearbyAttractions: [],
        weatherByCity: {},
        weekend,
        meta: {
          liveWeather: destinations.some(destination => Boolean(destination.forecast)),
          weatherLoading: true,
          lastSuccessAt: state.data?.meta?.lastSuccessAt || null,
          weatherStatus: '景點已載入，正在查詢 Open-Meteo 週末預報…',
          attractionsStatus: '使用內建北部景點清單；尚未同步最新景點資料',
          eventsStatus: '近期活動請透過官方入口確認'
        }
      };

      // 不等天氣 API；先把推薦卡片顯示出來。
      renderStatus();
      renderEvents();
      renderNearby();
      renderRecommendations();

      const results = await Promise.allSettled(
        destinations.map(destination => getForecast(destination, weekend))
      );

      let successCount = 0;
      const weatherByCity = {};

      results.forEach((result, index) => {
        if (result.status === 'fulfilled' && result.value) {
          destinations[index].forecast = result.value;

          weatherByCity[
            destinations[index].city || destinations[index].id
          ] = result.value;

          successCount++;
        }
      });

      state.data.weatherByCity = weatherByCity;

      state.data.meta = {
        ...state.data.meta,
        liveWeather: successCount > 0,
        weatherLoading: false,
        lastSuccessAt: successCount
          ? new Date().toISOString()
          : state.data.meta.lastSuccessAt,
        weatherStatus: successCount
          ? `${successCount}/${destinations.length} 個推薦區域已取得週末預報（Open-Meteo）`
          : '天氣服務暫時無法連線；景點清單仍可使用'
      };

      renderStatus();
      updateWeatherCards();
      reorderRecommendations();

      if (!silent) {
        toast(
          successCount
            ? '景點與週末天氣已更新'
            : '景點已載入，但天氣服務暫時無法連線'
        );
      }
    } catch (error) {
      const message = error?.name === 'AbortError'
        ? '讀取逾時，請檢查網路後重試。'
        : (error?.message || '資料讀取失敗。');

      showError(message, error);

      if (!silent) toast(message);
    } finally {
      state.isLoading = false;

      if (button) {
        button.disabled = false;
        button.innerHTML = '<span aria-hidden="true">↻</span> 更新畫面';
      }
    }
  }

  // 篩選器及按鈕事件
  function bindFilters() {
    $$('.weather-option').forEach(button => {
      button.addEventListener('click', () => {
        state.weatherMode = button.dataset.weather || 'sun';

        $$('.weather-option').forEach(item => {
          item.classList.toggle('active', item === button);
        });

        renderRecommendations();
      });
    });

    $$('#duration-filter button').forEach(button => {
      button.addEventListener('click', () => {
        state.duration = button.dataset.duration || 'all';

        $$('#duration-filter button').forEach(item => {
          item.classList.toggle('selected', item === button);
        });

        renderRecommendations();
      });
    });

    $$('#transport-filter button').forEach(button => {
      button.addEventListener('click', () => {
        state.transport = button.dataset.transport || 'all';

        $$('#transport-filter button').forEach(item => {
          item.classList.toggle('selected', item === button);
        });

        renderRecommendations();
      });
    });

    $$('#interest-filter button').forEach(button => {
      button.addEventListener('click', () => {
        const tag = button.dataset.tag;
        if (!tag) return;

        if (state.tags.has(tag)) state.tags.delete(tag);
        else state.tags.add(tag);

        button.classList.toggle('active', state.tags.has(tag));
        renderRecommendations();
      });
    });

    const grid = $('#recommend-grid');
    if (grid) grid.addEventListener('click', cardAction);

    const reloadButton = $('#reload-button');

    if (reloadButton) {
      reloadButton.addEventListener('click', () => loadData());
    }
  }

  function start() {
    try {
      bindFilters();
    } catch (error) {
      // 篩選器初始化失敗不應阻止主景點清單載入。
      console.error('篩選器初始化失敗：', error);
    }

    // 防止永遠停留在 HTML 初始載入畫面。
    setTimeout(() => {
      const grid = $('#recommend-grid');

      if (grid && grid.querySelector('.loading-card')) {
        showError(
          '等待超過 12 秒。請確認 app.js 與 seed.json 已上傳到 Repository 根目錄，且檔名大小寫正確。'
        );
      }
    }, 12000);

    loadData({ silent: true }).catch(error => {
      showError(error?.message || '網站初始化失敗。', error);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
